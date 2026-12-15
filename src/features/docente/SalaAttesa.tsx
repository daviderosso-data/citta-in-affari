// La sala d'attesa sulla lavagna.
// Individuale: codice e QR per entrare, pedine e nickname di chi è entrato.
// Squadre: gli alunni non entrano da nessun dispositivo; il docente scrive il nome di ogni alunno presente
// e lo mette nella squadra evidenziata ("Metti qui" cambia squadra). Un nome già usato nella classe
// riprende lo stesso studente, così la classifica della classe lo segue di partita in partita.
// Si vedono solo i nickname. Toccando un nickname il docente può rinominare, spostare, togliere.

import { useTitolo } from '../../lib/finestre';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { vai } from '../../lib/percorso';
import {
  aggiornaStudente,
  aggiungiMembro,
  aggiungiStudente,
  cambiaPedina,
  cambiaStato,
  cancellaPartita,
  elencoMembri,
  elencoStudenti,
  espelliMembro,
  leggiPartita,
  messaggioDocente,
  rinominaPedina,
  spostaMembro,
  type MembroDocente,
} from '../../net/docente';
import { usePubblico } from '../../net/pubblico';
import type { MembroPubblico, PartitaDb, PedinaPubblica, Pubblico, Studente } from '../../net/tipi';
import { CodiceQR } from '../../ui/CodiceQR';
import { Personaggio, personaggioDi } from '../../ui/identita';
import { SceltaPedina } from '../../ui/SceltaPedina';
import { Palco, schermoIntero } from '../../ui/Palco';
import type { AvviaSquadre } from './AreaDocente';

// Lo schermo di gioco (con il motore e i contenuti) si carica solo quando serve.
const SchermoHost = lazy(() => import('../individuale/SchermoHost').then((m) => ({ default: m.SchermoHost })));

type Dialogo =
  | { tipo: 'membro'; membro: MembroPubblico; pedina: PedinaPubblica }
  | { tipo: 'squadra'; pedina: PedinaPubblica }
  | { tipo: 'pedina'; pedina: PedinaPubblica }
  | { tipo: 'annulla' };

