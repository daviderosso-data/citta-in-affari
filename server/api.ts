// Le richieste dell'app al server (tutte sotto /api). Il server fa quello che prima faceva
// Supabase: accesso dei docenti, letture e scritture con le regole RLS, funzioni del database
// per i giocatori, "campanello" in tempo reale.
//
//   POST /api/tabella        lettura o modifica di una tabella (vedi tabella.ts)
//   POST /api/rpc/<nome>     una funzione del database (trova_partita, invia_azione, …)
//   POST /api/accesso        email + password del docente → gettone di sessione
//   GET  /api/sessione       il gettone è ancora buono?
//   POST /api/esci           chiude la sessione
//   POST /api/registrazione  crea o reimposta l'account docente (solo con CODICE_DOCENTE)
//   GET  /api/eventi         il campanello (Server-Sent Events)
//   GET  /api/stato          c'è il database? si può creare l'account docente?

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import pg from 'pg';
import { comeUtente, creaPool, type Pool } from './db';
import { creaCampanello, type Campanello } from './eventi';
import { applicaMigrazioni } from './migrazioni';
import { RichiestaNonValida, sqlTabella, TABELLE, type RichiestaTabella } from './tabella';

export interface OpzioniApi {
  databaseUrl: string;
  /** Il codice per creare o reimpostare l'account docente (variabile CODICE_DOCENTE). */
  codiceDocente?: string;
  log?: (testo: string) => void;
}

export interface Api {
  /** Gestisce la richiesta se è per /api; restituisce false altrimenti. */
  gestisci(req: IncomingMessage, res: ServerResponse): Promise<boolean>;
  chiudi(): Promise<void>;
  pool: Pool;
}

interface Utente {
  id: string;
  email: string;
}

const MAX_CORPO = 4 * 1024 * 1024;
const NOME_FUNZIONE = /^[a-z_][a-z0-9_]{0,62}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MINIMA = 10;

class ErroreHttp extends Error {
  constructor(
    public stato: number,
    messaggio: string,
  ) {
    super(messaggio);
  }
}

const impronta = (testo: string) => createHash('sha256').update(testo).digest('hex');

/** Un freno semplice: al massimo "quante" richieste in "finestraMs" per ogni chiave. */
function creaFreno(quante: number, finestraMs: number) {
  const visti = new Map<string, number[]>();
  return (chiave: string): boolean => {
    const adesso = Date.now();
    const recenti = (visti.get(chiave) ?? []).filter((t) => adesso - t < finestraMs);
    if (recenti.length >= quante) {
      visti.set(chiave, recenti);
      return false;
    }
    recenti.push(adesso);
    visti.set(chiave, recenti);
    if (visti.size > 10_000) visti.clear();
    return true;
  };
}

/** L'indirizzo di chi chiede. Su Railway arriva dal proxy davanti al server. */
function indirizzo(req: IncomingMessage): string {
  const reale = req.headers['x-real-ip'];
  if (typeof reale === 'string' && reale) return reale;
  const inoltrato = req.headers['x-forwarded-for'];
  if (typeof inoltrato === 'string' && inoltrato) return inoltrato.split(',').pop()!.trim();
  return req.socket.remoteAddress ?? '?';
}

function rispondi(res: ServerResponse, stato: number, corpo: unknown): void {
  const testo = JSON.stringify(corpo);
  res.writeHead(stato, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(testo),
  });
  res.end(testo);
}

async function leggiCorpo(req: IncomingMessage): Promise<unknown> {
  const pezzi: Buffer[] = [];
  let quanti = 0;
  for await (const pezzo of req) {
    quanti += (pezzo as Buffer).length;
    if (quanti > MAX_CORPO) throw new ErroreHttp(413, 'richiesta_troppo_grande');
    pezzi.push(pezzo as Buffer);
  }
  if (quanti === 0) return {};
  try {
    return JSON.parse(Buffer.concat(pezzi).toString('utf8'));
  } catch {
    throw new ErroreHttp(400, 'json_non_valido');
  }
}

/** Un oggetto JSON semplice (non una lista, non null). */
function oggetto(v: unknown): Record<string, unknown> {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new ErroreHttp(400, 'richiesta_non_valida');
  return v as Record<string, unknown>;
}

