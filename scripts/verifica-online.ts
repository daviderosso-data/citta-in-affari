// Controlla il sito "da fuori", come farebbe uno sconosciuto con il link del gioco.
// Non fa l'accesso e non scrive niente: si può lanciare sul sito online.
//
//   npm run verifica -- https://indirizzo-del-sito     il sito online (Railway)
//   npm run verifica                                   il sito di "npm run dev" su questo computer

import { ClientDb } from '../src/net/client';

const sito = (process.argv[2] ?? 'http://127.0.0.1:5173').replace(/\/+$/, '');

/** Tutte le tabelle dell'app: chi non ha fatto l'accesso non deve leggerne nessuna. */
const TABELLE = [
  'admins', 'classes', 'students', 'rule_presets', 'games', 'game_seats', 'game_members',
  'game_public', 'blocked_words', 'game_state', 'game_actions', 'seat_results', 'answers', 'domande',
];

type Esito = 'ok' | 'attenzione' | 'errore';
const SEGNO: Record<Esito, string> = { ok: '✓', attenzione: '!', errore: '✗' };
const conteggio: Record<Esito, number> = { ok: 0, attenzione: 0, errore: 0 };

function riga(esito: Esito, testo: string, dettaglio = ''): void {
  conteggio[esito] += 1;
  console.log(`  ${SEGNO[esito]} ${testo}${dettaglio ? `\n      ${dettaglio}` : ''}`);
}

async function leggi(percorso: string): Promise<Response | null> {
  try {
    return await fetch(`${sito}${percorso}`, { signal: AbortSignal.timeout(15_000) });
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  console.log(`\nControllo di ${sito}\n`);

  // 1. Il sito risponde? Ha il database?
  const stato = await leggi('/api/stato');
  if (!stato?.ok) {
    riga('errore', 'Il sito non risponde', 'indirizzo sbagliato, sito spento, oppure deploy non ancora finito');
    return;
  }
  const { database, registrazione } = (await stato.json()) as { database?: boolean; registrazione?: boolean };
  if (!database) {
    riga('errore', 'Il sito non ha il database', 'su Railway manca la variabile DATABASE_URL nel servizio del sito, oppure il server non riesce a usarla (guarda i log)');
    return;
  }
  riga('ok', 'Il sito risponde e ha il database');
  if (registrazione) riga('attenzione', 'CODICE_DOCENTE è impostata', 'chi conosce il codice può creare o reimpostare l\'account docente: toglila da Railway quando hai finito');
  else riga('ok', 'Nessuno può creare account docente (CODICE_DOCENTE non impostata)');

  const html = await (await leggi('/'))?.text();
  if (html?.includes('<meta name="citta-database" content="1">')) riga('ok', 'La pagina sa che c\'è il database (area docente visibile)');
  else riga('errore', 'La pagina non sa che c\'è il database');

  const anon = new ClientDb(sito, null);

  // 2. Le migrazioni ci sono? Le funzioni dei giocatori devono rispondere.
  const trovata = await anon.rpc('trova_partita', { p_codice: 'ZZZZZZ' });
  if (trovata.error) riga('errore', 'Manca la funzione "trova_partita": le migrazioni non sono state applicate', trovata.error.message);
  else riga('ok', 'Le funzioni per i giocatori ci sono (migrazioni applicate)');
  const risultato = await anon.rpc('mio_risultato', { p_codice: 'ZZZZZZ', p_token: 'x'.repeat(64) });
  if (risultato.error) riga('errore', 'Manca la funzione "mio_risultato": l\'ultima migrazione non è stata applicata', risultato.error.message);
  else riga('ok', 'C\'è anche la migrazione dei risultati e delle classifiche');

  // 3. Chi non ha fatto l'accesso non legge nessuna tabella, e quelle interne non esistono per lui.
  const aperte: string[] = [];
  for (const tabella of TABELLE) {
    const { data, error } = await anon.from(tabella).select('*').limit(1);
    if (!error && (data ?? []).length > 0) aperte.push(tabella);
  }
  const interne = await anon.from('sessioni').select('*');
  if (aperte.length > 0) riga('errore', `Tabelle leggibili da chiunque: ${aperte.join(', ')}`, 'NON usare il sito con gli studenti finché non è risolto');
  else if (!interne.error) riga('errore', 'La tabella delle sessioni risponde a chiunque');
  else riga('ok', `Nessuna delle ${TABELLE.length} tabelle si legge senza accesso`);

  // 4. L'accesso funziona (con dati inventati deve dire "credenziali errate", non dare errore).
  const prova = await anon.accedi(`nessuno-${Date.now()}@esempio.it`, 'password-inventata');
  if (prova.error?.message === 'credenziali_errate') riga('ok', 'La pagina di accesso del docente risponde');
  else if (prova.error?.message === 'troppi_tentativi') riga('attenzione', 'Troppi tentativi di accesso da questo computer: riprova fra 10 minuti');
  else riga('errore', 'La pagina di accesso non risponde come dovrebbe', prova.error?.message ?? 'accesso riuscito con dati inventati!');

  // 5. Il campanello in tempo reale si apre?
  const ac = new AbortController();
  const fine = setTimeout(() => ac.abort(), 10_000);
  try {
    const r = await fetch(`${sito}/api/eventi?canale=partita:00000000-0000-4000-8000-000000000000`, { signal: ac.signal });
    const primo = await r.body?.getReader().read();
    if (r.ok && new TextDecoder().decode(primo?.value).includes('retry')) riga('ok', 'Il campanello in tempo reale funziona');
    else riga('attenzione', 'Il campanello in tempo reale non risponde', 'il gioco funziona lo stesso (i telefoni rileggono ogni 3 secondi), ma è più lento a reagire');
  } catch {
    riga('attenzione', 'Il campanello in tempo reale non si è aperto in 10 secondi', 'il gioco funziona lo stesso, ma è più lento a reagire');
  } finally {
    clearTimeout(fine);
    ac.abort();
  }

  // 6. Nel codice del sito non c'è nessun indirizzo del database.
  const file = /assets\/index-[^"]+\.js/.exec(html ?? '')?.[0];
  const codice = file ? await (await leggi(`/${file}`))?.text() : '';
  if (codice && /postgres(ql)?:\/\//.test(codice)) riga('errore', 'Nel codice del sito c\'è un indirizzo del database', 'cambia SUBITO la password del database su Railway');
  else riga('ok', 'Nel codice del sito non c\'è nessun indirizzo del database');

  console.log(`\n${conteggio.ok} a posto, ${conteggio.attenzione} da guardare, ${conteggio.errore} da correggere.\n`);
}

await main();
process.exit(conteggio.errore > 0 ? 1 : 0);
