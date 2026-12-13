// C'è il database? Lo dice il server, con una riga in index.html (vedi server/statico.ts e,
// in sviluppo, vite.config.ts): c'è se il server ha la variabile DATABASE_URL.
// Senza, l'app funziona solo a squadre su un solo schermo.

export const databaseAttivo =
  typeof document !== 'undefined' && document.querySelector('meta[name="citta-database"]')?.getAttribute('content') === '1';
