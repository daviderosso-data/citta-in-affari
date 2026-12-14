// L'area del docente: accesso, classi, partite. Si apre da /docente.

import { useTitolo } from '../../lib/finestre';
import { useCallback, useEffect, useState } from 'react';
import type { DomandePartita } from '../../content';
import type { Rules } from '../../game';
import { vai } from '../../lib/percorso';
import {
  accedi,
  cancellaPartita,
  creaClasse,
  elencoClassi,
  elencoPartite,
  esci,
  messaggioDocente,
  registraDocente,
  registrazioneAperta,
  useSessione,
} from '../../net/docente';
import type { Classe, PartitaDb } from '../../net/tipi';
import type { Squadra } from '../squadre/usePartitaLocale';
import { PaginaClasse } from './Classe';
import { PaginaDomande } from './Domande';
import { NuovaPartita } from './NuovaPartita';
import { ClassificaClasse, RisultatiPartita } from './Risultati';
import { SalaAttesa } from './SalaAttesa';

export type AvviaSquadre = (squadre: Squadra[], regole: Rules, gameId: string, domande: DomandePartita | null) => void;

export function AreaDocente({ parti, onAvviaSquadre }: { parti: string[]; onAvviaSquadre: AvviaSquadre }) {
  const sessione = useSessione();
  if (sessione === undefined) return <Pagina titolo="Area docente">{<p>Un attimo…</p>}</Pagina>;
  if (sessione === null) return <Accesso />;
  if (parti[0] === 'classe' && parti[1] && parti[2] === 'classifica') return <ClassificaClasse key={parti[1]} id={parti[1]} />;
  if (parti[0] === 'classe' && parti[1]) return <PaginaClasse key={parti[1]} id={parti[1]} />;
  if (parti[0] === 'risultati' && parti[1]) return <RisultatiPartita key={parti[1]} id={parti[1]} />;
  if (parti[0] === 'nuova') return <NuovaPartita />;
  if (parti[0] === 'domande') return <PaginaDomande />;
  if (parti[0] === 'partita' && parti[1]) return <SalaAttesa key={parti[1]} id={parti[1]} onAvviaSquadre={onAvviaSquadre} />;
  return <Cruscotto email={sessione.user.email ?? ''} />;
}

export function Pagina({
  titolo,
  indietro,
  azioni,
  children,
}: {
  titolo: string;
  indietro?: { testo: string; percorso: string };
  azioni?: React.ReactNode;
  children: React.ReactNode;
}) {
  useTitolo(titolo);
  return (
    <div className="pagina">
      <main className="colonna larga">
        <header className="testata">
          <div>
            {indietro && (
              <button type="button" className="collegamento" onClick={() => vai(indietro.percorso)}>
                ‹ {indietro.testo}
              </button>
            )}
            <h1>{titolo}</h1>
          </div>
          {azioni && <div className="testata-azioni">{azioni}</div>}
        </header>
        {children}
      </main>
    </div>
  );
}

function Accesso() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errore, setErrore] = useState('');
  const [occupato, setOccupato] = useState(false);
  const [aperta, setAperta] = useState(false);
  const [crea, setCrea] = useState(false);
  useEffect(() => {
    let vivo = true;
    void registrazioneAperta().then((si) => vivo && setAperta(si));
    return () => {
      vivo = false;
    };
  }, []);
  if (crea) return <CreaAccount onFatto={() => setCrea(false)} />;
  return (
    <div className="pagina">
      <main className="colonna">
        <header className="insegna piccola">
          <h1>Città in Affari</h1>
          <p>Area docente</p>
        </header>
        <form
          className="foglio"
          onSubmit={async (e) => {
            e.preventDefault();
            setOccupato(true);
            setErrore('');
            try {
              await accedi(email, password);
            } catch (err) {
              setErrore(messaggioDocente(err));
            } finally {
              setOccupato(false);
            }
          }}
        >
          <h2>Accedi</h2>
          <label>
            <span className="etichetta">Email</span>
            <input type="email" value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            <span className="etichetta">Password</span>
            <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} />
          </label>
          {errore && (
            <p className="avviso" role="alert">
              {errore}
            </p>
          )}
          <button type="submit" className="pulsante primario largo" disabled={occupato || !email || !password}>
            Entra
          </button>
          {!aperta && <p className="nota">Non ci si registra da qui. Per creare l'account serve il codice del server (vedi la guida).</p>}
        </form>
        {aperta && (
          <button type="button" className="pulsante largo" onClick={() => setCrea(true)}>
            Crea l'account o cambia password
          </button>
        )}
        <button type="button" className="pulsante largo discreto" onClick={() => vai('/')}>
          Torna all'inizio
        </button>
      </main>
    </div>
  );
}