function stringa(v: unknown, quanto = 200): string {
  if (typeof v !== 'string' || v.length > quanto) throw new ErroreHttp(400, 'richiesta_non_valida');
  return v;
}

export async function creaApi(opzioni: OpzioniApi): Promise<Api> {
  const log = opzioni.log ?? ((t: string) => console.log(t));
  const pool = creaPool(opzioni.databaseUrl);
  await applicaMigrazioni(pool, log);
  const campanello: Campanello = creaCampanello(opzioni.databaseUrl, log);

  const codice = (opzioni.codiceDocente ?? '').trim();
  const registrazioneAperta = codice.length >= 8;

  const frenoAccesso = creaFreno(10, 10 * 60_000);
  const frenoRegistrazione = creaFreno(5, 60 * 60_000);

  // Una password finta, per rispondere con gli stessi tempi anche quando l'email non esiste.
  const finta = (await pool.query<{ h: string }>(`select extensions.crypt('x', extensions.gen_salt('bf', 10)) as h`)).rows[0].h;

  // ── Sessioni: chi è il docente dietro un gettone. Si tiene a mente per un minuto.
  const memoria = new Map<string, { utente: Utente | null; fino: number }>();

  async function utenteDi(req: IncomingMessage): Promise<Utente | null> {
    const intestazione = req.headers.authorization ?? '';
    const gettone = intestazione.startsWith('Bearer ') ? intestazione.slice(7).trim() : '';
    if (!gettone) return null;
    if (!/^[0-9a-f]{64}$/.test(gettone)) throw new ErroreHttp(401, 'sessione_scaduta');
    const chiave = impronta(gettone);
    const ricordo = memoria.get(chiave);
    if (ricordo && ricordo.fino > Date.now()) {
      if (!ricordo.utente) throw new ErroreHttp(401, 'sessione_scaduta');
      return ricordo.utente;
    }
    const r = await pool.query<Utente>(
      `select u.id, u.email from interno.sessioni s join auth.users u on u.id = s.user_id
        where s.token_hash = $1 and s.scade > now()`,
      [chiave],
    );
    const utente = r.rows[0] ?? null;
    if (memoria.size > 5000) memoria.clear();
    memoria.set(chiave, { utente, fino: Date.now() + 60_000 });
    if (!utente) throw new ErroreHttp(401, 'sessione_scaduta');
    return utente;
  }

  async function nuovaSessione(utente: Utente): Promise<{ token: string; user: Utente }> {
    const token = randomBytes(32).toString('hex');
    await pool.query('insert into interno.sessioni (token_hash, user_id) values ($1, $2)', [impronta(token), utente.id]);
    await pool.query('delete from interno.sessioni where scade < now()');
    return { token, user: utente };
  }

  // ── Chiavi primarie (servono a "inserisci o aggiorna") e funzioni del database.
  const chiavi = new Map<string, string[]>();
  async function chiavePrimaria(tabella: string): Promise<string[]> {
    if (!chiavi.has(tabella)) {
      const r = await pool.query<{ colonna: string }>(
        `select a.attname as colonna from pg_index i
           join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
          where i.indrelid = ('public.' || quote_ident($1))::regclass and i.indisprimary`,
        [tabella],
      );
      chiavi.set(tabella, r.rows.map((x) => x.colonna));
    }
    return chiavi.get(tabella)!;
  }

  /**
   * Come chiamare una funzione del database: se restituisce più righe, se le righe sono un
   * valore solo (per esempio una lista di nickname) e quali argomenti sono JSON.
   */
  interface Firma {
    insieme: boolean;
    scalare: boolean;
    json: Set<string>;
  }
  const funzioni = new Map<string, Firma>();
  async function funzione(nome: string): Promise<Firma | null> {
    if (!funzioni.has(nome)) {
      const r = await pool.query<{ insieme: boolean; scalare: boolean; json: string[] }>(
        `select p.proretset as insieme, t.typtype not in ('c', 'p') as scalare,
                array(select a.nome
                        from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[]), p.proargnames,
                                    coalesce(p.proargmodes, array_fill('i'::"char", array[p.pronargs::int]))) as a(tipo, nome, modo)
                       where a.modo in ('i', 'b', 'v') and a.tipo in ('json'::regtype, 'jsonb'::regtype)) as json
           from pg_proc p
           join pg_namespace n on n.oid = p.pronamespace
           join pg_type t on t.oid = p.prorettype
          where n.nspname = 'public' and p.proname = $1 and p.prokind = 'f'`,
        [nome],
      );
      if (r.rows.length === 0) return null;
      funzioni.set(nome, {
        insieme: r.rows.some((x) => x.insieme),
        scalare: r.rows.every((x) => x.scalare),
        json: new Set(r.rows.flatMap((x) => x.json)),
      });
    }
    return funzioni.get(nome)!;
  }

  // ── Le rotte.
  async function tabella(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const utente = await utenteDi(req);
    const richiesta = oggetto(await leggiCorpo(req)) as unknown as RichiestaTabella;
    const pk = richiesta.azione === 'upsert' && TABELLE.has(richiesta.tabella) ? await chiavePrimaria(richiesta.tabella) : [];
    const query = sqlTabella(richiesta, pk);
    const righe = await comeUtente(pool, utente?.id ?? null, async (c) => (await c.query(query.testo, query.valori)).rows);
    const scrive = richiesta.azione !== 'select';
    rispondi(res, 200, { data: scrive && !richiesta.ritorna ? null : righe });
  }

  async function rpc(nome: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!NOME_FUNZIONE.test(nome)) throw new ErroreHttp(404, 'funzione_non_trovata');
    const utente = await utenteDi(req);
    const argomenti = oggetto(await leggiCorpo(req));
    const f = await funzione(nome);
    if (!f) throw new ErroreHttp(404, 'funzione_non_trovata');
    const valori: unknown[] = [];
    const parti = Object.entries(argomenti).map(([k, v]) => {
      if (!NOME_FUNZIONE.test(k)) throw new ErroreHttp(400, 'argomento_non_valido');
      // Negli argomenti JSON va il valore così com'è, anche un testo ("PRONTO"); negli altri un
      // oggetto non ha senso, e il database lo rifiuterà.
      valori.push(v === null || v === undefined ? null : f.json.has(k) || typeof v === 'object' ? JSON.stringify(v) : v);
      return `"${k}" => $${valori.length}`;
    });
    const chiamata = `public."${nome}"(${parti.join(', ')})`;
    const dati = await comeUtente(pool, utente?.id ?? null, async (c) => {
      if (f.insieme) {
        const righe = (await c.query(`select * from ${chiamata} as risultato`, valori)).rows;
        return f.scalare ? righe.map((riga) => riga.risultato) : righe;
      }
      const r = await c.query(`select ${chiamata} as risultato`, valori);
      const v = r.rows[0]?.risultato;
      return v === '' || v === undefined ? null : v; // le funzioni "void" restituiscono una stringa vuota
    });
    rispondi(res, 200, { data: dati });
  }

  async function accesso(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!frenoAccesso(indirizzo(req))) throw new ErroreHttp(429, 'troppi_tentativi');
    const corpo = oggetto(await leggiCorpo(req));
    const email = stringa(corpo.email).trim();
    const password = stringa(corpo.password);
    const r = await pool.query<Utente & { giusta: boolean }>(
      `select id, email, encrypted_password = extensions.crypt($2, encrypted_password) as giusta
         from auth.users where lower(email) = lower($1)`,
      [email, password],
    );
    const trovato = r.rows[0];
    if (!trovato) await pool.query('select extensions.crypt($1, $2)', [password, finta]);
    if (!trovato?.giusta) throw new ErroreHttp(400, 'credenziali_errate');
    rispondi(res, 200, { data: await nuovaSessione({ id: trovato.id, email: trovato.email }) });
  }

  async function registrazione(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!registrazioneAperta) throw new ErroreHttp(403, 'registrazione_chiusa');
    if (!frenoRegistrazione(indirizzo(req))) throw new ErroreHttp(429, 'troppi_tentativi');
    const corpo = oggetto(await leggiCorpo(req));
    const dato = impronta(stringa(corpo.codice));
    if (!timingSafeEqual(Buffer.from(dato), Buffer.from(impronta(codice)))) throw new ErroreHttp(403, 'codice_errato');
    const email = stringa(corpo.email).trim().toLowerCase();
    const password = stringa(corpo.password);
    if (!EMAIL.test(email)) throw new ErroreHttp(400, 'email_non_valida');
    if (password.length < PASSWORD_MINIMA) throw new ErroreHttp(400, 'password_corta');
    const c = await pool.connect();
    try {
      await c.query('begin');
      const esistente = await c.query<{ id: string }>('select id from auth.users where lower(email) = $1 for update', [email]);
      let nuovo = false;
      if (esistente.rows[0]) {
        // Password dimenticata: si cambia e si chiudono le sessioni aperte.
        await c.query(`update auth.users set encrypted_password = extensions.crypt($2, extensions.gen_salt('bf', 10)) where id = $1`, [
          esistente.rows[0].id,
          password,
        ]);
        await c.query('delete from interno.sessioni where user_id = $1', [esistente.rows[0].id]);
      } else {
        await c.query(`insert into auth.users (email, encrypted_password) values ($1, extensions.crypt($2, extensions.gen_salt('bf', 10)))`, [
          email,
          password,
        ]);
        nuovo = true;
      }
      await c.query('commit');
      memoria.clear();
      rispondi(res, 200, { data: { ok: true, nuovo } });
    } catch (e) {
      await c.query('rollback').catch(() => undefined);
      throw e;
    } finally {
      c.release();
    }
  }

  async function gestisci(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', 'http://x');
    if (!url.pathname.startsWith('/api/')) return false;
    const percorso = url.pathname.slice(4);
    const metodo = req.method ?? 'GET';
    try {
      if (metodo === 'GET' && (percorso === '/stato' || percorso === '/salute')) {
        rispondi(res, 200, { database: true, registrazione: registrazioneAperta });
      } else if (metodo === 'GET' && percorso === '/eventi') {
        campanello.iscrivi(url.searchParams.get('canale') ?? '', req, res);
      } else if (metodo === 'GET' && percorso === '/sessione') {
        const utente = await utenteDi(req);
        if (!utente) throw new ErroreHttp(401, 'sessione_scaduta');
        rispondi(res, 200, { data: { user: utente } });
      } else if (metodo !== 'POST') {
        throw new ErroreHttp(404, 'non_trovato');
      } else if (percorso === '/tabella') {
        await tabella(req, res);
      } else if (percorso.startsWith('/rpc/')) {
        await rpc(percorso.slice(5), req, res);
      } else if (percorso === '/accesso') {
        await accesso(req, res);
      } else if (percorso === '/esci') {
        const gettone = (req.headers.authorization ?? '').slice(7).trim();
        if (gettone) {
          await pool.query('delete from interno.sessioni where token_hash = $1', [impronta(gettone)]);
          memoria.delete(impronta(gettone));
        }
        rispondi(res, 200, { data: { ok: true } });
      } else if (percorso === '/registrazione') {
        await registrazione(req, res);
      } else {
        throw new ErroreHttp(404, 'non_trovato');
      }
    } catch (e) {
      if (res.headersSent) {
        res.end();
      } else if (e instanceof ErroreHttp) {
        rispondi(res, e.stato, { error: { message: e.message } });
      } else if (e instanceof RichiestaNonValida) {
        rispondi(res, 400, { error: { message: e.message } });
      } else if (e instanceof pg.DatabaseError) {
        // Gli errori del database (regole RLS, vincoli, "partita_non_trovata", …) arrivano all'app,
        // che li traduce in frasi comprensibili. Il "detail" no: può contenere dati di altre righe.
        rispondi(res, 400, { error: { message: e.message, code: e.code } });
      } else {
        log(`[api] errore su ${percorso}: ${e instanceof Error ? e.stack : String(e)}`);
        rispondi(res, 500, { error: { message: 'errore_interno' } });
      }
    }
    return true;
  }

  return {
    gestisci,
    pool,
    async chiudi() {
      await campanello.chiudi();
      await pool.end();
    },
  };
}
