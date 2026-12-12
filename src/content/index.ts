import type { Content } from '../game/types';
import { ATTIVITA, TABELLONE } from './tabellone';
import { IMPREVISTI } from './imprevisti';
import { EVENTI } from './eventi';
import { DOMANDE_BONUS } from './domandeBonus';
import { DOMANDE_FORNITORE } from './domandeFornitore';
import { domandeAcquisto } from './domandeAcquisto';

/** Mazzo generico dell'MVP. I mazzi "bar" e "salone" si aggiungeranno qui. */
export const MAZZO_GENERICO: Content = {
  deckId: 'generico',
  board: TABELLONE,
  businesses: ATTIVITA,
  cards: IMPREVISTI,
  bonusQuestions: DOMANDE_BONUS,
  supplierQuestions: DOMANDE_FORNITORE,
  events: EVENTI,
  purchaseQuestions: domandeAcquisto,
};

export const MAZZI: Record<string, Content> = {
  generico: MAZZO_GENERICO,
};

export function mazzo(deckId: string): Content {
  return MAZZI[deckId] ?? MAZZO_GENERICO;
}

export { regoleDefault, MAX_PEDINE, STIMA_TEMPI, LIVELLO_1, SCAGLIONI, TEMPI_UI } from './regole';
export type { StimaTempi } from './regole';
