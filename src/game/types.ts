// Tipi condivisi del motore di gioco.
// REGOLA: questo file (e tutta la cartella src/game) non importa React, Supabase o Three.js.

// ───────────────────────── Regole configurabili ─────────────────────────

export type Mode = 'squadre' | 'individuale';
export type Level = 1 | 2 | 3 | 4;

/** Interruttori delle regole facoltative e dei livelli futuri. */
export interface FeatureFlags {
  /** Tasse a scaglioni (rules.taxBrackets). Spento: aliquota unica (rules.taxRatePct). */
  progressiveTax: boolean;
  /** Un'attività libera va all'asta fra tutte le pedine. Spento: la compra chi ci arriva. */
  auction: boolean;
  /** Dopo l'asta, chi vince fa il quiz a raffica che abbassa o alza il prezzo. Vale solo con l'asta. */
  rapidQuiz: boolean;
  /** Il proprietario sceglie il prezzo dei servizi: i clienti reagiscono al prezzo e alla qualità. */
  ownerPricing: boolean;
  /** Investimenti nelle proprie attività, con una domanda: giusta effetto pieno, sbagliata dimezzato. */
  investments: boolean;
  // Livello 2
  employees: boolean;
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
  /** Asta: base in percentuale del prezzo di listino (50 = si parte da metà prezzo). */
  auctionBasePct: number;
  /** Asta: rilancio minimo. Anche la base è arrotondata a questo taglio. */
  auctionStep: number;
  /**
   * Asta al rialzo (Squadre): secondi senza rilanci dopo i quali l'attività è aggiudicata.
   * Asta in busta chiusa (Individuale): secondi a disposizione per fare la propria offerta.
   */
  auctionSeconds: number;
  /** Durata del quiz a raffica, in secondi. */
  rapidSeconds: number;
  /** Quiz a raffica: punti percentuali tolti dal prezzo (risposta giusta) o aggiunti (sbagliata). */
  rapidStepPct: number;
  /** Quiz a raffica: sconto o sovrapprezzo massimo, in punti percentuali. */
  rapidMaxPct: number;
  /** Prezzi: scalini sopra e sotto il listino che il proprietario può scegliere (2 = da -2 a +2). */
  priceLevels: number;
  /** Prezzi: quanto cambia il prezzo a ogni scalino, in percentuale. */
  priceStepPct: number;
  /**
   * Prezzi: clienti persi a ogni scalino in su (o guadagnati a ogni scalino in giù), in percentuale.
   * I punti qualità dell'attività si tolgono da questo numero.
   */
  priceCustomersPct: number;
  /** Investimenti: il costo è arrotondato a questo taglio. */
  investStep: number;
  /** Investimenti: quota dell'effetto che resta a chi sbaglia la domanda (50 = metà). */
  investWrongPct: number;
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

/** Difficoltà di una domanda: si mostra con un bordo colorato e una scritta. */
export type Difficulty = 'facile' | 'normale' | 'difficile';

export interface Question {
  id: string;
  topic: Topic;
  text: string;
  options: string[];
  /** Indice della risposta corretta dentro "options". */
  correct: number;
  explanation: string;
  /** Assente nelle domande generate dai numeri (acquisto, investimenti). */
  difficulty?: Difficulty;
}

/** Quesito del fornitore: più è difficile, più è alto lo sconto sulle forniture. */
export interface SupplierQuestion extends Question {
  /** Sconto sui costi variabili per chi risponde bene (10, 20 o 30). */
  discountPct: number;
}

export type InvestmentFamily = 'qualita' | 'quantita';

/**
 * Un investimento che il proprietario può fare in una sua attività, una volta sola per attività.
 * Gli effetti sono quelli pieni (risposta giusta alla domanda); le percentuali si sommano
 * a quelle degli eventi di mercato.
 */
export interface Investment {
  id: string;
  name: string;
  /** Qualità: i clienti accettano prezzi più alti. Quantità: più clienti, ma più attenti al prezzo. */
  family: InvestmentFamily;
  text: string;
  /** Costo in percentuale del prezzo di listino dell'attività. */
  costPct: number;
  /** Clienti in più, in percentuale. */
  customersPct: number;
  /** Variazione dei costi variabili, in percentuale (negativa = risparmio). */
  variableCostPct: number;
  /** Variazione dei costi fissi, in percentuale. */
  fixedCostsPct: number;
  /** Punti qualità: positivi con gli investimenti in qualità, negativi con quelli in quantità. */
  quality: number;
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
  /** Quiz a raffica: domande di calcolo veloce, da risolvere a mente. */
  rapidQuestions: Question[];
  /** Domande di calcolo sulla scheda di un'attività (all'acquisto). */
  purchaseQuestions: (business: Business, discountPct: number) => Question[];
  investments: Investment[];
  /** Domande di calcolo su un investimento in una certa attività ("cost" è già arrotondato). */
  investmentQuestions: (investment: Investment, business: Business, cost: number) => Question[];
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
  | 'investimento'
  | 'prestito'
  | 'rimborso'
  /** Premio o penale della domanda dell'imprevisto. */
  | 'imprevisto'
  | 'correzione';

/** Una "pedina": giocatore, coppia o squadra. */
export interface SeatState {
  id: SeatId;
  name: string;
  /** Pedina: personaggio (forma) + 9 × colore, da 0 a 35. Nell'interfaccia colore e forma vanno sempre insieme. */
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
  /** Quiz a raffica: risposte date e risposte corrette. Cambiano il prezzo, non danno punti. */
  rapidAsked: number;
  rapidCorrect: number;
  /** Domande sugli investimenti: decidono l'effetto (pieno o dimezzato), non danno punti. */
  investAsked: number;
  investCorrect: number;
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
  difficulty?: Difficulty;
}

export interface Answer {
  /** null = tempo scaduto senza risposta. */
  choice: number | null;
  correct: boolean;
  /** Millisecondi impiegati per rispondere. */
  ms: number;
}

export type QuestionSource = 'acquisto' | 'imprevisto' | 'fornitore' | 'raffica' | 'investimento';

// ───────────────────────── Gestione: prezzi e investimenti ─────────────────────────

/** Le scelte del proprietario su una sua attività. Chi non ha mai toccato niente non ha la voce. */
export interface ShopState {
  /** Scalino di prezzo scelto: 0 = listino, positivo = più caro, negativo = più economico. */
  priceLevel: number;
  /** Punti qualità accumulati con gli investimenti (possono essere negativi). */
  quality: number;
  /** Somma degli effetti degli investimenti fatti, in percentuale. */
  customersPct: number;
  variableCostPct: number;
  fixedCostsPct: number;
  /** Investimenti fatti: "full" è false se la domanda è stata sbagliata (effetto dimezzato). */
  investments: Array<{ id: string; full: boolean; cost: number }>;
}

/** L'investimento del turno: già pagato, con la domanda aperta oppure già chiusa. */
export interface InvestPending {
  businessId: string;
  investmentId: string;
  cost: number;
  question: AskedQuestion;
  questionShownMs: number;
  /** Momento in cui la domanda scade da sola (vale come risposta non data). */
  deadlineMs: number;
  /** null finché la domanda è aperta. */
  answer: Answer | null;
}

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

// ───────────────────────── Asta e quiz a raffica ─────────────────────────

export interface AuctionBid {
  seatId: SeatId;
  amount: number;
  /** Millisecondi dall'apertura dell'asta. */
  ms: number;
}

/** Il quiz a raffica di chi ha vinto un'asta: una domanda dopo l'altra fino allo scadere. */
export interface RapidQuiz {
  seatId: SeatId;
  /** Variazione del prezzo accumulata, in punti percentuali (negativa = sconto). */
  pct: number;
  correct: number;
  wrong: number;
  /** Domanda aperta (null a quiz finito). */
  question: AskedQuestion | null;
  questionShownMs: number;
  /** Esito dell'ultima risposta (null prima della prima). */
  last: boolean | null;
  done: boolean;
}

/** Com'è finita l'asta di un'attività. */
export interface AuctionResult {
  /** null = nessuna offerta: l'attività resta libera. */
  winner: SeatId | null;
  /** Offerta vincente. */
  bid: number;
  /** Variazione ottenuta con il quiz a raffica (negativa = sconto). */
  pct: number;
  /** Prezzo pagato davvero: offerta con la variazione del quiz. */
  price: number;
  correct: number;
  wrong: number;
  /** Prestito concesso in automatico perché i contanti non bastavano (0 = nessuno). */
  loan: number;
}

/** Un'attività libera messa all'asta. */
export interface AuctionLot {
  businessId: string;
  /** Base d'asta. */
  base: number;
  /** Al rialzo: tutti i rilanci in ordine. In busta chiusa: un'offerta per pedina. */
  bids: AuctionBid[];
  /** Chi ha l'offerta più alta (in busta chiusa si sa solo alla chiusura). */
  leader: SeatId | null;
  amount: number;
  quiz: RapidQuiz | null;
  /** Compilato quando l'asta è chiusa e pagata. */
  result: AuctionResult | null;
}

/**
 * Le aste del turno (Squadre) o del round (Individuale).
 * "rialzo": tutti vedono l'offerta più alta e possono superarla; ogni rilancio fa ripartire il tempo.
 * "busta": ognuno fa una sola offerta segreta su una sola attività; vince la più alta.
 */
export interface AuctionState {
  kind: 'rialzo' | 'busta';
  lots: AuctionLot[];
  /** Busta chiusa: chi ha già offerto o rinunciato. */
  done: SeatId[];
  startMs: number;
  /** Scadenza della fase in corso: offerte (fase "asta") o quiz (fase "raffica"). */
  deadlineMs: number;
}

/** I numeri di un'attività in un giro, con gli eventi di mercato già applicati. */
export interface BusinessFigures {
  customers: number;
  /** Prezzo pagato da un cliente, con lo scalino scelto dal proprietario (può avere i centesimi). */
  servicePrice: number;
  /** Scalino di prezzo in vigore (0 = listino). */
  priceLevel: number;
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
  /** Attività libera: va all'asta fra tutte le pedine (l'esito è in state.auction). */
  | { type: 'asta'; businessId: string }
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
  /** Il proprietario ha cambiato lo scalino di prezzo di una sua attività. */
  | { type: 'prezzo'; businessId: string; level: number }
  /** Investimento fatto prima del lancio: "correct" decide se l'effetto è pieno o dimezzato. */
  | { type: 'investimento'; businessId: string; investmentId: string; cost: number; answered: boolean; correct: boolean }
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
 * lancio (gestione: banca, prezzi, un investimento; poi i dadi, che allo scadere partono da soli) -> movimento (animazione di dado
 * e pedine, conto del Via) -> decisione (timer) -> asta (se qualcuno è arrivato su un'attività
 * libera) -> raffica (quiz di chi ha vinto) -> riepilogo.
 */
export type Phase = 'lancio' | 'movimento' | 'decisione' | 'asta' | 'raffica' | 'riepilogo' | 'finita';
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
  /**
   * Pedine tolte dal docente a partita in corso: non giocano più e non vanno in classifica.
   * Restano qui solo per far tornare i conti degli scontrini pagati e incassati (e per dire al
   * telefono di chi è uscito che non è più in partita). Le loro attività sono tornate libere.
   * Facoltativo: i salvataggi di prima non ce l'hanno.
   */
  retired?: SeatState[];
  /** Pedine che giocano adesso: una in Squadre, tutte in Individuale. */
  active: SeatId[];
  turns: Record<SeatId, TurnInfo>;
  /** Domanda d'acquisto condivisa da chi contende la stessa attività nel round. */
  sharedQuestions: Record<string, AskedQuestion>;
  /** Operazioni in banca fatte prima del lancio: finiscono nel riepilogo del turno. */
  preRoll: Record<SeatId, Outcome[]>;
  /** Aste del turno o del round in corso, con il loro esito (null se non ce ne sono). */
  auction: AuctionState | null;
  /** Prezzi e investimenti scelti dai proprietari, per attività. */
  shops: Record<string, ShopState>;
  /**
   * L'investimento fatto in questo turno (Squadre) o round (Individuale) da ogni pedina: uno al massimo.
   * In Individuale una domanda ancora aperta resta anche nel round successivo, fino alla sua scadenza.
   */
  investing: Record<SeatId, InvestPending>;
  decks: { chance: string[]; supplier: string[]; events: string[]; rapid: string[] };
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
  /**
   * Gestione: il proprietario sceglie lo scalino di prezzo di una sua attività.
   * In Squadre si fa prima del lancio, nel proprio turno; in Individuale in qualsiasi momento,
   * dal proprio telefono, senza fermare gli altri.
   */
  | { type: 'SET_PRICE'; at: number; seatId: SeatId; businessId: string; level: number }
  /** Gestione: si paga un investimento e arriva la sua domanda. Uno per turno (o per round). */
  | { type: 'INVEST'; at: number; seatId: SeatId; businessId: string; investmentId: string }
  | { type: 'INVEST_ANSWER'; at: number; seatId: SeatId; choice: number }
  /** Offerta all'asta. Al rialzo deve superare l'offerta più alta; in busta chiusa è una sola. */
  | { type: 'BID'; at: number; seatId: SeatId; businessId: string; amount: number }
  /** Busta chiusa: la pedina rinuncia a fare offerte in questo round. */
  | { type: 'AUCTION_PASS'; at: number; seatId: SeatId }
  /** L'host chiude subito le offerte (per esempio quando nessuno vuole l'attività). */
  | { type: 'AUCTION_END'; at: number }
  | { type: 'RAPID_ANSWER'; at: number; seatId: SeatId; choice: number }
  /**
   * Tempo scaduto: prima del lancio fa partire i dadi, durante una decisione la chiude,
   * all'asta aggiudica, nel quiz a raffica fissa il prezzo.
   */
  | { type: 'TIMEOUT'; at: number }
  | { type: 'NEXT'; at: number }
  | { type: 'PAUSE'; at: number }
  | { type: 'RESUME'; at: number }
  | { type: 'SKIP_TURN'; at: number }
  | { type: 'ADJUST_CASH'; at: number; seatId: SeatId; delta: number }
  | { type: 'END_NOW'; at: number }
  /**
   * Il docente toglie una pedina (un giocatore che esce). Vale solo prima del lancio, quando
   * nessuna decisione, asta o quiz è aperta: le sue attività tornano libere, i suoi soldi spariscono
   * con lei, e la partita prosegue con gli altri. Non si può togliere l'ultima pedina.
   */
  | { type: 'REMOVE_SEAT'; at: number; seatId: SeatId };

export interface SeatInit {
  id: SeatId;
  name: string;
  /** Pedina scelta (personaggio + 9 × colore, 0-35). Senza scelta: l'ordine della pedina. */
  color?: number;
}
