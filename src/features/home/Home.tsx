// La pagina iniziale: funziona sia sul telefono degli studenti sia sul PC del docente.

import { useState } from 'react';
import { scegliGraficaSemplice, useGraficaSemplice } from '../../lib/grafica';
import { vai } from '../../lib/percorso';
import { databaseAttivo } from '../../net/config';

const LUNGHEZZA_CODICE = 6;

export function pulisciCodice(testo: string): string {
  return testo.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LUNGHEZZA_CODICE);
}

/** Il campo dove si scrive il codice della partita. */
export function CampoCodice({ errore }: { errore?: string }) {
  const [codice, setCodice] = useState('');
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
    </form>
  );
}

export function Home({ partitaInCorso }: { partitaInCorso: boolean }) {
  const semplice = useGraficaSemplice();
  return (
    <div className="pagina">
      <main className="colonna">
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

        <section className="foglio">
          <h2>Sei uno studente?</h2>
          <CampoCodice />
        </section>

        <section className="foglio">
          <h2>Sei il docente?</h2>
          <div className="pila">
            {partitaInCorso && (
              <button type="button" className="pulsante primario largo" onClick={() => vai('/squadre')}>
                Riprendi la partita a squadre
              </button>
            )}
            <button type="button" className={partitaInCorso ? 'pulsante largo' : 'pulsante primario largo'} onClick={() => vai('/docente')}>
              Area docente
            </button>
            <p className="nota">Dall'area docente crei la partita: a squadre sulla lavagna, oppure individuale con il codice.</p>
            <label className="spunta">
              <input type="checkbox" checked={semplice} onChange={(e) => scegliGraficaSemplice(e.target.checked)} />
              <span>
                Grafica semplificata
                <small>Niente 3D per dadi e podio. Utile su un computer lento.</small>
              </span>
            </label>
          </div>
        </section>
      </main>
    </div>
  );
}