/**
 * Crea l'account del docente, oppure gli dà una password nuova se l'email c'è già.
 * Si vede solo quando sul server c'è la variabile CODICE_DOCENTE, e serve quel codice.
 */
function CreaAccount({ onFatto }: { onFatto: () => void }) {
  const [codice, setCodice] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [ripeti, setRipeti] = useState('');
  const [errore, setErrore] = useState('');
  const [occupato, setOccupato] = useState(false);
  const diverse = ripeti !== '' && ripeti !== password;
  return (
    <div className="pagina">
      <main className="colonna">
        <header className="insegna piccola">
          <h1>Città in Affari</h1>
          <p>Area docente</p>
        </header>
        <form
          className="foglio"
          onSubmit={async (e) => {
            e.preventDefault();
            setOccupato(true);
            setErrore('');
            try {
              await registraDocente(codice, email, password);
              await accedi(email, password);
            } catch (err) {
              setErrore(messaggioDocente(err));
              setOccupato(false);
            }
          }}
        >
          <h2>Crea l'account o cambia password</h2>
          <label>
            <span className="etichetta">Codice del server</span>
            <input type="password" value={codice} autoComplete="off" onChange={(e) => setCodice(e.target.value)} />
          </label>
          <label>
            <span className="etichetta">Email</span>
            <input type="email" value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            <span className="etichetta">Password nuova (almeno 10 caratteri)</span>
            <input type="password" value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            <span className="etichetta">Ripeti la password</span>
            <input type="password" value={ripeti} autoComplete="new-password" onChange={(e) => setRipeti(e.target.value)} />
          </label>
          {diverse && <p className="avviso">Le due password non sono uguali.</p>}
          {errore && (
            <p className="avviso" role="alert">
              {errore}
            </p>
          )}
          <button
            type="submit"
            className="pulsante primario largo"
            disabled={occupato || !codice || !email || password.length < 10 || ripeti !== password}
          >
            Salva ed entra
          </button>
          <p className="nota">Se l'email c'è già, la password cambia e le altre sessioni aperte si chiudono.</p>
        </form>
        <button type="button" className="pulsante largo discreto" onClick={onFatto}>
          Torna all'accesso
        </button>
      </main>
    </div>
  );
}

const STATO: Record<PartitaDb['status'], string> = { attesa: 'Sala d\'attesa aperta', in_corso: 'In corso', finita: 'Finita' };
const MODO = { squadre: 'Squadre', individuale: 'Individuale' } as const;

