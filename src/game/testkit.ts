// Aiuti per i test del motore (non usati dall'app).

import { MAZZO_GENERICO, regoleDefault } from '../content';
import { createGame, reduce, rollWith } from './engine';
import type { Action, Content, GameState, Mode, Rules, SeatId, SeatState } from './types';

/**
 * Il contenuto vero, con una differenza: l'Imprevisto a metà del lato destro torna a essere una
 * Sosta libera. Il tabellone del gioco non ne ha più, ma il motore la conosce ancora e ai test
 * serve una casella dove non succede niente.
 */
const POSTO_DELLA_SOSTA = 10;
export const C: Content = {
  ...MAZZO_GENERICO,
  board: MAZZO_GENERICO.board.map((t, i) => (i === POSTO_DELLA_SOSTA ? { kind: 'sosta', name: 'Sosta libera' } : t)),
};

/** Indice della casella di un'attività, oppure della prima casella di un certo tipo. */
export function tile(idOrKind: string): number {
  const i = C.board.findIndex((t) => t.businessId === idOrKind || t.kind === idOrKind);
  if (i < 0) throw new Error(`Casella non trovata: ${idOrKind}`);
  return i;
}

export function newGame(mode: Mode, seats: number, over: Partial<Rules> = {}, content: Content = C): GameState {
  const list = Array.from({ length: seats }, (_, i) => ({ id: `p${i + 1}`, name: `P${i + 1}` }));
  return createGame({ ...regoleDefault(mode), ...over }, list, content, 42, 0);
}

/** Regole da passare a newGame per provare l'acquisto diretto, senza asta e senza quiz a raffica. */
export function senzaAsta(mode: Mode, over: Partial<Rules> = {}): Partial<Rules> {
  return { ...over, features: { ...regoleDefault(mode).features, auction: false, rapidQuiz: false } };
}

/** Copia lo stato e lo modifica: serve a preparare una situazione precisa. */
export function patch(state: GameState, fn: (s: GameState) => void): GameState {
  const s = structuredClone(state);
  fn(s);
  return s;
}

export function seat(state: GameState, id: SeatId): SeatState {
  const s = state.seats.find((x) => x.id === id);
  if (!s) throw new Error(`Pedina non trovata: ${id}`);
  return s;
}

/** Assegna un'attività a una pedina senza farla pagare (solo per preparare i test). */
export function give(state: GameState, id: SeatId, ...businessIds: string[]): GameState {
  return patch(state, (s) => {
    const st = s.seats.find((x) => x.id === id)!;
    st.businesses.push(...businessIds);
  });
}

/** Imposta un debito mantenendo i conti coerenti (i contanti aumentano dello stesso importo). */
export function lend(state: GameState, id: SeatId, amount: number): GameState {
  return patch(state, (s) => {
    const st = s.seats.find((x) => x.id === id)!;
    st.debt += amount;
    st.cash += amount;
    st.flows.prestito += amount;
    st.loansTaken += amount;
  });
}

/**
 * Manda le pedine attive su caselle precise con un lancio da 1.
 * Chi non è indicato finisce sulla Sosta libera (nessun effetto).
 * Non passa mai dal Via (per quello i test usano rollWith direttamente).
 */
export function rollTo(state: GameState, targets: Record<SeatId, number>, at: number, content: Content = C): GameState {
  const sosta = tile('sosta');
  const prepared = patch(state, (s) => {
    for (const id of s.active) {
      const target = targets[id] ?? sosta;
      s.seats.find((x) => x.id === id)!.position = target - 1;
    }
  });
  const dice: Record<SeatId, number[]> = {};
  for (const id of prepared.active) dice[id] = [1];
  return rollWith(prepared, content, dice, at);
}

/** Applica una sequenza di azioni. */
export function run(state: GameState, actions: Action[], content: Content = C): GameState {
  return actions.reduce((s, a) => reduce(s, a, content), state);
}
