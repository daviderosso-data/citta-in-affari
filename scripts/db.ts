// Il database LOCALE per provare l'app sul proprio computer: un Postgres dentro Docker.
//
//   npm run db -- avvia    lo accende (la prima volta lo crea e carica i dati di prova)
//   npm run db -- ferma    lo spegne (i dati restano)
//   npm run db -- azzera   lo svuota e ricarica migrazioni e dati di prova
//
// La prima volta scrive DATABASE_URL in .env.local con una password casuale, e crea
// db/seed.sql con le password dei due docenti di prova. Entrambi i file sono ignorati da git.
// Non tocca mai un database che non sia su questo computer.

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';
import { applicaMigrazioni } from '../server/migrazioni';

const CONTENITORE = 'citta-in-affari-db';
const IMMAGINE = 'postgres:16-alpine';
const PORTA = 55432;
const ENV = new URL('../.env.local', import.meta.url);
const SEED = new URL('../db/seed.sql', import.meta.url);
const SEED_ESEMPIO = new URL('../db/seed.example.sql', import.meta.url);

const casuale = (n: number) => randomBytes(n).toString('base64url');

function docker(...argomenti: string[]): string {
  return execFileSync('docker', argomenti, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function leggiEnv(): string {
  return existsSync(ENV) ? readFileSync(ENV, 'utf8') : '';
}

/** L'indirizzo del database locale; la prima volta lo inventa e lo scrive in .env.local. */
function indirizzo(): string {
  const testo = leggiEnv();
  const trovato = /^DATABASE_URL=(.*)$/m.exec(testo)?.[1]?.trim();
  if (trovato) {
    if (!/^postgres(ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):/.test(trovato)) {
      console.error('In .env.local DATABASE_URL non punta a questo computer: mi fermo per non toccare un database online.');
      process.exit(2);
    }
    return trovato;
  }
  const url = `postgres://postgres:${casuale(18)}@127.0.0.1:${PORTA}/citta`;
  const righe = testo
    .split('\n')
    .filter((r) => r.trim() !== '' && !/^VITE_SUPABASE_/.test(r) && !/Database LOCALE di sviluppo \(npx supabase/.test(r));
  righe.unshift('# Database LOCALE (npm run db -- avvia). File ignorato da git: non va mai nel repository.', `DATABASE_URL=${url}`);
  writeFileSync(ENV, righe.join('\n') + '\n');
  console.log('Ho scritto DATABASE_URL in .env.local (password casuale).');
  return url;
}

function statoContenitore(): 'acceso' | 'spento' | 'assente' {
  try {
    return docker('inspect', '-f', '{{.State.Running}}', CONTENITORE) === 'true' ? 'acceso' : 'spento';
  } catch {
    return 'assente';
  }
}

async function aspettaPronto(url: string): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    const c = new pg.Client({ connectionString: url });
    try {
      await c.connect();
      await c.end();
      return;
    } catch {
      await c.end().catch(() => undefined);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
  throw new Error('Il database non risponde dopo 30 secondi.');
}

function seed(): string {
  if (!existsSync(SEED)) {
    const testo = readFileSync(SEED_ESEMPIO, 'utf8')
      .replaceAll('PASSWORD-DI-PROVA-1', casuale(12))
      .replaceAll('PASSWORD-DI-PROVA-2', casuale(12))
      .replace(/^-- "npm run db -- avvia" lo copia[\s\S]*?Online non viene mai usato\.\n/m, '-- Dati di prova del database LOCALE (creato da "npm run db -- avvia"). Ignorato da git.\n');
    writeFileSync(SEED, testo);
    console.log('Ho creato db/seed.sql: dentro ci sono email e password dei due docenti di prova.');
  }
  return readFileSync(SEED, 'utf8');
}

async function preparaDati(url: string): Promise<void> {
  const pool = new pg.Pool({ connectionString: url, max: 2 });
  try {
    await applicaMigrazioni(pool);
    const quanti = (await pool.query<{ n: number }>('select count(*)::int as n from auth.users')).rows[0].n;
    if (quanti === 0) {
      await pool.query(seed());
      console.log('Dati di prova caricati (due docenti, due classi).');
    }
  } finally {
    await pool.end();
  }
}

async function avvia(): Promise<void> {
  try {
    docker('info');
  } catch {
    console.error('Docker non risponde: apri Docker Desktop e riprova.');
    process.exit(2);
  }
  const url = indirizzo();
  const stato = statoContenitore();
  if (stato === 'assente') {
    const password = decodeURIComponent(new URL(url).password);
    docker(
      'run', '-d', '--name', CONTENITORE,
      '-e', `POSTGRES_PASSWORD=${password}`, '-e', 'POSTGRES_DB=citta',
      '-p', `127.0.0.1:${PORTA}:5432`,
      '-v', `${CONTENITORE}:/var/lib/postgresql/data`,
      IMMAGINE,
    );
    console.log('Database locale creato.');
  } else if (stato === 'spento') {
    docker('start', CONTENITORE);
  }
  await aspettaPronto(url);
  await preparaDati(url);
  console.log(`Database locale acceso su 127.0.0.1:${PORTA}. Ora: npm run dev`);
}

async function azzera(): Promise<void> {
  const url = indirizzo();
  if (statoContenitore() !== 'acceso') await avvia();
  const gestione = new URL(url);
  gestione.pathname = '/postgres';
  const c = new pg.Client({ connectionString: gestione.toString() });
  await c.connect();
  await c.query('drop database if exists citta with (force)');
  await c.query('create database citta');
  await c.end();
  await preparaDati(url);
  console.log('Database locale svuotato e ricaricato.');
}

const comando = process.argv[2];
if (comando === 'avvia') await avvia();
else if (comando === 'azzera') await azzera();
else if (comando === 'ferma') {
  if (statoContenitore() === 'acceso') docker('stop', CONTENITORE);
  console.log('Database locale spento (i dati restano).');
} else {
  console.log('Uso: npm run db -- avvia | ferma | azzera');
  process.exit(comando ? 2 : 0);
}
