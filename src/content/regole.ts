import type { FeatureFlags, Mode, Rules, TaxBracket } from '../game/types';

// Valori di default delle regole. L'admin potrà cambiarli alla creazione della partita
// e salvarli come preset. Nessuno di questi numeri compare nel motore.

export const LIVELLO_1: FeatureFlags = {
  progressiveTax: true,
  // Attività libere all'asta, e quiz a raffica sul prezzo per chi vince.
  auction: true,
  rapidQuiz: true,
  // Gestione prima del lancio: prezzo scelto dal proprietario e investimenti con domanda.
  ownerPricing: true,
  investments: true,
  employees: false,
  vat: false,
  undeclaredWork: false,
  taxPool: false,
  contracts: false,
  depreciation: false,
  sustainability: false,
};

/**
 * Scaglioni delle tasse sull'utile di un giro, sul modello dell'IRPEF (23%, 33%, 43%).
 * Ogni aliquota si applica solo alla parte di utile dentro il suo scaglione.
 * Le soglie sono in euro di gioco: un giro con 2-3 attività sta nel primo o nel secondo scaglione.
 */
export const SCAGLIONI: TaxBracket[] = [
  { upTo: 3000, ratePct: 23 },
  { upTo: 6000, ratePct: 33 },
  { upTo: null, ratePct: 43 },
];

const COMUNI = {
  level: 1 as const,
  deckId: 'generico',
  maxMinutes: 45,
  startingCash: 10000,
  salary: 1000,
  taxRatePct: 20,
  taxBrackets: SCAGLIONI,
  loanRatePct: 10,
  loanStep: 1000,
  loanMax: 5000,
  purchaseQuestions: true,
  purchaseDiscountPct: 10,
  // Asta: si parte da metà del prezzo di listino, con rilanci da 200 €.
  auctionBasePct: 50,
  auctionStep: 200,
  // Quiz a raffica: -5% sul prezzo per ogni risposta giusta, +5% per ogni sbagliata, al massimo 25%.
  rapidStepPct: 5,
  rapidMaxPct: 25,
  // Prezzi: 5 scalini (da -20% a +20% sul listino). Ogni scalino sposta il 15% dei clienti,
  // meno i punti qualità dell'attività.
  priceLevels: 2,
  priceStepPct: 10,
  priceCustomersPct: 15,
  // Investimenti: costo arrotondato ai 100 €; chi sbaglia la domanda ottiene metà dell'effetto.
  investStep: 100,
  investWrongPct: 50,
  // Imprevisto: domanda difficile. Giusta: premio. Sbagliata o non data: penale.
  chanceBonus: 500,
  chanceMalus: 300,
  pointsPerCorrect: 10,
};

export function regoleDefault(mode: Mode): Rules {
  if (mode === 'squadre') {
    // Squadre: turni in sequenza, quindi 2 dadi per fare più giri nello stesso tempo.
    // Asta al rialzo: l'attività è aggiudicata dopo 8 secondi senza rilanci.
    return {
      ...COMUNI,
      mode,
      diceCount: 2,
      // Il timer chiude a fine round: con la gestione (prezzi, investimenti) un round può durare
      // 6-7 minuti, quindi qui scatta 2 minuti prima per restare sotto i 50.
      maxMinutes: 43,
      maxLaps: 3,
      decisionSeconds: 45,
      turnSeconds: 60,
      auctionSeconds: 8,
      rapidSeconds: 30,
      features: { ...LIVELLO_1 },
    };
  }
  // Asta in busta chiusa: 20 secondi per fare la propria offerta sul telefono.
  return {
    ...COMUNI,
    mode,
    diceCount: 1,
    maxLaps: 6,
    decisionSeconds: 30,
    turnSeconds: 45,
    auctionSeconds: 20,
    rapidSeconds: 30,
    features: { ...LIVELLO_1 },
  };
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
  /** Domanda difficile dell'imprevisto: più passaggi, più tempo. */
  imprevisto: [number, number];
  /** Un'operazione in banca (aprire, scegliere l'importo, confermare). */
  banca: [number, number];
  /** Probabilità di passare dalla banca prima del lancio (0-1). */
  bancaPrimaDelLancio: number;
  /** Asta al rialzo: secondi tra un rilancio e il successivo. */
  rilancio: [number, number];
  /** Asta in busta chiusa: secondi per decidere e scrivere l'offerta. */
  busta: [number, number];
  /** Quiz a raffica: secondi per ogni risposta. */
  raffica: [number, number];
  /** Probabilità che chi possiede un'attività faccia gestione nel suo turno (0-1). */
  gestione: number;
  /** Secondi per scegliere un nuovo prezzo. */
  prezzo: [number, number];
  /** Secondi per scegliere un investimento (la domanda che segue usa i tempi di "domanda"). */
  investimento: [number, number];
}

