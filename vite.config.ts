import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * In sviluppo (npm run dev) il server delle richieste /api gira dentro Vite: un solo comando.
 * Serve DATABASE_URL in .env.local (la scrive "npm run db -- avvia"). Online, invece, il
 * server è server/index.ts.
 */
function serverLocale(): Plugin {
  let database = false;
  return {
    name: 'citta-server-locale',
    apply: 'serve',
    async configureServer(server) {
      if (process.env.VITEST) return;
      const env = loadEnv(server.config.mode, process.cwd(), '');
      if (!env.DATABASE_URL) return;
      const { creaApi } = await import('./server/api');
      try {
        const api = await creaApi({
          databaseUrl: env.DATABASE_URL,
          codiceDocente: env.CODICE_DOCENTE,
          log: (testo) => server.config.logger.info(testo),
        });
        database = true;
        server.middlewares.use((req, res, next) => {
          void api.gestisci(req, res).then((fatto) => fatto || next());
        });
        server.httpServer?.on('close', () => void api.chiudi());
      } catch (e) {
        server.config.logger.error(
          `[api] database locale non raggiungibile (${e instanceof Error ? e.message : String(e)}): accendilo con "npm run db -- avvia"`,
        );
      }
    },
    transformIndexHtml(html) {
      return html.replace('</head>', `<meta name="citta-database" content="${database ? '1' : '0'}"></head>`);
    },
  };
}

export default defineConfig({
  plugins: [react(), serverLocale()],
  test: {
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    environment: 'node',
  },
});
