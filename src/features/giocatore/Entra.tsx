// Il telefono dello studente: entra con il codice, sceglie il nome, aspetta l'inizio.
// Una decisione per schermata. Si vedono solo i nickname.

import { useTitolo } from '../../lib/finestre';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { vai } from '../../lib/percorso';
import {
  dimenticaPartita,
  elencoNickname,
  entraInPartita,
  esciDallaPartita,
  messaggioErrore,
  riprendiPartita,
  scegliPedina,
  trovaPartita,
  type PartitaTrovata,
} from '../../net/giocatore';
import { usePubblico, useVista, type Vista } from '../../net/pubblico';
import { nomePedina, type Identita, type PedinaPubblica, type Pubblico, type PubblicoGioco } from '../../net/tipi';
import { Personaggio, personaggioDi } from '../../ui/identita';
import { SceltaPedina } from '../../ui/SceltaPedina';
import { CampoCodice } from '../home/Home';
import { RisultatoSquadra } from './Risultato';

type Passo =
  | { tipo: 'carico' }
  | { tipo: 'errore'; messaggio: string }
  | { tipo: 'iniziata' }
  | { tipo: 'nome'; nickname: string[] }
  | { tipo: 'nuovo'; dati?: Dati }
  | { tipo: 'squadra'; dati: Dati }
  | { tipo: 'dentro'; io: Identita };

interface Dati {
  nickname: string;
  nome?: string;
  cognome?: string;
}

// Le schermate di gioco (con il motore e i contenuti) si caricano solo quando la partita parte.
const Gioco = lazy(() => import('./Gioco').then((m) => ({ default: m.Gioco })));

export function Entra({ codice }: { codice: string | undefined }) {
  if (!codice) return <SenzaCodice />;
  return <ConCodice key={codice} codice={codice} />;
}

function Cornice({ children, codice }: { children: React.ReactNode; codice?: string }) {
  return (
    <div className="pagina">
      <main className="colonna">
        <header className="insegna piccola">
          <h1>Città in Affari</h1>
          {codice && (
            <p>
              Partita <strong className="codice-mostrato">{codice}</strong>
            </p>
          )}
        </header>
        {children}
      </main>
    </div>
  );
}

function SenzaCodice({ errore, codice }: { errore?: string; codice?: string }) {
  return (
    <Cornice>
      <section className="foglio">
        <h2>Entra nella partita</h2>
        <CampoCodice errore={errore} iniziale={codice} />
      </section>
    </Cornice>
  );
}

