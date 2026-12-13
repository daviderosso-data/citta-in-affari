// Controlla un database Supabase "da fuori", come farebbe uno sconosciuto con il link del gioco.
// Usa SOLO la chiave pubblica e NON scrive niente: si può lanciare sul database online.
//
//   npm run verifica                                  controlla il database di .env.local
//   npm run verifica -- https://xxxx.supabase.co CHIAVE_PUBBLICA
//   npm run verifica -- https://xxxx.supabase.co CHIAVE_PUBBLICA https://indirizzo-del-sito
//
// Con il terzo argomento controlla anche che il sito pubblicato usi proprio quel database.

import { readFileSync } from 'node:fs';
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
const [argUrl, argChiave, argSito] = process.argv.slice(2);
const url = (argUrl ?? env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '');
const chiave = argChiave ?? env.VITE_SUPABASE_ANON_KEY ?? '';
const sito = (argSito ?? '').replace(/\/+$/, '');

/** Tutte le tabelle del progetto: chi non ha fatto l'accesso non deve leggerne nessuna. */
const TABELLE = [
  'admins', 'classes', 'students', 'rule_presets', 'games', 'game_seats', 'game_members',
  'game_public', 'blocked_words', 'game_state', 'game_actions', 'seat_results', 'answers',
];

type Esito = 'ok' | 'attenzione' | 'errore';
const SEGNO: Record<Esito, string> = { ok: '✓', attenzione: '!', errore: '✗' };
const conteggio: Record<Esito, number> = { ok: 0, attenzione: 0, errore: 0 };

function riga(esito: Esito, testo: string, dettaglio = ''): void {
  conteggio[esito] += 1;
  console.log(`  ${SEGNO[esito]} ${testo}${dettaglio ? `\n      ${dettaglio}` : ''}`);
}

