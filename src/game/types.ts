// Tipi condivisi del motore di gioco.
// REGOLA: questo file (e tutta la cartella src/game) non importa React, Supabase o Three.js.

// ───────────────────────── Regole configurabili ─────────────────────────

export type Mode = 'squadre' | 'individuale';
export type Level = 1 | 2 | 3 | 4;

/** Interruttori delle regole facoltative e dei livelli futuri. */
export interface FeatureFlags {
  /** Tasse a scaglioni (rules.taxBrackets). Spento: aliquota unica (rules.taxRatePct). */
  progressiveTax: boolean;
  // Livello 2
  ownerPricing: boolean;
  employees: boolean;
  upgrades: boolean;
  // Livello 3
  vat: boolean;
  undeclaredWork: boolean;
  taxPool: boolean;
  contracts: boolean;
  // Livello 4
  depreciation: boolean;
  sustainability: boolean;
}

/** Tutti i numeri di una partita. Le percentuali sono numeri interi (20 = 20%). */
export interface Rules {
  mode: Mode;
  level: Level;
  deckId: string;
  /** Durata massima in minuti: allo scadere si completa il round e la partita finisce. */
  maxMinutes: number;
  /** Numero massimo di giri (contati sulla pedina più avanti). */
  maxLaps: number;
  diceCount: 1 | 2;
  startingCash: number;
  salary: number;
  /** Aliquota unica, usata solo se le tasse progressive sono spente. */
  taxRatePct: number;
  /** Scaglioni delle tasse progressive, in ordine crescente. L'ultimo ha upTo = null. */
  taxBrackets: TaxBracket[];
  loanRatePct: number;
  /** Taglio dei prestiti (1.000 €). */
  loanStep: number;
  /** Debito massimo per i prestiti volontari (5.000 €). */
  loanMax: number;
  decisionSeconds: number;
  /** Tempo massimo prima del lancio, in secondi: allo scadere i dadi partono da soli. 0 = nessun limite. */
  turnSeconds: number;
  /** Domande di calcolo all'acquisto attive o no. */
  purchaseQuestions: boolean;
  purchaseDiscountPct: number;
  /** Imprevisto: premio per la risposta corretta. */
  chanceBonus: number;
  /** Imprevisto: penale per la risposta sbagliata o non data. */
  chanceMalus: number;
  pointsPerCorrect: number;
  features: FeatureFlags;
}

/** Uno scaglione: la parte di utile fino a "upTo" paga "ratePct". */
export interface TaxBracket {
  /** Limite superiore dello scaglione (null = senza limite). */
  upTo: number | null;
  ratePct: number;
}

// ───────────────────────── Contenuti (dati, non logica) ─────────────────────────

export type TileKind = 'via' | 'attivita' | 'imprevisto' | 'fornitore' | 'sosta';

export interface Tile {
  kind: TileKind;
  name: string;
  /** Solo per le caselle di tipo "attivita". */
  businessId?: string;
}

export interface Business {
  id: string;
  name: string;
  /** Etichette usate dagli eventi di mercato (es. "bar", "ristorazione"). */
  tags: string[];
  /** Prezzo d'acquisto dell'attività. */
  price: number;
  /** Clienti serviti in un giro. */
  customers: number;
  /** Prezzo medio pagato da un cliente. Incasso per giro = clienti × prezzo. */
  servicePrice: number;
  /** Costo variabile per cliente (materiali, prodotti). */
  variableCost: number;
  /** Costi fissi per giro (affitto, bollette, stipendi). */
  fixedCosts: number;
  /** Scontrino pagato da chi capita sull'attività di un altro. */
  receipt: number;
}

export type Topic =
  | 'percentuali'
  | 'sconti'
  | 'ricavi-costi-utile'
  | 'tasse'
  | 'prestiti'
  | 'proporzioni'
  | 'investimento';

export interface Question {
  id: string;
  topic: Topic;
  text: string;
  options: string[];
  /** Indice della risposta corretta dentro "options". */
  correct: number;
  explanation: string;
}

/** Quesito del fornitore: più è difficile, più è alto lo sconto sulle forniture. */
export interface SupplierQuestion extends Question {
  /** Sconto sui costi variabili per chi risponde bene (10, 20 o 30). */
  discountPct: number;
}

export type EventEffect =
  | { kind: 'costiFissi'; pct: number; tag?: string }
  | { kind: 'costiVariabili'; pct: number; tag?: string }
  /** Più o meno clienti: cambiano insieme incasso e costi variabili. */
  | { kind: 'clienti'; pct: number; tag?: string }
  | { kind: 'scontrini'; pct: number; tag?: string }
  | { kind: 'tasse'; points: number }
  | { kind: 'interessi'; points: number };

export interface MarketEvent {
  id: string;
  title: string;
  text: string;
  effects: EventEffect[];
}

