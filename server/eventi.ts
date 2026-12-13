// Il "campanello": il database avvisa il server (LISTEN/NOTIFY di Postgres), il server lo
// ripete ai browser iscritti a quel canale (Server-Sent Events, una connessione HTTP che
// resta aperta). Il messaggio non porta dati: dice solo "rileggi".
//
// Canali: "partita:<id>" (è cambiata la vista pubblica) e "mosse:<id>" (è arrivata una mossa).

import type { IncomingMessage, ServerResponse } from 'node:http';
import pg from 'pg';

const CANALE = /^(partita|mosse):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_ISCRITTI = 3000;
/** Un segno di vita ogni tanto, perché i proxy non chiudano le connessioni ferme. */
const BATTITO_MS = 25_000;

export interface Campanello {
  iscrivi(canale: string, req: IncomingMessage, res: ServerResponse): void;
  chiudi(): Promise<void>;
}

export function creaCampanello(databaseUrl: string, log: (testo: string) => void): Campanello {
  const iscritti = new Map<string, Set<ServerResponse>>();
  let quanti = 0;
  let ascoltatore: pg.Client | null = null;
  let chiuso = false;
  let attesa = 1000;

  function suona(canale: string): void {
    for (const res of iscritti.get(canale) ?? []) res.write('data: rileggi\n\n');
  }

  async function collega(): Promise<void> {
    if (chiuso) return;
    const c = new pg.Client({ connectionString: databaseUrl });
    c.on('notification', (n) => n.payload && suona(n.payload));
    c.on('error', (e) => {
      log(`[eventi] collegamento perso: ${e.message}`);
      void c.end().catch(() => undefined);
    });
    c.on('end', () => {
      if (ascoltatore === c) ascoltatore = null;
      if (chiuso) return;
      // I telefoni intanto rileggono da soli ogni pochi secondi: si riprova con calma.
      setTimeout(() => void collega(), attesa);
      attesa = Math.min(attesa * 2, 30_000);
    });
    try {
      await c.connect();
      await c.query('listen citta_eventi');
      ascoltatore = c;
      attesa = 1000;
      // Dopo un buco di collegamento si può essere perso un avviso: tutti rileggono.
      for (const canale of iscritti.keys()) suona(canale);
    } catch (e) {
      log(`[eventi] non riesco ad ascoltare il database: ${e instanceof Error ? e.message : String(e)}`);
      await c.end().catch(() => undefined);
    }
  }
  void collega();

  const battito = setInterval(() => {
    for (const gruppo of iscritti.values()) for (const res of gruppo) res.write(': .\n\n');
  }, BATTITO_MS);
  battito.unref();

  return {
    iscrivi(canale, req, res) {
      if (!CANALE.test(canale)) {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('canale non valido');
        return;
      }
      if (quanti >= MAX_ISCRITTI) {
        res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '10' }).end('troppi collegamenti');
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      res.write('retry: 3000\n\n');
      const gruppo = iscritti.get(canale) ?? new Set<ServerResponse>();
      gruppo.add(res);
      iscritti.set(canale, gruppo);
      quanti += 1;
      const via = () => {
        if (!gruppo.delete(res)) return;
        quanti -= 1;
        if (gruppo.size === 0) iscritti.delete(canale);
      };
      req.on('close', via);
      res.on('error', via);
    },
    async chiudi() {
      chiuso = true;
      clearInterval(battito);
      for (const gruppo of iscritti.values()) for (const res of gruppo) res.end();
      iscritti.clear();
      await ascoltatore?.end().catch(() => undefined);
    },
  };
}
