// "Annulla ultima mossa": lo stato è un semplice oggetto, quindi annullare significa
// tornare allo stato salvato prima della mossa. Funzioni pure, usate da chi fa da host.

import type { Action, GameState } from './types';

export interface HistoryEntry {
  /** Lo stato com'era PRIMA della mossa. */
  before: GameState;
  action: Action['type'];
}

/**
 * Le mosse che si possono annullare. I passaggi automatici (fine animazione, riepilogo,
 * pausa) non contano: annullando si torna sempre a un momento in cui qualcuno ha scelto.
 */
const ANNULLABILI: ReadonlySet<Action['type']> = new Set([
  'ROLL',
  'BUY_DECISION',
  'ANSWER',
  'BANK',
  'SET_PRICE',
  'INVEST',
  'INVEST_ANSWER',
  'BID',
  'AUCTION_PASS',
  'AUCTION_END',
  'RAPID_ANSWER',
  'TIMEOUT',
  'SKIP_TURN',
  'ADJUST_CASH',
  'END_NOW',
]);

export function isUndoable(action: Action['type']): boolean {
  return ANNULLABILI.has(action);
}

/** Aggiunge una mossa alla cronologia, tenendo solo le ultime "cap". */
export function pushHistory(history: HistoryEntry[], before: GameState, action: Action['type'], cap = 12): HistoryEntry[] {
  if (!isUndoable(action)) return history;
  return [...history, { before, action }].slice(-cap);
}

/**
 * Torna allo stato precedente all'ultima mossa. L'orologio riparte da "now":
 * il tempo passato dopo la mossa annullata non viene contato.
 */
export function undoLast(history: HistoryEntry[], now: number): { state: GameState; history: HistoryEntry[] } | null {
  const last = history[history.length - 1];
  if (!last) return null;
  return {
    state: { ...last.before, clock: { ...last.before.clock, lastAt: now } },
    history: history.slice(0, -1),
  };
}

/**
 * Riprende una partita salvata (per esempio dopo aver ricaricato la pagina): il tempo passato
 * a pagina chiusa non conta e la partita riparte in pausa, così nessun timer scade da solo.
 */
export function resumeSaved(state: GameState, now: number): GameState {
  if (state.phase === 'finita') return state;
  return { ...state, clock: { ...state.clock, lastAt: now, paused: true } };
}