/** Un mazzo tematico completo. Il motore lo riceve come parametro: non lo importa mai. */
export interface Content {
  deckId: string;
  board: Tile[];
  businesses: Business[];
  /** Imprevisti: una situazione e una domanda difficile, a più passaggi. */
  chanceQuestions: Question[];
  supplierQuestions: SupplierQuestion[];
  events: MarketEvent[];
  /** Domande di calcolo sulla scheda di un'attività (all'acquisto). */
  purchaseQuestions: (business: Business, discountPct: number) => Question[];
}

// ───────────────────────── Stato della partita ─────────────────────────

export type SeatId = string;

/** Movimenti di contanti, divisi per causa. La somma spiega sempre i contanti di una pedina. */
export type FlowKind =
  | 'stipendio'
  | 'utile'
  | 'tasse'
  | 'interessi'
  | 'scontrinoPagato'
  | 'scontrinoIncassato'
  | 'acquisto'
  | 'prestito'
  | 'rimborso'
  /** Premio o penale della domanda dell'imprevisto. */
  | 'imprevisto'
  | 'correzione';

/** Una "pedina": giocatore, coppia o squadra. */
export interface SeatState {
  id: SeatId;
  name: string;
  /** Indice del colore (0-8). Nell'interfaccia è sempre accompagnato da un simbolo. */
  color: number;
  position: number;
  /** Giri completati (passaggi dal Via). */
  laps: number;
  cash: number;
  debt: number;
  /** Id delle attività possedute. */
  businesses: string[];
  /**
   * Sconto ottenuto dal fornitore sui costi variabili di tutte le attività (0 = nessuno).
   * Vale per il prossimo conto del Via, poi si azzera. Non si somma: resta il migliore.
   */
  supplierDiscountPct: number;
  flows: Record<FlowKind, number>;
  /** Utile totale prodotto da ogni attività (per il commento finale). */
  profitByBusiness: Record<string, number>;
  /** Totale preso in prestito (volontario + obbligatorio). */
  loansTaken: number;
  forcedLoans: number;
  /** Risposte corrette. */
  correct: number;
  /** Domande ricevute (comprese quelle scadute senza risposta). */
  asked: number;
  /** Patrimonio netto: alla partenza e poi a ogni passaggio dal Via. */
  netWorthByLap: number[];
}

/** Domanda posta a una pedina, con le opzioni già mescolate. */
export interface AskedQuestion {
  id: string;
  topic: Topic;
  text: string;
  options: string[];
  correct: number;
  explanation: string;
}

export interface Answer {
  /** null = tempo scaduto senza risposta. */
  choice: number | null;
  correct: boolean;
  /** Millisecondi impiegati per rispondere. */
  ms: number;
}

export type QuestionSource = 'acquisto' | 'imprevisto' | 'fornitore';

/** Decisione in sospeso di una pedina nel turno corrente. */
export type Pending =
  | {
      kind: 'acquisto';
      businessId: string;
      stage: 'offerta' | 'domanda' | 'fatto';
      wantsBuy: boolean;
      /** Millisecondi dall'inizio della fase di decisione al "Compra". */
      decidedMs: number | null;
      question: AskedQuestion | null;
      questionShownMs: number | null;
      answer: Answer | null;
    }
  | {
      kind: 'domanda';
      source: 'imprevisto' | 'fornitore';
      stage: 'domanda' | 'fatto';
      question: AskedQuestion;
      /** Solo per il fornitore: lo sconto in palio (0 per l'imprevisto). */
      supplierPct: number;
      questionShownMs: number;
      answer: Answer | null;
    };

/** I numeri di un'attività in un giro, con gli eventi di mercato già applicati. */
export interface BusinessFigures {
  customers: number;
  servicePrice: number;
  /** Costo variabile per cliente (valore di listino). */
  variableCost: number;
  /** clienti × prezzo. */
  revenue: number;
  /** Costi variabili totali del giro. */
  variableCosts: number;
  fixedCosts: number;
  /** Incasso - costi variabili - costi fissi. Negativo = perdita. */
  profit: number;
}

export interface ViaLine extends BusinessFigures {
  businessId: string;
}

/** Tasse pagate su uno scaglione: "ratePct" della parte di utile tra "from" e "to". */
export interface TaxLine {
  from: number;
  to: number | null;
  ratePct: number;
  /** Parte di utile che cade in questo scaglione. */
  base: number;
  tax: number;
}

/** Il conto economico del passaggio dal Via, voce per voce: è il momento didattico principale. */
export interface ViaBreakdown {
  salary: number;
  lines: ViaLine[];
  totalRevenue: number;
  totalVariableCosts: number;
  totalFixedCosts: number;
  /** Sconto del fornitore applicato ai costi variabili di questo giro (0 = nessuno). */
  supplierDiscountPct: number;
  /** Somma degli utili e delle perdite di tutte le attività. */
  totalProfit: number;
  /** Utile su cui si pagano le tasse: zero se il totale è una perdita. */
  taxableProfit: number;
  /** Uno per ogni scaglione toccato (uno solo con l'aliquota unica). */
  taxLines: TaxLine[];
  taxes: number;
  debt: number;
  loanRatePct: number;
  interest: number;
  /** Variazione totale dei contanti. */
  net: number;
  eventId: string | null;
}

