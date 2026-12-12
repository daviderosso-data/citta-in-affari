import type { FeatureFlags, Mode, Rules } from '../game/types';

// Valori di default delle regole. L'admin potrà cambiarli alla creazione della partita
// e salvarli come preset. Nessuno di questi numeri compare nel motore.

export const LIVELLO_1: FeatureFlags = {
  ownerPricing: false,
  employees: false,
  upgrades: false,
  vat: false,
  undeclaredWork: false,
  taxPool: false,
  contracts: false,
  depreciation: false,
  sustainability: false,
};

const COMUNI = {
  level: 1 as const,
  deckId: 'generico',
  maxMinutes: 45,
  startingCash: 10000,
  salary: 1000,
  taxRatePct: 20,
  loanRatePct: 10,
  loanStep: 1000,
  loanMax: 5000,
  purchaseQuestions: true,
  purchaseDiscountPct: 10,
  bonusPrize: 300,
  supplierPrize: 300,
  pointsPerCorrect: 10,
};

export function regoleDefault(mode: Mode): Rules {
  if (mode === 'squadre') {
    // Squadre: turni in sequenza, quindi 2 dadi per fare più giri nello stesso tempo.
    return { ...COMUNI, mode, diceCount: 2, maxLaps: 5, decisionSeconds: 45, features: { ...LIVELLO_1 } };
  }
  return { ...COMUNI, mode, diceCount: 1, maxLaps: 8, decisionSeconds: 30, features: { ...LIVELLO_1 } };
}

/** Numero massimo di pedine per modalità. */
export const MAX_PEDINE: Record<Mode, number> = { squadre: 4, individuale: 9 };

/**
 * Stime dei tempi reali (in secondi), usate SOLO dalla simulazione per verificare
 * che una partita stia nei 45 minuti. Gli intervalli [min, max] sono tempi di riflessione.
 */
export interface StimaTempi {
  /** Squadre: lo studente si alza e viene alla LIM. */
  cambioTurno: number;
  /** Lancio del dado + movimento della pedina. */
  lancio: number;
  /** Lettura del conto del Via. */
  via: number;
  /** Riepilogo che avanza da solo. */
  riepilogo: number;
  offerta: [number, number];
  domanda: [number, number];
  banca: [number, number];
}

export const STIMA_TEMPI: Record<Mode, StimaTempi> = {
  squadre: { cambioTurno: 6, lancio: 5, via: 10, riepilogo: 5, offerta: [6, 20], domanda: [10, 40], banca: [6, 20] },
  individuale: { cambioTurno: 0, lancio: 5, via: 6, riepilogo: 6, offerta: [4, 15], domanda: [8, 34], banca: [4, 15] },
};

/**
 * Tempi dell'interfaccia, in millisecondi. Le animazioni durano al massimo 2-3 secondi
 * e si saltano con un tocco; i riepiloghi avanzano da soli.
 */
export const TEMPI_UI = {
  /** Dado che rotola prima di mostrare il risultato. */
  dado: 1100,
  /** Movimento della pedina: tempo per ogni casella. */
  passoPedina: 170,
  /** Scontrino del Via: una riga ogni tot. */
  rigaScontrino: 550,
  /** Scontrino del Via: attesa dopo l'ultima riga, prima di proseguire da soli. */
  via: 9000,
  /** Riepilogo senza spiegazioni da leggere. */
  riepilogo: 5000,
  /** Riepilogo con la spiegazione di una risposta. */
  riepilogoConSpiegazione: 11000,
};