export function SalaAttesa({ id, onAvviaSquadre }: { id: string; onAvviaSquadre: AvviaSquadre }) {
  const [partita, setPartita] = useState<PartitaDb | null | undefined>(undefined);
  useTitolo("Sala d'attesa");
  const pubblico = usePubblico<Pubblico>(id);
  const [membri, setMembri] = useState<MembroDocente[]>([]);
  const [studenti, setStudenti] = useState<Studente[]>([]);
  const [dialogo, setDialogo] = useState<Dialogo | null>(null);
  const [errore, setErrore] = useState('');
  const [occupato, setOccupato] = useState(false);
  /** Squadre: la squadra in cui finiscono i nomi scritti. */
  const [destinazione, setDestinazione] = useState<string | null>(null);
  const [nuovoNome, setNuovoNome] = useState('');
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    leggiPartita(id).then(
      (p) => {
        // Una partita già finita si riapre dai risultati, non da qui.
        if (p?.status === 'finita') vai(`/docente/risultati/${p.id}`, true);
        else setPartita(p);
      },
      (e) => setErrore(messaggioDocente(e)),
    );
  }, [id]);

  const classe = partita?.class_id;
  const ricarica = useCallback(async () => {
    if (!classe) return;
    try {
      const [m, s] = await Promise.all([elencoMembri(id), elencoStudenti(classe)]);
      setMembri(m);
      setStudenti(s);
    } catch (e) {
      setErrore(messaggioDocente(e));
    }
  }, [id, classe]);
  // A ogni cambiamento della sala d'attesa si rilegge chi c'è dietro ogni nickname.
  useEffect(() => void ricarica(), [ricarica, pubblico]);

  const prova = async (azione: () => Promise<unknown>, chiudi = true) => {
    setErrore('');
    setOccupato(true);
    try {
      await azione();
      if (chiudi) setDialogo(null);
      await ricarica();
    } catch (e) {
      setErrore(messaggioDocente(e));
    } finally {
      setOccupato(false);
    }
  };

  if (partita === undefined || pubblico === undefined)
    return (
      <Palco>
        <div className="sala sala-vuota">
          <p className="testo-grande">{errore || 'Apro la sala d\'attesa…'}</p>
        </div>
      </Palco>
    );

  // Una partita individuale avviata si conduce da qui: questo schermo diventa quello di gioco.
  if (partita && pubblico && pubblico.fase !== 'attesa' && partita.mode === 'individuale')
    return (
      <Suspense fallback={null}>
        <SchermoHost partita={partita} />
      </Suspense>
    );

  if (partita === null || pubblico === null || pubblico.fase !== 'attesa')
    return (
      <Palco>
        <div className="sala sala-vuota">
          <p className="testo-grande">
            {partita === null || pubblico === null ? 'Questa partita non esiste più.' : 'Questa partita è già stata avviata.'}
          </p>
          <button type="button" className="pulsante grande" onClick={() => vai('/docente')}>
            Torna all'area docente
          </button>
        </div>
      </Palco>
    );

  const pedine = pubblico.pedine;
  const squadre = partita.mode === 'squadre';
  const entrati = pedine.reduce((n, p) => n + p.membri.length, 0);
  const indirizzo = `${window.location.origin}/g/${partita.code}`;
  const sito = window.location.host;
  const nomeDi = (p: PedinaPubblica) => p.nome || `Squadra ${p.posizione + 1}`;

  const conGiocatori = pedine.filter((p) => p.membri.length > 0).length;
  const scelta = pedine.find((p) => p.id === destinazione) ?? pedine[0];

  /** Mette in squadra il nome scritto: se la classe ha già quel nome riprende lo stesso studente. */
  const aggiungiNome = () => {
    const nome = nuovoNome.trim().replace(/\s+/g, ' ');
    if (nome.length < 2 || !scelta || occupato) return;
    const studente = studenti.find((s) => s.nickname.toLocaleLowerCase('it') === nome.toLocaleLowerCase('it'));
    const membro = studente && membri.find((m) => m.student_id === studente.id);
    if (membro) {
      const dove = pedine.find((p) => p.id === membro.seat_id);
      setErrore(`${studente.nickname} è già ${dove ? `in ${nomeDi(dove)}` : 'in partita'}.`);
      return;
    }
    void prova(async () => {
      const id = studente?.id ?? (await aggiungiStudente(partita.class_id, { nickname: nome, first_name: '', last_name: '' })).id;
      await aggiungiMembro(partita.id, scelta.id, id);
      setNuovoNome('');
    }).then(() => campo.current?.focus());
  };
  const inizia = () =>
    prova(async () => {
      await cambiaStato(partita.id, 'in_corso');
      // Individuale: al cambio di stato questa pagina diventa lo schermo di gioco.
      if (!squadre) return;
      onAvviaSquadre(
        pedine.map((p) => ({ id: p.id, name: nomeDi(p), members: p.membri.map((m) => m.nickname).join(', '), color: indiceDi(p) })),
        partita.rules,
        partita.id,
        partita.domande ?? null,
      );
    });

  return (
    <Palco>
      <div className="sala">
        <header className="sala-testa">
          <div>
            <h1>Sala d'attesa</h1>
            <p>{squadre ? 'Partita a squadre' : 'Partita individuale'}</p>
          </div>
          <div className="sala-testa-azioni">
            <button type="button" className="pulsante secondario" onClick={schermoIntero}>
              Schermo intero
            </button>
            <button type="button" className="pulsante pericolo-tenue" onClick={() => setDialogo({ tipo: 'annulla' })}>
              Annulla partita
            </button>
          </div>
        </header>

        {squadre ? (
          <aside className="sala-classe">
            <h2>Chi gioca oggi</h2>
            <p className="sala-passo">
              Scrivi il nome e premi Invio: va in <strong>{scelta ? nomeDi(scelta) : ''}</strong>.
            </p>
            <form
              className="sala-scrivi"
              onSubmit={(e) => {
                e.preventDefault();
                aggiungiNome();
              }}
            >
              <input
                ref={campo}
                type="text"
                value={nuovoNome}
                maxLength={16}
                autoFocus
                autoComplete="off"
                aria-label="Nome dell'alunno"
                placeholder="Nome"
                onChange={(e) => setNuovoNome(e.target.value)}
              />
              <button type="submit" className="pulsante primario" disabled={occupato || nuovoNome.trim().length < 2}>
                Aggiungi
              </button>
            </form>
            <p className="sala-nota">Per cambiare squadra tocca «Metti qui». Sulla lavagna si vede solo questo nome.</p>
          </aside>
        ) : (
          <aside className="sala-ingresso">
            <p className="sala-passo">Dal telefono inquadra il codice</p>
            <CodiceQR testo={indirizzo} lato={330} etichetta={`Codice QR per entrare nella partita ${partita.code}`} />
            <p className="sala-passo">
            dal PC apri <strong>{sito}</strong> e scrivi
            </p>
            <p className="sala-codice" aria-label={`Codice ${partita.code.split('').join(' ')}`}>
            {partita.code}
            </p>
            </aside>
        )}

        <section className={squadre ? 'sala-pedine a-squadre' : 'sala-pedine'}>
          {pedine.length === 0 && <p className="sala-nessuno">Ancora nessuno. Chi entra compare qui.</p>}
          {pedine.map((p) => (
            <article key={p.id} className={squadre && p.id === scelta?.id ? 'sala-pedina sala-destinazione' : 'sala-pedina'}>
              <header>
                <button
                  type="button"
                  className="sala-avatar"
                  aria-label={`Cambia la pedina di ${squadre ? nomeDi(p) : p.membri.map((m) => m.nickname).join(' e ') || 'questo giocatore'}`}
                  onClick={() => setDialogo({ tipo: 'pedina', pedina: p })}
                >
                  <Personaggio indice={indiceDi(p)} size={squadre ? 52 : 40} />
                </button>
                {squadre ? (
                  <button type="button" className="sala-nome" onClick={() => setDialogo({ tipo: 'squadra', pedina: p })}>
                    {nomeDi(p)}
                  </button>
                ) : (
                  <span className="etichetta">{p.membri.length > 1 ? 'Coppia' : 'Giocatore'}</span>
                )}
                {squadre && <span className="conta">{p.membri.length}</span>}
                {squadre &&
                  (p.id === scelta?.id ? (
                    <span className="sala-qui">◀ Qui</span>
                  ) : (
                    <button
                      type="button"
                      className="pulsante sala-piu"
                      onClick={() => {
                        setDestinazione(p.id);
                        campo.current?.focus();
                      }}
                    >
                      Metti qui
                    </button>
                  ))}
              </header>
              <ul>
                {p.membri.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="pulsante sala-nick"
                      aria-label={`${m.nickname}: rinomina, sposta o togli`}
                      onClick={() => setDialogo({ tipo: 'membro', membro: m, pedina: p })}
                    >
                      {m.nickname}
                      <span className="sala-matita" aria-hidden="true">
                        ✎
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </section>

        <footer className="sala-piede">
          <p>
            <strong className="sala-quanti">{entrati}</strong>{' '}
            {squadre ? 'in squadra' : entrati === 1 ? 'entrato' : 'entrati'}
            {entrati > 0 && <span className="sala-aiuto">Tocca un nickname per rinominarlo, spostarlo o toglierlo; tocca la pedina per cambiarla.</span>}
            {errore && (
              <span className="avviso-palco" role="alert">
                {errore}
              </span>
            )}
          </p>
          {squadre ? (
            <button type="button" className="pulsante primario enorme" disabled={occupato} onClick={() => void inizia()}>
              Inizia la partita
            </button>
          ) : (
            <button
              type="button"
              className="pulsante primario enorme"
              disabled={occupato || conGiocatori < 2}
              onClick={() => void inizia()}
            >
              {conGiocatori < 2 ? 'Servono 2 giocatori' : 'Inizia la partita'}
            </button>
          )}
        </footer>

        {dialogo?.tipo === 'membro' && (
          <DialogoMembro
            membro={dialogo.membro}
            pedina={dialogo.pedina}
            pedine={pedine}
            squadre={squadre}
            nomeDi={nomeDi}
            occupato={occupato}
            errore={errore}
            onChiudi={() => setDialogo(null)}
            onRinomina={(nickname) =>
              prova(async () => {
                const studente = membri.find((m) => m.id === dialogo.membro.id)?.student_id;
                if (studente) await aggiornaStudente(studente, { nickname });
              })
            }
            onSposta={(pedina) => prova(() => spostaMembro(dialogo.membro.id, pedina))}
            onTogli={() => prova(() => espelliMembro(dialogo.membro.id))}
          />
        )}

        {dialogo?.tipo === 'squadra' && (
          <DialogoNome
            titolo="Nome della squadra"
            valore={nomeDi(dialogo.pedina)}
            max={18}
            occupato={occupato}
            onChiudi={() => setDialogo(null)}
            onSalva={(nome) => prova(() => rinominaPedina(dialogo.pedina.id, nome))}
          />
        )}

        {dialogo?.tipo === 'pedina' && (
          <div className="velo">
            <div className="dialogo dialogo-pedina">
              <h2>Pedina di {squadre ? nomeDi(dialogo.pedina) : dialogo.pedina.membri.map((m) => m.nickname).join(' e ')}</h2>
              <SceltaPedina
                valore={indiceDi(pedine.find((x) => x.id === dialogo.pedina.id) ?? dialogo.pedina)}
                presi={new Set(pedine.filter((x) => x.id !== dialogo.pedina.id).map((x) => personaggioDi(indiceDi(x))))}
                occupato={occupato}
                onScegli={(n) => void prova(() => cambiaPedina(dialogo.pedina.id, n), false)}
              />
              {errore && (
                <p className="avviso-palco" role="alert">
                  {errore}
                </p>
              )}
              <div className="dialogo-azioni">
                <button type="button" className="pulsante primario" onClick={() => setDialogo(null)}>
                  Fatto
                </button>
              </div>
            </div>
          </div>
        )}

        {dialogo?.tipo === 'annulla' && (
          <div className="velo">
            <div className="dialogo">
              <h2>Annullare la partita?</h2>
              <p className="testo-medio">La sala d'attesa si chiude e il codice non vale più. Gli studenti restano nella classe.</p>
              <div className="dialogo-azioni">
                <button type="button" className="pulsante secondario" onClick={() => setDialogo(null)}>
                  Indietro
                </button>
                <button
                  type="button"
                  className="pulsante pericolo"
                  disabled={occupato}
                  onClick={() =>
                    void prova(async () => {
                      await cancellaPartita(partita.id);
                      vai('/docente', true);
                    })
                  }
                >
                  Annulla la partita
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Palco>
  );
}

function DialogoMembro({
  membro,
  pedina,
  pedine,
  squadre,
  nomeDi,
  occupato,
  errore,
  onChiudi,
  onRinomina,
  onSposta,
  onTogli,
}: {
  membro: MembroPubblico;
  pedina: PedinaPubblica;
  pedine: PedinaPubblica[];
  squadre: boolean;
  nomeDi: (p: PedinaPubblica) => string;
  occupato: boolean;
  errore: string;
  onChiudi: () => void;
  onRinomina: (nickname: string) => void;
  onSposta: (pedina: string) => void;
  onTogli: () => void;
}) {
  const [nickname, setNickname] = useState(membro.nickname);
  const altre = pedine.filter((p) => p.id !== pedina.id);
  return (
    <div className="velo">
      <div className="dialogo sala-dialogo">
        <h2>{membro.nickname}</h2>
        <form
          className="sala-rinomina"
          onSubmit={(e) => {
            e.preventDefault();
            if (nickname.trim().length >= 2 && nickname.trim() !== membro.nickname) onRinomina(nickname);
          }}
        >
          <label>
            <span className="etichetta">Cambia nickname (per esempio se non è adatto)</span>
            <input type="text" value={nickname} maxLength={16} onChange={(e) => setNickname(e.target.value)} />
          </label>
          <button type="submit" className="pulsante" disabled={occupato || nickname.trim().length < 2 || nickname.trim() === membro.nickname}>
            Rinomina
          </button>
        </form>
        {altre.length > 0 && (
          <div>
            <span className="etichetta">{squadre ? 'Sposta in un\'altra squadra' : 'Metti in coppia con'}</span>
            <div className="sala-scelte">
              {altre.map((p) => (
                <button key={p.id} type="button" className="pulsante scelta" disabled={occupato} onClick={() => onSposta(p.id)}>
                  <Personaggio indice={indiceDi(p)} size={32} />
                  {squadre ? nomeDi(p) : p.membri.map((m) => m.nickname).join(' + ')}
                </button>
              ))}
            </div>
          </div>
        )}
        {errore && <p className="avviso-palco">{errore}</p>}
        <div className="dialogo-azioni">
          <button type="button" className="pulsante pericolo" disabled={occupato} onClick={onTogli}>
            {squadre ? 'Togli dalla squadra' : 'Togli dalla partita'}
          </button>
          <button type="button" className="pulsante secondario" onClick={onChiudi}>
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}

function DialogoNome({
  titolo,
  valore,
  max,
  occupato,
  onChiudi,
  onSalva,
}: {
  titolo: string;
  valore: string;
  max: number;
  occupato: boolean;
  onChiudi: () => void;
  onSalva: (nome: string) => void;
}) {
  const [nome, setNome] = useState(valore);
  return (
    <div className="velo">
      <form
        className="dialogo"
        onSubmit={(e) => {
          e.preventDefault();
          if (nome.trim()) onSalva(nome);
        }}
      >
        <h2>{titolo}</h2>
        <input type="text" value={nome} maxLength={max} aria-label={titolo} onChange={(e) => setNome(e.target.value)} />
        <div className="dialogo-azioni">
          <button type="button" className="pulsante secondario" onClick={onChiudi}>
            Indietro
          </button>
          <button type="submit" className="pulsante primario" disabled={occupato || !nome.trim()}>
            Salva
          </button>
        </div>
      </form>
    </div>
  );
}

/** La pedina scelta (personaggio + 9 × colore); le sale d'attesa di prima usavano la posizione. */
function indiceDi(p: PedinaPubblica): number {
  return p.pedina ?? p.posizione;
}
