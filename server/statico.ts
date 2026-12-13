// Serve il sito già costruito (cartella dist/): file con il tipo giusto, compressi, e
// index.html per tutti gli indirizzi delle pagine (/docente, /g/CODICE, …).

import { readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const TIPI: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};
const COMPRIMIBILI = new Set(['.html', '.js', '.css', '.json', '.svg', '.txt', '.webmanifest']);

interface File {
  tipo: string;
  corpo: Buffer;
  gzip?: Buffer;
  brotli?: Buffer;
  cache: string;
}

/**
 * "database" finisce in una riga di index.html: così la pagina sa subito se ci sono area
 * docente e partite individuali, o solo la partita veloce a squadre.
 */
export function creaSito(cartella: string, database: boolean) {
  const memoria = new Map<string, File | null>();
  const radice = normalize(cartella + sep);

  function carica(relativo: string): File | null {
    if (memoria.has(relativo)) return memoria.get(relativo)!;
    const percorso = normalize(join(radice, relativo));
    let file: File | null = null;
    if (percorso.startsWith(radice)) {
      try {
        if (statSync(percorso).isFile()) {
          const est = extname(percorso).toLowerCase();
          let corpo = readFileSync(percorso);
          if (relativo === 'index.html') {
            const segno = `<meta name="citta-database" content="${database ? '1' : '0'}">`;
            corpo = Buffer.from(corpo.toString('utf8').replace('</head>', `${segno}</head>`));
          }
          file = {
            tipo: TIPI[est] ?? 'application/octet-stream',
            corpo,
            // I file in assets/ hanno l'impronta nel nome: non cambiano mai.
            cache: relativo.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
          };
          if (COMPRIMIBILI.has(est) && corpo.length > 1024) {
            file.gzip = gzipSync(corpo, { level: 9 });
            file.brotli = brotliCompressSync(corpo);
          }
        }
      } catch {
        file = null;
      }
    }
    if (memoria.size < 2000) memoria.set(relativo, file);
    return file;
  }

  return function servi(req: IncomingMessage, res: ServerResponse): void {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' }).end();
      return;
    }
    let relativo = '';
    try {
      relativo = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname).replace(/^\/+/, '');
    } catch {
      res.writeHead(400).end();
      return;
    }
    let file = relativo ? carica(relativo) : null;
    // Un indirizzo senza estensione è una pagina dell'app: risponde index.html.
    if (!file && !extname(relativo)) file = carica('index.html');
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Non trovato');
      return;
    }
    const accetta = String(req.headers['accept-encoding'] ?? '');
    const [corpo, codifica] =
      file.brotli && /\bbr\b/.test(accetta) ? [file.brotli, 'br'] : file.gzip && /\bgzip\b/.test(accetta) ? [file.gzip, 'gzip'] : [file.corpo, ''];
    res.writeHead(200, {
      'content-type': file.tipo,
      'content-length': corpo.length,
      'cache-control': file.cache,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...(codifica ? { 'content-encoding': codifica, vary: 'accept-encoding' } : {}),
    });
    res.end(req.method === 'HEAD' ? undefined : corpo);
  };
}
