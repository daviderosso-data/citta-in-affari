// Il collegamento a Postgres e il "travestimento" da ruolo dell'app a ogni richiesta.

import pg from 'pg';

// Postgres manda i numeri grandi come testo: qui diventano numeri JavaScript. Gli id delle
// mosse e i conteggi restano molto sotto il limite dei numeri sicuri (2^53).
pg.types.setTypeParser(20, (v) => Number(v)); // bigint
pg.types.setTypeParser(1700, (v) => Number(v)); // numeric

export type Pool = pg.Pool;
export type Connessione = pg.PoolClient;

export function creaPool(url: string): pg.Pool {
  const pool = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 8000 });
  // Un collegamento che cade mentre è fermo nel pool non deve far cadere il server.
  pool.on('error', (e) => console.error('[db] collegamento perso:', e.message));
  return pool;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Esegue "lavoro" dentro una transazione con il ruolo giusto:
 *   - uid null    → ruolo "anon" (un giocatore, nessun accesso);
 *   - uid docente → ruolo "authenticated", e auth.uid() restituisce il suo id.
 * Così le regole RLS del database decidono che cosa si può leggere e scrivere, come prima.
 */
export async function comeUtente<T>(pool: pg.Pool, uid: string | null, lavoro: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  if (uid !== null && !UUID.test(uid)) throw new Error('utente non valido');
  const c = await pool.connect();
  try {
    // Un solo viaggio per aprire la transazione e scegliere il ruolo. L'id del docente arriva
    // dalla tabella delle sessioni ed è controllato sopra: può stare nel testo.
    await c.query(
      uid === null
        ? `begin; set local statement_timeout = '10s'; set local role anon;`
        : `begin; set local statement_timeout = '10s'; set local role authenticated; ` +
            `select set_config('request.jwt.claim.sub', '${uid}', true);`,
    );
    const risultato = await lavoro(c);
    await c.query('commit');
    return risultato;
  } catch (e) {
    await c.query('rollback').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}
