// La pagina iniziale: funziona sia sul telefono degli studenti sia sul PC del docente.

import { useTitolo } from '../../lib/finestre';
import { useState } from 'react';
import { vai } from '../../lib/percorso';
import { databaseAttivo } from '../../net/config';

const LUNGHEZZA_CODICE = 6;

export function pulisciCodice(testo: string): string {
  return testo.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LUNGHEZZA_CODICE);
}

/** Il campo dove si scrive il codice della partita. */
export function CampoCodice({ errore, iniziale = '' }: { errore?: string; iniziale?: string }) {
  // Dopo un codice sbagliato il campo resta pieno: si corregge una lettera invece di riscrivere tutto.
  const [codice, setCodice] = useState(() => pulisciCodice(iniziale));
  const pronto = codice.length === LUNGHEZZA_CODICE;
  return (
    <form
      className="campo-codice"
      onSubmit={(e) => {
        e.preventDefault();
        if (pronto) vai(`/g/${codice}`);
      }}
    >
      <label>
        <span className="etichetta">Codice della partita (lo vedi sulla lavagna)</span>
        <input
          type="text"
          className="codice-grande"
          value={codice}
          onChange={(e) => setCodice(pulisciCodice(e.target.value))}
          inputMode="text"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="ABC234"
          aria-invalid={errore ? true : undefined}
        />
      </label>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}
      <button type="submit" className="pulsante primario largo" disabled={!pronto}>
        Entra
      </button>
      {!pronto && (
        <p className="nota centrata">
          {codice.length === 0 ? 'Scrivi le 6 lettere e cifre del codice.' : `Mancano ${LUNGHEZZA_CODICE - codice.length} caratteri.`}
        </p>
      )}
    </form>
  );
}

export function Home({ partitaInCorso, sconosciuto = false }: { partitaInCorso: boolean; sconosciuto?: boolean }) {
  useTitolo(null);
  return (
    <div className="pagina">
      <main className="colonna home">
        <header className="insegna">
          <h1>Città in Affari</h1>
          <p>Apri un'attività, fai i conti, fai crescere la tua città.</p>
        </header>

        {!databaseAttivo && (
          <section className="foglio">
            <h2>Sito non collegato al database</h2>
            <p>Per giocare serve il database: chi gestisce il sito deve impostare DATABASE_URL (vedi la guida).</p>
          </section>
        )}

        {sconosciuto && (
          <p className="avviso neutro" role="status">
            Questa pagina non esiste: ecco la pagina iniziale.
          </p>
        )}

        {/* Quasi tutti quelli che arrivano qui sono studenti: il loro riquadro viene prima e pesa di più. */}
        <section className="foglio home-studente">
          <h2>Entra nella partita</h2>
          <CampoCodice />
        </section>

        <section className="home-docente">
          {partitaInCorso && (
            <button type="button" className="pulsante primario largo" onClick={() => vai('/squadre')}>
              Riprendi la partita a squadre
            </button>
          )}
          <p>Sei il docente?</p>
          <button type="button" className="pulsante largo" onClick={() => vai('/docente')}>
            Area docente
          </button>
        </section>
      </main>
    </div>
  );
}