function ConCodice({ codice }: { codice: string }) {
  useTitolo(`Partita ${codice}`);
  const [partita, setPartita] = useState<PartitaTrovata | null>(null);
  const [passo, setPasso] = useState<Passo>({ tipo: 'carico' });
  const [errore, setErrore] = useState('');
  const [occupato, setOccupato] = useState(false);
  // Il nickname toccato nell'elenco: si entra solo dopo "Sì, sono io".
  const [quasi, setQuasi] = useState<string | null>(null);

  const scegliNome = useCallback(async () => {
    setErrore('');
    setQuasi(null);
    try {
      setPasso({ tipo: 'nome', nickname: await elencoNickname(codice) });
    } catch (e) {
      setPasso({ tipo: 'errore', messaggio: messaggioErrore(e) });
    }
  }, [codice]);

  // All'apertura: la partita esiste? Sono già dentro (stesso telefono)?
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const trovata = await trovaPartita(codice);
        if (!vivo) return;
        if (!trovata) return setPasso({ tipo: 'errore', messaggio: 'Codice non trovato. Controlla di averlo scritto bene.' });
        setPartita(trovata);
        const io = await riprendiPartita(codice);
        if (!vivo) return;
        if (io) return setPasso({ tipo: 'dentro', io });
        if (trovata.stato !== 'attesa') return setPasso({ tipo: 'iniziata' });
        const nickname = await elencoNickname(codice);
        if (vivo) setPasso({ tipo: 'nome', nickname });
      } catch (e) {
        if (vivo) setPasso({ tipo: 'errore', messaggio: messaggioErrore(e) });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [codice]);

  const entra = async (dati: Dati & { pedina?: string }) => {
    if (occupato) return;
    setOccupato(true);
    setErrore('');
    try {
      setPasso({ tipo: 'dentro', io: await entraInPartita(codice, dati) });
    } catch (e) {
      setErrore(messaggioErrore(e));
      // Se il problema è il nickname, si torna a scriverlo (senza perdere nome e cognome).
      if (dati.pedina && !String((e as { message?: string }).message).includes('squadra_non_trovata')) {
        if (dati.nome) setPasso({ tipo: 'nuovo', dati });
        else void scegliNome().then(() => setErrore(messaggioErrore(e)));
      }
    } finally {
      setOccupato(false);
    }
  };

  /** Dopo il nome: in Squadre si sceglie la squadra, in Individuale si entra subito. */
  const conNome = (dati: Dati) => {
    setErrore('');
    if (partita?.modo === 'squadre') setPasso({ tipo: 'squadra', dati });
    else void entra(dati);
  };

  if (passo.tipo === 'carico')
    return (
      <Cornice codice={codice}>
        <p className="attesa-testo">Cerco la partita…</p>
      </Cornice>
    );

  if (passo.tipo === 'errore') return <SenzaCodice errore={passo.messaggio} codice={codice} />;

  if (passo.tipo === 'iniziata')
    return (
      <Cornice codice={codice}>
        <section className="foglio">
          <h2>La partita è già iniziata</h2>
          <p>Non si può più entrare. Chiedi al docente.</p>
          <button type="button" className="pulsante largo" onClick={() => vai('/')}>
            Torna all'inizio
          </button>
        </section>
      </Cornice>
    );

  if (passo.tipo === 'nome')
    return (
      <Cornice codice={codice}>
        <section className="foglio">
          {quasi ? (
            <>
              <h2>Sei {quasi}?</h2>
              <p>Entra solo con il tuo nickname: i punti finiscono a chi lo usa.</p>
              {errore && (
                <p className="avviso" role="alert">
                  {errore}
                </p>
              )}
              <button type="button" className="pulsante primario largo" disabled={occupato} onClick={() => conNome({ nickname: quasi })}>
                Sì, sono io
              </button>
              <button type="button" className="pulsante largo" disabled={occupato} onClick={() => setQuasi(null)}>
                No, torna all'elenco
              </button>
            </>
          ) : (
            <>
              <h2>Chi sei?</h2>
              <button
                type="button"
                className={passo.nickname.length > 0 ? 'pulsante largo pulsante-nuovo' : 'pulsante primario largo'}
                onClick={() => {
                  setErrore('');
                  setPasso({ tipo: 'nuovo' });
                }}
              >
                + Sono nuovo: creo il mio nickname
              </button>
              {passo.nickname.length > 0 ? (
                <>
                  <p>Oppure tocca il tuo nickname:</p>
                  <ul className="elenco-nomi elenco-nomi-griglia">
                    {[...passo.nickname]
                      .sort((a, b) => a.localeCompare(b, 'it', { sensitivity: 'base' }))
                      .map((n) => (
                        <li key={n}>
                          <button type="button" className="pulsante largo" disabled={occupato} onClick={() => setQuasi(n)}>
                            {n}
                          </button>
                        </li>
                      ))}
                  </ul>
                </>
              ) : (
                <p>Nessun nickname da scegliere: creane uno nuovo.</p>
              )}
              {errore && (
                <p className="avviso" role="alert">
                  {errore}
                </p>
              )}
            </>
          )}
        </section>
      </Cornice>
    );

  if (passo.tipo === 'nuovo')
    return (
      <Cornice codice={codice}>
        <Nuovo iniziali={passo.dati} errore={errore} occupato={occupato} onIndietro={scegliNome} onFatto={conNome} />
      </Cornice>
    );

  if (passo.tipo === 'squadra')
    return (
      <Cornice codice={codice}>
        <ScegliSquadra
          gameId={partita!.game_id}
          nickname={passo.dati.nickname}
          errore={errore}
          occupato={occupato}
          onIndietro={scegliNome}
          onScelta={(pedina) => entra({ ...passo.dati, pedina })}
        />
      </Cornice>
    );

  return (
    <Dentro
      codice={codice}
      io={passo.io}
      onFuori={(messaggio) => {
        dimenticaPartita(codice);
        // Prima si torna alla scelta del nome (che azzera gli avvisi), poi si mostra il motivo.
        void scegliNome();
        setErrore(messaggio);
      }}
    />
  );
}

