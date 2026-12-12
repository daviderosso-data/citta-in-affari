// Generatore di numeri casuali "con seme" (algoritmo mulberry32).
// Lo stato del generatore vive dentro lo stato della partita: stessa partenza + stesse
// azioni = stessa partita. Serve per i test, per "annulla ultima mossa" e per il refresh.

export interface HasRng {
  rng: number;
}

/** Numero casuale tra 0 (incluso) e 1 (escluso). Avanza lo stato del generatore. */
export function rand(s: HasRng): number {
  const t = (s.rng + 0x6d2b79f5) | 0;
  s.rng = t;
  let r = Math.imul(t ^ (t >>> 15), t | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
}

/** Intero casuale tra 0 e n-1. */
export function randInt(s: HasRng, n: number): number {
  return Math.floor(rand(s) * n);
}

/** Lancio di un dado a 6 facce. */
export function rollDie(s: HasRng): number {
  return randInt(s, 6) + 1;
}

/** Copia mescolata di una lista (Fisher-Yates). */
export function shuffled<T>(s: HasRng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(s, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