/** Quello che è successo a una pedina nel turno, in ordine. L'interfaccia lo mostra così com'è. */
export type Outcome =
  | { type: 'via'; breakdown: ViaBreakdown }
  | { type: 'prestitoForzato'; amount: number }
  | { type: 'scontrino'; businessId: string; ownerId: SeatId; amount: number }
  | { type: 'proprio'; businessId: string }
  | { type: 'senzaContanti'; businessId: string }
  | { type: 'acquisto'; businessId: string; price: number; discount: number }
  | { type: 'rinuncia'; businessId: string }
  | { type: 'contesaPersa'; businessId: string; winnerId: SeatId | null }
  | {
      type: 'risposta';
      source: QuestionSource;
      questionId: string;
      answered: boolean;
      correct: boolean;
      /** Contanti guadagnati (positivo) o persi (negativo) con la risposta. */
      prize: number;
      /** Sconto sulle forniture ottenuto con la risposta (0 = nessuno). */
      supplierPct: number;
    }
  /** Operazione in banca: amount > 0 prestito, amount < 0 rimborso. */
  | { type: 'banca'; amount: number }
  | { type: 'sosta' };

export interface TurnInfo {
  seatId: SeatId;
  dice: number[];
  from: number;
  to: number;
  passedVia: boolean;
  /** true se i dadi sono partiti da soli perché il tempo prima del lancio era scaduto. */
  auto: boolean;
  pending: Pending | null;
  outcomes: Outcome[];
}

/** Risposta registrata per le statistiche finali. */
export interface AnswerRecord {
  seatId: SeatId;
  round: number;
  source: QuestionSource;
  questionId: string;
  topic: Topic;
  answered: boolean;
  correct: boolean;
  ms: number;
}

/**
 * Fasi di un turno:
 * lancio (banca, poi i dadi; allo scadere partono da soli) -> movimento (animazione di dado
 * e pedine, conto del Via) -> decisione (timer) -> riepilogo.
 */
export type Phase = 'lancio' | 'movimento' | 'decisione' | 'riepilogo' | 'finita';
export type EndReason = 'giri' | 'tempo' | 'admin';

export interface GameState {
  version: 1;
  rules: Rules;
  /** Stato del generatore casuale: rende la partita riproducibile. */
  rng: number;
  phase: Phase;
  round: number;
  /** Modalità Squadre: indice della squadra di turno dentro il round. */
  turnIndex: number;
  /** Giro di mercato: segue la pedina più avanti. */
  marketLap: number;
  /** Evento di mercato in vigore (null nel primo giro). */
  eventId: string | null;
  seats: SeatState[];
  /** Pedine che giocano adesso: una in Squadre, tutte in Individuale. */
  active: SeatId[];
  turns: Record<SeatId, TurnInfo>;
  /** Domanda d'acquisto condivisa da chi contende la stessa attività nel round. */
  sharedQuestions: Record<string, AskedQuestion>;
  /** Operazioni in banca fatte prima del lancio: finiscono nel riepilogo del turno. */
  preRoll: Record<SeatId, Outcome[]>;
  decks: { chance: string[]; supplier: string[]; events: string[] };
  clock: {
    /** Tempo di gioco trascorso, pause escluse. */
    elapsedMs: number;
    lastAt: number;
    paused: boolean;
  };
  /** Momento in cui i dadi partono da soli (null = nessun limite). */
  turnDeadlineMs: number | null;
  decisionStartMs: number | null;
  decisionDeadlineMs: number | null;
  answers: AnswerRecord[];
  endReason: EndReason | null;
}

// ───────────────────────── Azioni ─────────────────────────

/** "at" è l'orologio di chi fa da host (millisecondi): il motore non legge mai l'ora da solo. */
export type Action =
  | { type: 'ROLL'; at: number }
  /** Fine dell'animazione di movimento: parte il timer della decisione. */
  | { type: 'ARRIVE'; at: number }
  | { type: 'BUY_DECISION'; at: number; seatId: SeatId; buy: boolean }
  | { type: 'ANSWER'; at: number; seatId: SeatId; choice: number }
  /** Banca, sempre aperta nel proprio turno: amount > 0 prestito, amount < 0 rimborso. */
  | { type: 'BANK'; at: number; seatId: SeatId; amount: number }
  /** Tempo scaduto: prima del lancio fa partire i dadi, durante una decisione la chiude. */
  | { type: 'TIMEOUT'; at: number }
  | { type: 'NEXT'; at: number }
  | { type: 'PAUSE'; at: number }
  | { type: 'RESUME'; at: number }
  | { type: 'SKIP_TURN'; at: number }
  | { type: 'ADJUST_CASH'; at: number; seatId: SeatId; delta: number }
  | { type: 'END_NOW'; at: number };

export interface SeatInit {
  id: SeatId;
  name: string;
}
