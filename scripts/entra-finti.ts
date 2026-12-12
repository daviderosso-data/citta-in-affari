// Fa entrare dei giocatori finti in una sala d'attesa, per provare senza tanti telefoni.
// Funziona SOLO sul database locale (npx supabase start): si rifiuta di toccare quello online.
//
//   npm run finti -- CODICE 12
//
// I giocatori finti usano i nickname della classe ancora liberi; se non bastano ne creano di nuovi.

import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

function variabili(): Record<string, string> {
  try {
    const testo = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
    return Object.fromEntries([...testo.matchAll(/^(\w+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
  } catch {
    return {};
  }
}

const env = variabili();
const url = env.VITE_SUPABASE_URL ?? '';
const chiave = env.VITE_SUPABASE_ANON_KEY ?? '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url) || !chiave) {
  console.error('Questo script funziona solo con il database locale: controlla .env.local e "npx supabase start".');
  process.exit(1);
}

const [codice, quantiTesto] = process.argv.slice(2);
const quanti = Number(quantiTesto ?? 9);
if (!codice || !Number.isInteger(quanti) || quanti < 1 || quanti > 40) {
  console.error('Uso: npm run finti -- CODICE [quanti, da 1 a 40]');
  process.exit(1);
}

const NOMI = ['Ambra', 'Bruno', 'Carla', 'Dario', 'Elisa', 'Fabio', 'Greta', 'Ivan', 'Jasmine', 'Karim', 'Lia', 'Marco',
  'Noemi', 'Oscar', 'Perla', 'Rocco', 'Sofia', 'Tito', 'Viola', 'Zeno'];

const db = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false } });
const liberi = ((await db.rpc('elenco_nickname', { p_codice: codice })).data as string[] | null) ?? [];

let entrati = 0;
for (let i = 0; i < quanti; i++) {
  const esistente = liberi[i];
  const nickname = esistente ?? `${NOMI[i % NOMI.length]}${Math.floor(Math.random() * 90 + 10)}`;
  const { data, error } = await db.rpc('entra_in_partita', {
    p_codice: codice,
    p_nickname: nickname,
    p_nome: esistente ? '' : 'Finto',
    p_cognome: esistente ? '' : 'Giocatore',
    p_token: randomBytes(32).toString('hex'),
  });
  if (error) console.error(`  ${nickname}: ${error.message}`);
  else {
    entrati++;
    console.log(`  ${(data as { nickname: string }).nickname} è entrato`);
  }
}
console.log(`${entrati} giocatori finti entrati nella partita ${codice.toUpperCase()}.`);