/** Il ruolo scritto dentro una chiave vecchio tipo (JWT); null per le chiavi nuove. */
function ruoloDellaChiave(k: string): string | null {
  try {
    return (JSON.parse(Buffer.from(k.split('.')[1] ?? '', 'base64url').toString('utf8')) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  if (!url || !chiave) {
    console.error('Mancano indirizzo e chiave pubblica. Uso: npm run verifica -- https://xxxx.supabase.co CHIAVE_PUBBLICA');
    process.exit(2);
  }
  if (chiave.startsWith('sb_secret_') || ruoloDellaChiave(chiave) === 'service_role') {
    console.error('Questa è una chiave SEGRETA (service_role / secret): non va usata qui né messa su Railway.\nServe la chiave pubblica ("publishable" oppure "anon"). Se la segreta è finita in un file o in una chat, rigenerala dal pannello di Supabase.');
    process.exit(2);
  }

  const locale = /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url);
  console.log(`\nControllo di ${url}${locale ? '  (database locale)' : ''}\n`);

  // 1. Si raggiunge?
  try {
    const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: chiave }, signal: AbortSignal.timeout(8000) });
    if (r.ok) riga('ok', 'Il database risponde');
    else {
      riga('errore', 'Il database non risponde come dovrebbe', `risposta ${r.status}: indirizzo o chiave sbagliati, oppure progetto in pausa`);
      return;
    }
  } catch {
    riga('errore', 'Il database non si raggiunge', 'indirizzo sbagliato, niente rete, oppure progetto in pausa (si riattiva dal pannello di Supabase)');
    return;
  }

  const anon = createClient(url, chiave, { auth: { persistSession: false, autoRefreshToken: false } });

  // 2. Le migrazioni ci sono? Le funzioni dei giocatori devono rispondere.
  const trovata = await anon.rpc('trova_partita', { p_codice: 'ZZZZZZ' });
  if (trovata.error) riga('errore', 'Manca la funzione "trova_partita": le migrazioni non sono state applicate', trovata.error.message);
  else if (trovata.data !== null) riga('attenzione', 'Esiste una partita con il codice di prova ZZZZZZ', 'strano ma non grave');
  else riga('ok', 'Le funzioni per i giocatori ci sono (migrazioni applicate)');

  const risultato = await anon.rpc('mio_risultato', { p_codice: 'ZZZZZZ', p_token: 'x'.repeat(32) });
  if (risultato.error && /could not find|does not exist|schema cache/i.test(risultato.error.message)) {
    riga('errore', 'Manca la funzione "mio_risultato": l\'ultima migrazione (risultati) non è stata applicata', risultato.error.message);
  } else riga('ok', 'C\'è anche l\'ultima migrazione (risultati e classifiche)');

  // 3. Chi non ha fatto l'accesso non legge nessuna tabella.
  const aperte: string[] = [];
  const mancanti: string[] = [];
  for (const tabella of TABELLE) {
    const { data, error } = await anon.from(tabella).select('*').limit(1);
    if (error && /could not find|does not exist|schema cache/i.test(error.message)) mancanti.push(tabella);
    else if (!error && (data ?? []).length > 0) aperte.push(tabella);
  }
  if (aperte.length > 0) riga('errore', `Tabelle leggibili da chiunque: ${aperte.join(', ')}`, 'NON usare il sito con gli studenti finché non è risolto');
  else riga('ok', `Nessuna delle ${TABELLE.length} tabelle è leggibile senza accesso`);
  if (mancanti.length > 0) riga('errore', `Tabelle che non esistono: ${mancanti.join(', ')}`, 'le migrazioni non sono state applicate tutte');

  // 4. Nessuno può registrarsi da solo come docente (si legge l'impostazione, non si prova a registrarsi).
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: chiave }, signal: AbortSignal.timeout(8000) });
    const impostazioni = (await r.json()) as { disable_signup?: boolean };
    if (impostazioni.disable_signup === true) riga('ok', 'Le registrazioni libere sono spente');
    else if (locale) riga('attenzione', 'Le registrazioni libere sono accese', 'normale sul database locale; online vanno spente');
    else riga('errore', 'Le registrazioni libere sono ACCESE', 'Supabase: Authentication → Sign In / Providers → spegni "Allow new users to sign up"');
  } catch {
    riga('attenzione', 'Non sono riuscito a leggere le impostazioni di accesso');
  }

  // 5. Il canale in tempo reale (il "campanello" dei telefoni) si apre?
  const collegato = await new Promise<boolean>((fatto) => {
    const fine = setTimeout(() => fatto(false), 10000);
    anon.channel(`partita:verifica-${Date.now()}`).subscribe((stato) => {
      if (stato === 'SUBSCRIBED') {
        clearTimeout(fine);
        fatto(true);
      }
    });
  });
  if (collegato) riga('ok', 'Il tempo reale funziona con questa chiave');
  else riga('attenzione', 'Il tempo reale non si è collegato in 10 secondi', 'il gioco funziona lo stesso (i telefoni rileggono ogni 3 secondi), ma è più lento a reagire');
  await anon.removeAllChannels();

  // 6. Il sito pubblicato usa questo database?
  if (sito) {
    try {
      const pagina = await (await fetch(`${sito}/`, { signal: AbortSignal.timeout(8000) })).text();
      const file = /assets\/index-[^"]+\.js/.exec(pagina)?.[0];
      const codice = file ? await (await fetch(`${sito}/${file}`, { signal: AbortSignal.timeout(15000) })).text() : '';
      if (codice.includes(new URL(url).host)) riga('ok', 'Il sito pubblicato usa questo database');
      else riga('errore', 'Il sito pubblicato NON usa questo database', 'su Railway mancano le variabili VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY, oppure serve un nuovo deploy');
      if (/sb_secret_|service_role/.test(codice)) riga('errore', 'Nel codice del sito compare una chiave segreta', 'rigenerala SUBITO dal pannello di Supabase e toglila da Railway');
    } catch {
      riga('attenzione', `Non sono riuscito a leggere ${sito}`);
    }
  }

  console.log(`\n${conteggio.ok} a posto, ${conteggio.attenzione} da guardare, ${conteggio.errore} da correggere.\n`);
}

await main();
process.exit(conteggio.errore > 0 ? 1 : 0);