function Nuovo({
  iniziali,
  errore,
  occupato,
  onIndietro,
  onFatto,
}: {
  iniziali?: Dati;
  errore: string;
  occupato: boolean;
  onIndietro: () => void;
  onFatto: (dati: Dati) => void;
}) {
  const [nickname, setNickname] = useState(iniziali?.nickname ?? '');
  const [nome, setNome] = useState(iniziali?.nome ?? '');
  const [cognome, setCognome] = useState(iniziali?.cognome ?? '');
  const pronto = nickname.trim().length >= 2 && nome.trim().length > 0 && cognome.trim().length > 0;
  return (
    <form
      className="foglio"
      onSubmit={(e) => {
        e.preventDefault();
        if (pronto && !occupato) onFatto({ nickname, nome, cognome });
      }}
    >
      <h2>Crea il tuo nickname</h2>
      <label>
        <span className="etichetta">Nickname: è il nome che vedono tutti</span>
        <input type="text" value={nickname} maxLength={16} autoComplete="off" onChange={(e) => setNickname(e.target.value)} />
      </label>
      <label>
        <span className="etichetta">Nome</span>
        <input type="text" value={nome} maxLength={40} autoComplete="off" onChange={(e) => setNome(e.target.value)} />
      </label>
      <label>
        <span className="etichetta">Cognome</span>
        <input type="text" value={cognome} maxLength={40} autoComplete="off" onChange={(e) => setCognome(e.target.value)} />
      </label>
      <p className="nota">Nome e cognome li vede solo il docente. Non ti chiediamo altro.</p>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}
      <button type="submit" className="pulsante primario largo" disabled={!pronto || occupato}>
        Avanti
      </button>
      <button type="button" className="pulsante largo" onClick={onIndietro}>
        Indietro
      </button>
    </form>
  );
}

function ScegliSquadra({
  gameId,
  nickname,
  errore,
  occupato,
  onIndietro,
  onScelta,
}: {
  gameId: string;
  nickname: string;
  errore: string;
  occupato: boolean;
  onIndietro: () => void;
  onScelta: (pedina: string) => void;
}) {
  const pubblico = usePubblico<Pubblico>(gameId);
  const pedine = pubblico && pubblico.fase === 'attesa' ? pubblico.pedine : [];
  return (
    <section className="foglio">
      <h2>{nickname}, in che squadra sei?</h2>
      {pubblico === undefined && <p>Carico le squadre…</p>}
      <ul className="elenco-nomi">
        {pedine.map((p) => (
          <li key={p.id}>
            <button type="button" className="pulsante largo con-forma" disabled={occupato} onClick={() => onScelta(p.id)}>
              <Personaggio indice={p.pedina ?? p.posizione} size={40} />
              <span>{p.nome || `Squadra ${p.posizione + 1}`}</span>
            </button>
          </li>
        ))}
      </ul>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}
      <button type="button" className="pulsante largo" onClick={onIndietro}>
        Indietro
      </button>
    </section>
  );
}