export const STIMA_TEMPI: Record<Mode, StimaTempi> = {
  // "via": il conto economico non ha timer, la squadra lo legge e lo commenta con calma.
  squadre: {
    cambioTurno: 6,
    lancio: 5,
    via: 40,
    riepilogo: 5,
    offerta: [6, 20],
    domanda: [10, 40],
    imprevisto: [20, 50],
    banca: [8, 20],
    bancaPrimaDelLancio: 0.1,
    rilancio: [2, 5],
    busta: [8, 18],
    // Alla LIM la squadra legge ad alta voce e si consulta: più lenta di chi gioca da solo.
    raffica: [4, 9],
    // Gestione: una squadra su quattro, quando ha un'attività, cambia un prezzo o investe.
    gestione: 0.25,
    prezzo: [8, 20],
    investimento: [10, 25],
  },
  individuale: {
    cambioTurno: 0,
    lancio: 5,
    via: 25,
    riepilogo: 6,
    offerta: [4, 15],
    domanda: [8, 34],
    imprevisto: [15, 36],
    banca: [5, 15],
    bancaPrimaDelLancio: 0.1,
    rilancio: [2, 5],
    busta: [8, 18],
    raffica: [3, 8],
    // Dal telefono, mentre il round va avanti: non allunga la partita.
    gestione: 0.3,
    prezzo: [5, 15],
    investimento: [8, 20],
  },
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
  /** Riepilogo con l'esito di un'asta. */
  riepilogoAsta: 8000,
  /** Quiz a raffica: pausa prima che i pulsanti della domanda successiva si attivino (evita il doppio tocco). */
  raffica: 350,
  /** Effetti (tappa f4): quanto ci mettono i contanti a scorrere fino al nuovo valore. */
  contatore: 700,
  /** Effetti: per quanto resta visibile la variazione ("+500 €") accanto ai contanti. */
  variazione: 1800,
  /** Effetti: caduta dei coriandoli dopo una risposta giusta. */
  coriandoli: 1500,
  /** Effetti: per quanto un personaggio resta contento o triste dopo che il suo patrimonio è cambiato. */
  umore: 2500,
  /** Effetti: festoni, coriandoli e scintille quando si vince un'asta e a fine partita. */
  festa: 2800,
  /** Effetti: monete che cadono sui contanti che salgono (o volano via da quelli che scendono). */
  monete: 1300,
};

/**
 * Tempi della regia in Individuale (millisecondi): quando lo schermo del docente va avanti
 * da solo. Vedi src/game/regia.ts.
 */
export const TEMPI_REGIA = {
  dado: TEMPI_UI.dado,
  passoPedina: TEMPI_UI.passoPedina,
  /** Chi passa dal Via legge il suo conto sul telefono: al massimo questo tempo, poi si prosegue. */
  via: 25_000,
  /** Riepilogo di fine round: si prosegue quando tutti hanno toccato "Avanti", o dopo questo tempo. */
  riepilogo: 12_000,
  /** Pausa minima tra un passo e l'altro, per vedere che cosa è successo. */
  respiro: 1_500,
  /** Una pedina che non dà segni di vita per questi round non viene più aspettata (finché non torna). */
  roundDiAssenza: 2,
};