function giorno(iso: string): string {
  return new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function Cruscotto({ email }: { email: string }) {
  const [classi, setClassi] = useState<Classe[] | null>(null);
  const [partite, setPartite] = useState<PartitaDb[]>([]);
  const [errore, setErrore] = useState('');
  const [nuovaClasse, setNuovaClasse] = useState('');
  const [daCancellare, setDaCancellare] = useState<string | null>(null);

  const carica = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([elencoClassi(), elencoPartite()]);
      setClassi(c);
      setPartite(p);
    } catch (e) {
      setErrore(messaggioDocente(e));
    }
  }, []);
  useEffect(() => void carica(), [carica]);

  const prova = async (azione: () => Promise<unknown>) => {
    setErrore('');
    try {
      await azione();
      await carica();
    } catch (e) {
      setErrore(messaggioDocente(e));
    }
  };

  const nomeClasse = (id: string) => classi?.find((c) => c.id === id)?.name ?? '';

  return (
    <Pagina
      titolo="Area docente"
      azioni={
        <>
          <span className="chi">{email}</span>
          <button type="button" className="pulsante" onClick={() => void esci()}>
            Esci
          </button>
        </>
      }
    >
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}

      <section className="foglio">
        <h2>Gioca</h2>
        <div className="riga-azioni">
          <button type="button" className="pulsante primario" disabled={!classi || classi.length === 0} onClick={() => vai('/docente/nuova')}>
            Nuova partita
          </button>
          <button type="button" className="pulsante" onClick={() => vai('/docente/domande')}>
            Domande
          </button>
        </div>
        {classi && classi.length === 0 && <p className="nota">Per creare una partita serve una classe: creala qui sotto.</p>}
      </section>

      <section className="foglio">
        <h2>Classi</h2>
        {classi === null ? (
          <p>Carico…</p>
        ) : (
          <ul className="righe">
            {classi.map((c) => (
              <li key={c.id}>
                <strong>{c.name}</strong>
                <div className="riga-azioni">
                  <button type="button" className="pulsante" onClick={() => vai(`/docente/classe/${c.id}/classifica`)}>
                    Classifica
                  </button>
                  <button type="button" className="pulsante" onClick={() => vai(`/docente/classe/${c.id}`)}>
                    Studenti
                  </button>
                </div>
              </li>
            ))}
            {classi.length === 0 && <li className="vuoto">Ancora nessuna classe.</li>}
          </ul>
        )}
        <form
          className="riga-modulo"
          onSubmit={(e) => {
            e.preventDefault();
            if (nuovaClasse.trim()) void prova(() => creaClasse(nuovaClasse).then(() => setNuovaClasse('')));
          }}
        >
          <label>
            <span className="etichetta">Nome della nuova classe</span>
            <input type="text" value={nuovaClasse} maxLength={40} placeholder="es. 2A Acconciatura" onChange={(e) => setNuovaClasse(e.target.value)} />
          </label>
          <button type="submit" className="pulsante" disabled={!nuovaClasse.trim()}>
            Crea classe
          </button>
        </form>
      </section>

      <section className="foglio">
        <h2>Partite</h2>
        <ul className="righe">
          {partite.map((p) => (
            <li key={p.id}>
              <div>
                <strong>
                  {nomeClasse(p.class_id)}, {MODO[p.mode]}
                </strong>
                <span className="dettaglio">
                  {STATO[p.status]}. Codice {p.code}. {giorno(p.created_at)}
                </span>
              </div>
              {daCancellare === p.id ? (
                <div className="riga-azioni">
                  <button type="button" className="pulsante pericolo" onClick={() => void prova(() => cancellaPartita(p.id).then(() => setDaCancellare(null)))}>
                    Elimina per sempre
                  </button>
                  <button type="button" className="pulsante" onClick={() => setDaCancellare(null)}>
                    Annulla
                  </button>
                </div>
              ) : (
                <div className="riga-azioni">
                  {p.status === 'finita' ? (
                    <button type="button" className="pulsante" onClick={() => vai(`/docente/risultati/${p.id}`)}>
                      Risultati
                    </button>
                  ) : (
                    <button type="button" className="pulsante" onClick={() => vai(`/docente/partita/${p.id}`)}>
                      Apri
                    </button>
                  )}
                  <button type="button" className="pulsante pulsante-elimina" onClick={() => setDaCancellare(p.id)}>
                    Elimina
                  </button>
                </div>
              )}
            </li>
          ))}
          {partite.length === 0 && <li className="vuoto">Ancora nessuna partita.</li>}
        </ul>
      </section>
    </Pagina>
  );
}
