// Il server online (Railway): serve il sito e, se c'è il database, anche le richieste /api.
//
// Variabili:
//   PORT            la porta (la sceglie Railway)
//   DATABASE_URL    l'indirizzo del database Postgres; senza, il sito mostra solo un avviso
//   CODICE_DOCENTE  facoltativa: permette di creare o reimpostare l'account docente

import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { creaApi, type Api } from './api';
import { creaSito } from './statico';

const porta = Number(process.env.PORT ?? 3000);
const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
const cartella = fileURLToPath(new URL('../dist/', import.meta.url));

let api: Api | null = null;
if (databaseUrl) {
  try {
    api = await creaApi({ databaseUrl, codiceDocente: process.env.CODICE_DOCENTE });
    console.log('[server] database collegato');
  } catch (e) {
    // Meglio fermarsi subito: Railway lo segnala e la versione precedente resta online.
    console.error('[server] non riesco a usare il database:', e instanceof Error ? e.message : e);
    process.exit(1);
  }
} else {
  console.log('[server] DATABASE_URL non impostata: il sito mostra solo un avviso, non si può giocare');
}

const servi = creaSito(cartella, api !== null);

const server = createServer((req, res) => {
  const percorso = (req.url ?? '/').split('?')[0];
  if (percorso.startsWith('/api/')) {
    if (api) {
      void api.gestisci(req, res);
    } else if (percorso === '/api/stato' || percorso === '/api/salute') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end('{"database":false,"registrazione":false}');
    } else {
      res.writeHead(503, { 'content-type': 'application/json' }).end('{"error":{"message":"database_assente"}}');
    }
    return;
  }
  servi(req, res);
});

server.listen(porta, '0.0.0.0', () => console.log(`[server] in ascolto sulla porta ${porta}`));

// Railway ferma il vecchio server quando parte il nuovo: si chiude con ordine.
for (const segnale of ['SIGTERM', 'SIGINT'] as const) {
  process.on(segnale, () => {
    server.close();
    void (api?.chiudi() ?? Promise.resolve()).finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
}
