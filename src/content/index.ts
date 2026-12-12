import type { Content } from '../game/types';
import { ATTIVITA, TABELLONE } from './tabellone';
import { EVENTI } from './eventi';
import { DOMANDE_IMPREVISTO } from './domandeImprevisto';
import { DOMANDE_FORNITORE } from './domandeFornitore';
import { domandeAcquisto } from './domandeAcquisto';
import { DOMANDE_RAFFICA } from './domandeRaffica';
import { INVESTIMENTI, domandeInvestimento } from './investimenti';

/** Mazzo generico dell'MVP. I mazzi "bar" e "salone" si aggiungeranno qui. */
export const MAZZO_GENERICO: Content = {
  deckId: 'generico',
  board: TABELLONE,
  businesses: ATTIVITA,
  chanceQuestions: DOMANDE_IMPREVISTO,
  supplierQuestions: DOMANDE_FORNITORE,
  events: EVENTI,
  rapidQuestions: DOMANDE_RAFFICA,
  purchaseQuestions: domandeAcquisto,
  investments: INVESTIMENTI,
  investmentQuestions: domandeInvestimento,
};

export const MAZZI: Record<string, Content> = {
  generico: MAZZO_GENERICO,
};

export function mazzo(deckId: string): Content {
  return MAZZI[deckId] ?? MAZZO_GENERICO;
}

export { regoleDefault, MAX_PEDINE, STIMA_TEMPI, LIVELLO_1, SCAGLIONI, TEMPI_UI, TEMPI_REGIA, RILANCIO_GRANDE } from './regole';
export type { StimaTempi } from './regole';
