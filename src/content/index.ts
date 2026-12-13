import type { Content, Question } from '../game/types';
import { ATTIVITA, TABELLONE } from './tabellone';
import { EVENTI } from './eventi';
import { DOMANDE_IMPREVISTO } from './domandeImprevisto';
import { DOMANDE_FORNITORE } from './domandeFornitore';
import { domandeAcquisto } from './domandeAcquisto';
import { DOMANDE_RAFFICA } from './domandeRaffica';
import { INVESTIMENTI, domandeInvestimento } from './investimenti';
import { DOMANDE_DI_PARTENZA, type DomandePartita } from './domande';

/** Le domande già pronte con la loro difficoltà (per il bordo colorato in partita). */
const DIFFICOLTA_PRONTE = new Map(DOMANDE_DI_PARTENZA.map((d) => [d.id, d.difficolta]));
function conDifficolta<Q extends Question>(lista: Q[]): Q[] {
  return lista.map((q) => (DIFFICOLTA_PRONTE.has(q.id) ? { ...q, difficulty: DIFFICOLTA_PRONTE.get(q.id) } : q));
}

/** Mazzo generico dell'MVP. I mazzi "bar" e "salone" si aggiungeranno qui. */
export const MAZZO_GENERICO: Content = {
  deckId: 'generico',
  board: TABELLONE,
  businesses: ATTIVITA,
  chanceQuestions: conDifficolta(DOMANDE_IMPREVISTO),
  supplierQuestions: conDifficolta(DOMANDE_FORNITORE),
  events: EVENTI,
  rapidQuestions: conDifficolta(DOMANDE_RAFFICA),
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

const conDomande = new WeakMap<DomandePartita, Map<string, Content>>();

/**
 * Il mazzo di una partita con le domande scelte dal docente (salvate con la partita).
 * Senza domande, o per un tipo rimasto vuoto, valgono quelle già pronte. Lo stesso oggetto
 * "domande" dà sempre lo stesso mazzo, così React non ricalcola niente a ogni mossa.
 */
export function contenutoPartita(deckId: string, domande?: DomandePartita | null): Content {
  const base = mazzo(deckId);
  if (!domande) return base;
  const perMazzo = conDomande.get(domande) ?? new Map<string, Content>();
  conDomande.set(domande, perMazzo);
  let c = perMazzo.get(deckId);
  if (!c) {
    c = {
      ...base,
      chanceQuestions: domande.imprevisto?.length ? domande.imprevisto : base.chanceQuestions,
      supplierQuestions: domande.fornitore?.length ? domande.fornitore : base.supplierQuestions,
      rapidQuestions: domande.raffica?.length ? domande.raffica : base.rapidQuestions,
    };
    perMazzo.set(deckId, c);
  }
  return c;
}

export { regoleDefault, MAX_PEDINE, STIMA_TEMPI, LIVELLO_1, SCAGLIONI, TEMPI_UI, TEMPI_REGIA } from './regole';
export type { StimaTempi } from './regole';
export * from './domande';