function Dentro({ codice, io, onFuori }: { codice: string; io: Identita; onFuori: (messaggio: string) => void }) {
  const vista = useVista<Pubblico>(io.game_id);
  const pubblico = vista ? vista.stato : vista;
  const [conferma, setConferma] = useState(false);
  // La pedina appena scelta si vede subito, prima che arrivi la sala d'attesa aggiornata.
  const [scelta, setScelta] = useState<number | null>(null);
  const [sceglie, setSceglie] = useState(false);
  const [errorePedina, setErrorePedina] = useState('');

  const inAttesa = pubblico && pubblico.fase === 'attesa' ? pubblico : null;
  const mia = inAttesa?.pedine.find((p) => p.membri.some((m) => m.id === io.member_id)) ?? null;
  const tolto = pubblico === null || (inAttesa !== null && mia === null);

  // Il docente mi ha tolto dalla sala d'attesa (o ha cancellato la partita).
  const avvisato = useRef(false);
  useEffect(() => {
    if (!tolto || avvisato.current) return;
    avvisato.current = true;
    if (pubblico === null) {
      dimenticaPartita(codice);
      vai('/', true);
    } else onFuori('Il docente ti ha tolto dalla partita. Se è stato un errore, rientra.');
  }, [tolto, pubblico, codice, onFuori]);

  if (pubblico === undefined || tolto)
    return (
      <Cornice codice={codice}>
        <p className="attesa-testo">Un attimo…</p>
      </Cornice>
    );

  // Partita individuale in corso (o finita): il telefono diventa il posto dove si gioca.
  if (vista && vista.stato.fase === 'gioco')
    return (
      <Suspense fallback={<Cornice codice={codice}><p className="attesa-testo">Un attimo…</p></Cornice>}>
        <Gioco codice={codice} io={io} vista={vista as Vista<PubblicoGioco>} />
      </Suspense>
    );

  if (!inAttesa)
    return (
      <Cornice codice={codice}>
        <section className="foglio">
          <h2>{pubblico!.fase === 'finita' ? 'Partita finita' : 'La partita è iniziata!'}</h2>
          {pubblico!.fase === 'finita' ? (
            <p>La classifica è sulla lavagna.</p>
          ) : pubblico!.modo === 'squadre' ? (
            <p>Si gioca sulla lavagna: segui la tua squadra.</p>
          ) : (
            <p>Tieni aperta questa pagina: tra un attimo si comincia.</p>
          )}
        </section>
        {pubblico!.fase === 'finita' && <RisultatoSquadra codice={codice} />}
      </Cornice>
    );

  const io_nick = mia!.membri.find((m) => m.id === io.member_id)?.nickname ?? io.nickname;
  const quanti = inAttesa.pedine.reduce((n, p) => n + p.membri.length, 0);
  return (
    <Cornice codice={codice}>
      <section className="foglio centrato">
        <p className="etichetta">Sei dentro</p>
        <div className="mia-pedina">
          <Personaggio indice={scelta ?? mia!.pedina ?? mia!.posizione} size={72} umore="felice" />
          <div>
            <strong>{io_nick}</strong>
            <span>{descrizione(mia!, inAttesa.modo)}</span>
          </div>
        </div>
        <p className="attesa-testo">Aspetta che il docente faccia partire la partita.</p>
      </section>

      {inAttesa.modo === 'individuale' && mia!.pedina !== undefined && (
        <section className="foglio">
          <h2>Scegli la tua pedina</h2>
          <SceltaPedina
            valore={scelta ?? mia!.pedina}
            presi={new Set(inAttesa.pedine.filter((p) => p.id !== mia!.id && p.pedina !== undefined).map((p) => personaggioDi(p.pedina!)))}
            occupato={sceglie}
            onScegli={(n) => {
              setScelta(n);
              setSceglie(true);
              setErrorePedina('');
              scegliPedina(codice, n)
                .catch((e: unknown) => {
                  setScelta(null);
                  setErrorePedina(messaggioErrore(e));
                })
                .finally(() => setSceglie(false));
            }}
          />
          {errorePedina && (
            <p className="avviso" role="alert">
              {errorePedina}
            </p>
          )}
        </section>
      )}

      <section className="foglio">
        <h2>
          In sala d'attesa <span className="conta">{quanti}</span>
        </h2>
        <ul className="elenco-pedine">
          {inAttesa.pedine
            .filter((p) => inAttesa.modo === 'squadre' || p.membri.length > 0)
            .map((p) => (
              <li key={p.id} className={p.id === mia!.id ? 'mia' : undefined}>
                <Personaggio indice={p.pedina ?? p.posizione} size={36} />
                <div>
                  {p.nome && <strong>{p.nome}</strong>}
                  <span>{p.membri.length > 0 ? p.membri.map((m) => m.nickname).join(', ') : 'ancora nessuno'}</span>
                </div>
              </li>
            ))}
        </ul>
      </section>

      {conferma ? (
        <section className="foglio">
          <h2>Vuoi uscire?</h2>
          <p>Potrai rientrare con lo stesso codice finché la partita non inizia.</p>
          <button
            type="button"
            className="pulsante pericolo largo"
            onClick={async () => {
              await esciDallaPartita(codice).catch(() => undefined);
              vai('/', true);
            }}
          >
            Sì, esco
          </button>
          <button type="button" className="pulsante largo" onClick={() => setConferma(false)}>
            No, resto
          </button>
        </section>
      ) : (
        <button type="button" className="pulsante largo discreto" onClick={() => setConferma(true)}>
          Non sono {io_nick}: esci
        </button>
      )}
    </Cornice>
  );
}

function descrizione(pedina: PedinaPubblica, modo: 'squadre' | 'individuale'): string {
  if (modo === 'squadre') return `Squadra: ${pedina.nome || nomePedina(pedina)}`;
  const altri = pedina.membri.length - 1;
  return altri > 0 ? `In coppia: ${nomePedina(pedina)}` : 'Giochi da solo';
}
