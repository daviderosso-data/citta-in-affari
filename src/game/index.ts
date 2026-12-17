// Punto d'ingresso del motore: il resto dell'app importa solo da qui.
export * from './types';
export {
  createGame,
  reduce,
  rollWith,
  seatById,
  businessById,
  ownerOf,
  activeEvent,
  undecidedSeats,
  elapsedAt,
  businessFigures,
  borrowable,
  breakEvenCustomers,
  taxesOn,
  effectiveReceipt,
  effectiveLoanPct,
  discountedPrice,
  auctionBase,
  bidLimit,
  minBid,
  rapidPrice,
  shopOf,
  priceSensitivityPct,
  servicePriceAt,
  investmentCost,
} from './engine';
export { netWorth, businessValue, scoreOf, ranking } from './scoring';
export type { Score, RankRow } from './scoring';
export { pushHistory, undoLast, resumeSaved, isUndoable } from './history';
export type { HistoryEntry } from './history';
export { checkInvariants } from './invariants';
export { publicState, NASCOSTA } from './public';
export { nuovaRegia, muovi, prossima, attesaProssima, attesi, ripresa } from './regia';
export type { Regia, Mossa, Pronto, Togli, TempiRegia } from './regia';
export { simulateGame } from './simulate';
export type { SimOptions, SimResult, TimingModel } from './simulate';
