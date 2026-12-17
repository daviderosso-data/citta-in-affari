// MOTORE DI GIOCO: funzioni pure. stato + azione = nuovo stato.
// Nessuna dipendenza da React, Supabase o Three.js. Nessun numero di gioco scritto qui:
// regole e contenuti arrivano sempre come parametri (state.rules e content).

import type {
  Action,
  Answer,
  AskedQuestion,
  AuctionLot,
  AuctionResult,
  Business,
  BusinessFigures,
  Content,
  EventEffect,
  FlowKind,
  GameState,
  Investment,
  MarketEvent,
  Pending,
  Question,
  QuestionSource,
  Rules,
  SeatId,
  SeatInit,
  SeatState,
  ShopState,
  TaxLine,
  TurnInfo,
  ViaBreakdown,
  ViaLine,
} from './types';
import { randInt, rollDie, shuffled } from './rng';
import { netWorth } from './scoring';

const FLOW_KINDS: FlowKind[] = [
  'stipendio',
  'utile',
  'tasse',
  'interessi',
  'scontrinoPagato',
  'scontrinoIncassato',
  'acquisto',
  'investimento',
  'prestito',
  'rimborso',
  'imprevisto',
  'correzione',
];

// ───────────────────────── Creazione della partita ─────────────────────────

export function createGame(rules: Rules, seats: SeatInit[], content: Content, seed: number, at: number): GameState {
  if (seats.length < 1) throw new Error('Serve almeno una pedina');
  const s: GameState = {
    version: 1,
    rules,
    rng: seed >>> 0 || 1,
    phase: 'lancio',
    round: 1,
    turnIndex: 0,
    marketLap: 1,
    eventId: null,
    seats: seats.map((init, i) => newSeat(init, i, rules)),
    active: [],
    turns: {},
    sharedQuestions: {},
    preRoll: {},
    auction: null,
    shops: {},
    investing: {},
    decks: { chance: [], supplier: [], events: [], rapid: [] },
    clock: { elapsedMs: 0, lastAt: at, paused: false },
    turnDeadlineMs: null,
    decisionStartMs: null,
    decisionDeadlineMs: null,
    answers: [],
    endReason: null,
  };
  for (const seat of s.seats) seat.netWorthByLap.push(netWorth(seat, content));
  startTurn(s);
  return s;
}

function newSeat(init: SeatInit, index: number, rules: Rules): SeatState {
  const flows = {} as Record<FlowKind, number>;
  for (const k of FLOW_KINDS) flows[k] = 0;
  return {
    id: init.id,
    name: init.name,
    color: init.color ?? index,
    position: 0,
    laps: 0,
    cash: rules.startingCash,
    debt: 0,
    businesses: [],
    supplierDiscountPct: 0,
    flows,
    profitByBusiness: {},
    loansTaken: 0,
    forcedLoans: 0,
    correct: 0,
    asked: 0,
    rapidAsked: 0,
    rapidCorrect: 0,
    investAsked: 0,
    investCorrect: 0,
    netWorthByLap: [],
  };
}

// ───────────────────────── Letture utili (anche per l'interfaccia) ─────────────────────────

export function seatById(s: GameState, id: SeatId): SeatState | undefined {
  return s.seats.find((x) => x.id === id);
}

export function businessById(content: Content, id: string): Business {
  const b = content.businesses.find((x) => x.id === id);
  if (!b) throw new Error(`Attività sconosciuta: ${id}`);
  return b;
}

export function ownerOf(s: GameState, businessId: string): SeatState | null {
  return s.seats.find((x) => x.businesses.includes(businessId)) ?? null;
}

export function activeEvent(s: GameState, content: Content): MarketEvent | null {
  if (!s.eventId) return null;
  return content.events.find((e) => e.id === s.eventId) ?? null;
}

type PctKind = Extract<EventEffect, { pct: number }>['kind'];
type PointsKind = Extract<EventEffect, { points: number }>['kind'];

/** Somma delle variazioni percentuali dell'evento che riguardano questa attività. */
function eventPct(ev: MarketEvent | null, kind: PctKind, b: Business): number {
  if (!ev) return 0;
  let pct = 0;
  for (const e of ev.effects) {
    if (e.kind === kind && 'pct' in e && (!e.tag || b.tags.includes(e.tag))) pct += e.pct;
  }
  return pct;
}

function eventPoints(ev: MarketEvent | null, kind: PointsKind): number {
  if (!ev) return 0;
  let points = 0;
  for (const e of ev.effects) if (e.kind === kind && 'points' in e) points += e.points;
  return points;
}

function withPct(amount: number, pct: number): number {
  return Math.round((amount * (100 + pct)) / 100);
}

const NESSUNA_SCELTA: ShopState = {
  priceLevel: 0,
  quality: 0,
  customersPct: 0,
  variableCostPct: 0,
  fixedCostsPct: 0,
  investments: [],
};

/** Prezzo e investimenti scelti dal proprietario per un'attività (valori neutri se non ha toccato niente). */
export function shopOf(s: GameState, businessId: string): ShopState {
  return s.shops[businessId] ?? NESSUNA_SCELTA;
}

/**
 * Sensibilità al prezzo: la percentuale di clienti che si sposta a ogni scalino di prezzo.
 * Parte dal valore delle regole e scende con i punti qualità (sale con gli investimenti in quantità).
 */
export function priceSensitivityPct(rules: Rules, shop: ShopState): number {
  return Math.max(0, Math.min(100, rules.priceCustomersPct - shop.quality));
}

/** Prezzo pagato da un cliente a un certo scalino (arrotondato al centesimo). */
export function servicePriceAt(rules: Rules, b: Business, level: number): number {
  return Math.round(b.servicePrice * (100 + level * rules.priceStepPct)) / 100;
}

/** Costo di un investimento in una certa attività: una quota del prezzo di listino, arrotondata. */
export function investmentCost(rules: Rules, b: Business, inv: Investment): number {
  const step = rules.investStep;
  return Math.max(step, Math.round((b.price * inv.costPct) / 100 / step) * step);
}

/**
 * I numeri di un'attività per il giro in corso, con l'evento di mercato applicato e con
 * le scelte del proprietario (scalino di prezzo, investimenti). Le percentuali si sommano.
 * Incasso = clienti × prezzo. Utile = incasso - costi variabili - costi fissi.
 * "supplierPct" è lo sconto del fornitore del proprietario sui costi variabili (0 = nessuno).
 * "priceLevel" serve all'interfaccia per mostrare che cosa succederebbe con un altro prezzo.
 */
export function businessFigures(
  s: GameState,
  content: Content,
  b: Business,
  supplierPct = 0,
  priceLevel?: number,
): BusinessFigures {
  const ev = activeEvent(s, content);
  const shop = shopOf(s, b.id);
  const level = priceLevel ?? shop.priceLevel;
  // Prezzo più alto, meno clienti; prezzo più basso, più clienti.
  const pricePct = -level * priceSensitivityPct(s.rules, shop);
  const customers = Math.max(0, withPct(b.customers, eventPct(ev, 'clienti', b) + shop.customersPct + pricePct));
  const servicePrice = servicePriceAt(s.rules, b, level);
  const revenue = Math.round(customers * servicePrice);
  const variableCosts = Math.max(
    0,
    withPct(customers * b.variableCost, eventPct(ev, 'costiVariabili', b) - supplierPct + shop.variableCostPct),
  );
  const fixedCosts = Math.max(0, withPct(b.fixedCosts, eventPct(ev, 'costiFissi', b) + shop.fixedCostsPct));
  return {
    customers,
    servicePrice,
    priceLevel: level,
    variableCost: b.variableCost,
    revenue,
    variableCosts,
    fixedCosts,
    profit: revenue - variableCosts - fixedCosts,
  };
}

/**
 * Punto di pareggio: quanti clienti servono perché l'incasso copra tutti i costi.
 * Costi fissi ÷ (prezzo - costo variabile per cliente). null se ogni cliente è in perdita.
 */
export function breakEvenCustomers(f: { servicePrice: number; variableCost: number; fixedCosts: number }): number | null {
  const margin = f.servicePrice - f.variableCost;
  return margin > 0 ? f.fixedCosts / margin : null;
}

/**
 * Tasse sull'utile di un giro. Con le tasse progressive ogni scaglione paga la sua aliquota
 * solo sulla parte di utile che gli cade dentro; altrimenti c'è un'aliquota unica.
 * Un evento di mercato può alzare o abbassare tutte le aliquote di qualche punto.
 */
export function taxesOn(s: GameState, content: Content, profit: number): { lines: TaxLine[]; taxes: number } {
  const taxable = Math.max(0, profit);
  const points = eventPoints(activeEvent(s, content), 'tasse');
  const brackets = s.rules.features.progressiveTax ? s.rules.taxBrackets : [{ upTo: null, ratePct: s.rules.taxRatePct }];
  const lines: TaxLine[] = [];
  let from = 0;
  for (const bracket of brackets) {
    const to = bracket.upTo;
    const base = Math.max(0, (to === null ? taxable : Math.min(taxable, to)) - from);
    if (base > 0) {
      const ratePct = Math.max(0, bracket.ratePct + points);
      lines.push({ from, to, ratePct, base, tax: Math.round((base * ratePct) / 100) });
    }
    if (to === null || taxable <= to) break;
    from = to;
  }
  return { lines, taxes: lines.reduce((sum, l) => sum + l.tax, 0) };
}

/** Lo scontrino pagato da chi capita sull'attività: segue l'evento e il prezzo scelto dal proprietario. */
export function effectiveReceipt(s: GameState, content: Content, b: Business): number {
  const pricePct = shopOf(s, b.id).priceLevel * s.rules.priceStepPct;
  return Math.max(0, withPct(b.receipt, eventPct(activeEvent(s, content), 'scontrini', b) + pricePct));
}

export function effectiveLoanPct(s: GameState, content: Content): number {
  return Math.max(0, s.rules.loanRatePct + eventPoints(activeEvent(s, content), 'interessi'));
}

/** Quanto può ancora chiedere in prestito una pedina, a tagli interi, senza superare il tetto. */
export function borrowable(rules: Rules, seat: SeatState): number {
  return Math.max(0, Math.floor((rules.loanMax - seat.debt) / rules.loanStep) * rules.loanStep);
}

/** Prezzo d'acquisto con lo sconto per la risposta corretta. */
export function discountedPrice(rules: Rules, b: Business): number {
  return Math.round((b.price * (100 - rules.purchaseDiscountPct)) / 100);
}

/** Base d'asta di un'attività: una percentuale del prezzo di listino, arrotondata al taglio dei rilanci. */
export function auctionBase(rules: Rules, b: Business): number {
  const step = rules.auctionStep;
  return Math.max(step, Math.round((b.price * rules.auctionBasePct) / 100 / step) * step);
}

/** Offerta massima di una pedina: i contanti più il prestito che può ancora chiedere. */
export function bidLimit(rules: Rules, seat: SeatState): number {
  return seat.cash + borrowable(rules, seat);
}

/** Offerta minima valida adesso: la base, oppure l'offerta più alta più un rilancio. */
export function minBid(rules: Rules, lot: AuctionLot): number {
  return lot.leader ? lot.amount + rules.auctionStep : lot.base;
}

/** Prezzo dopo il quiz a raffica: l'offerta con lo sconto o il sovrapprezzo accumulato. */
export function rapidPrice(amount: number, pct: number): number {
  return withPct(amount, pct);
}

/**
 * Tempo di gioco trascorso fino a "now" (pause escluse). Lo stato registra il tempo solo
 * a ogni azione: questa funzione serve all'interfaccia per mostrare i conti alla rovescia.
 */
export function elapsedAt(s: GameState, now: number): number {
  if (s.clock.paused || s.phase === 'finita') return s.clock.elapsedMs;
  return s.clock.elapsedMs + Math.max(0, now - s.clock.lastAt);
}

function isDone(p: Pending | null): boolean {
  return p === null || p.stage === 'fatto';
}

/** Pedine che devono ancora decidere (per mostrare "hanno risposto 3 su 9"). */
export function undecidedSeats(s: GameState): SeatId[] {
  return s.active.filter((id) => !isDone(s.turns[id]?.pending ?? null));
}

// ───────────────────────── Mattoni interni ─────────────────────────

/** Ogni movimento di contanti passa da qui: così i conti tornano sempre. */
function moveCash(seat: SeatState, delta: number, kind: FlowKind): void {
  if (delta === 0) return;
  seat.cash += delta;
  seat.flows[kind] += delta;
}

/** Nessuna eliminazione: chi va in rosso riceve un prestito obbligatorio, a tagli interi. */
function ensureSolvent(s: GameState, seat: SeatState): void {
  if (seat.cash >= 0) return;
  const step = s.rules.loanStep;
  const amount = Math.ceil(-seat.cash / step) * step;
  seat.debt += amount;
  seat.loansTaken += amount;
  seat.forcedLoans += 1;
  moveCash(seat, amount, 'prestito');
  s.turns[seat.id]?.outcomes.push({ type: 'prestitoForzato', amount });
}

/** Pesca dal mazzo; quando finisce lo rimescola. */
function draw(s: GameState, deck: keyof GameState['decks'], ids: string[]): string {
  if (s.decks[deck].length === 0) s.decks[deck] = shuffled(s, ids);
  return s.decks[deck].pop() as string;
}

/** Prepara una domanda mescolando l'ordine delle opzioni. */
function askQuestion(s: GameState, q: Question): AskedQuestion {
  const order = shuffled(
    s,
    q.options.map((_, i) => i),
  );
  return {
    id: q.id,
    topic: q.topic,
    text: q.text,
    options: order.map((i) => q.options[i]),
    correct: order.indexOf(q.correct),
    explanation: q.explanation,
    ...(q.difficulty ? { difficulty: q.difficulty } : {}),
  };
}

function tick(s: GameState, at: number): void {
  if (!s.clock.paused) s.clock.elapsedMs += Math.max(0, at - s.clock.lastAt);
  s.clock.lastAt = at;
}

function startTurn(s: GameState): void {
  s.active = s.rules.mode === 'squadre' ? [s.seats[s.turnIndex].id] : s.seats.map((x) => x.id);
  s.turns = {};
  s.preRoll = {};
  s.auction = null;
  // Nuovo turno, nuovo investimento possibile. Resta solo una domanda ancora aperta (Individuale).
  for (const [id, p] of Object.entries(s.investing)) if (p.answer !== null) delete s.investing[id];
  s.sharedQuestions = {};
  s.decisionStartMs = null;
  s.decisionDeadlineMs = null;
  // Prima del lancio c'è tempo per la gestione (banca, prezzi, un investimento); poi i dadi partono da soli.
  s.turnDeadlineMs = s.rules.turnSeconds > 0 ? s.clock.elapsedMs + s.rules.turnSeconds * 1000 : null;
  s.phase = 'lancio';
}

function finish(s: GameState, reason: GameState['endReason']): void {
  s.phase = 'finita';
  s.endReason = reason;
  s.active = [];
  s.turns = {};
  s.preRoll = {};
  s.auction = null;
  s.investing = {};
  s.sharedQuestions = {};
  s.turnDeadlineMs = null;
  s.decisionStartMs = null;
  s.decisionDeadlineMs = null;
}

// ───────────────────────── Passaggio dal Via ─────────────────────────

/**
 * Conto economico del giro. In ordine: stipendio, utile (o perdita) di ogni attività,
 * tasse sull'utile totale, interessi sui prestiti. Lo sconto del fornitore, se c'è,
 * abbassa i costi variabili di tutte le attività in questo conto e poi si azzera.
 */
function settleVia(s: GameState, content: Content, seat: SeatState, turn: TurnInfo): void {
  const supplierDiscountPct = seat.supplierDiscountPct;
  const lines: ViaLine[] = seat.businesses.map((id) => ({
    businessId: id,
    ...businessFigures(s, content, businessById(content, id), supplierDiscountPct),
  }));
  const sum = (pick: (l: ViaLine) => number) => lines.reduce((tot, l) => tot + pick(l), 0);
  const totalProfit = sum((l) => l.profit);
  // Le perdite di un'attività riducono l'utile delle altre. Se il totale è una perdita, niente tasse.
  const { lines: taxLines, taxes } = taxesOn(s, content, totalProfit);
  const loanRatePct = effectiveLoanPct(s, content);
  const interest = Math.round((seat.debt * loanRatePct) / 100);
  const salary = s.rules.salary;

  moveCash(seat, salary, 'stipendio');
  moveCash(seat, totalProfit, 'utile');
  moveCash(seat, -taxes, 'tasse');
  moveCash(seat, -interest, 'interessi');
  for (const l of lines) seat.profitByBusiness[l.businessId] = (seat.profitByBusiness[l.businessId] ?? 0) + l.profit;
  seat.laps += 1;
  seat.supplierDiscountPct = 0;

  const breakdown: ViaBreakdown = {
    salary,
    lines,
    totalRevenue: sum((l) => l.revenue),
    totalVariableCosts: sum((l) => l.variableCosts),
    totalFixedCosts: sum((l) => l.fixedCosts),
    supplierDiscountPct,
    totalProfit,
    taxableProfit: Math.max(0, totalProfit),
    taxLines,
    taxes,
    debt: seat.debt,
    loanRatePct,
    interest,
    net: salary + totalProfit - taxes - interest,
    eventId: s.eventId,
  };
  turn.outcomes.push({ type: 'via', breakdown });
  ensureSolvent(s, seat);
  seat.netWorthByLap.push(netWorth(seat, content));
}

// ───────────────────────── Arrivo su una casella ─────────────────────────

function land(s: GameState, content: Content, seat: SeatState, turn: TurnInfo): void {
  const tile = content.board[seat.position];
  switch (tile.kind) {
    case 'via':
      // Il conto del Via è già stato fatto al passaggio.
      break;
    case 'sosta':
      turn.outcomes.push({ type: 'sosta' });
      break;
    case 'attivita': {
      const b = businessById(content, tile.businessId as string);
      const owner = ownerOf(s, b.id);
      if (!owner && s.rules.features.auction) {
        // Con l'asta nessuno compra direttamente: l'attività viene contesa da tutte le pedine.
        turn.outcomes.push({ type: 'asta', businessId: b.id });
      } else if (!owner) {
        // La banca è sempre aperta: l'offerta arriva anche a chi può arrivare al prezzo con un prestito.
        if (seat.cash + borrowable(s.rules, seat) >= b.price) {
          turn.pending = {
            kind: 'acquisto',
            businessId: b.id,
            stage: 'offerta',
            wantsBuy: false,
            decidedMs: null,
            question: null,
            questionShownMs: null,
            answer: null,
          };
        } else {
          turn.outcomes.push({ type: 'senzaContanti', businessId: b.id });
        }
      } else if (owner.id === seat.id) {
        turn.outcomes.push({ type: 'proprio', businessId: b.id });
      } else {
        const amount = effectiveReceipt(s, content, b);
        moveCash(seat, -amount, 'scontrinoPagato');
        moveCash(owner, amount, 'scontrinoIncassato');
        turn.outcomes.push({ type: 'scontrino', businessId: b.id, ownerId: owner.id, amount });
        ensureSolvent(s, seat);
      }
      break;
    }
    case 'imprevisto': {
      // Domanda difficile: risposta giusta premio, risposta sbagliata (o mancata) penale.
      const id = draw(
        s,
        'chance',
        content.chanceQuestions.map((q) => q.id),
      );
      const q = content.chanceQuestions.find((x) => x.id === id);
      if (!q) break;
      turn.pending = {
        kind: 'domanda',
        source: 'imprevisto',
        stage: 'domanda',
        question: askQuestion(s, q),
        supplierPct: 0,
        questionShownMs: 0,
        answer: null,
      };
      break;
    }
    case 'fornitore': {
      // Risposta giusta: sconto sui costi variabili di tutte le attività, fino al prossimo Via.
      const id = draw(
        s,
        'supplier',
        content.supplierQuestions.map((q) => q.id),
      );
      const q = content.supplierQuestions.find((x) => x.id === id);
      if (!q) break;
      turn.pending = {
        kind: 'domanda',
        source: 'fornitore',
        stage: 'domanda',
        question: askQuestion(s, q),
        supplierPct: q.discountPct,
        questionShownMs: 0,
        answer: null,
      };
      break;
    }
  }
}

// ───────────────────────── Lancio e movimento ─────────────────────────

function doRoll(s: GameState, content: Content, dice: Record<SeatId, number[]>, auto = false): void {
  const size = content.board.length;
  s.turns = {};
  s.sharedQuestions = {};
  s.turnDeadlineMs = null;
  // 1) Tutte le pedine attive si muovono; chi passa dal Via fa subito il conto.
  for (const id of s.active) {
    const seat = seatById(s, id) as SeatState;
    const d = dice[id];
    const steps = d.reduce((a, b) => a + b, 0);
    const from = seat.position;
    const total = from + steps;
    const turn: TurnInfo = {
      seatId: id,
      dice: d,
      from,
      to: total % size,
      passedVia: total >= size,
      auto,
      pending: null,
      // Il riepilogo comincia con quello che è stato fatto in banca prima del lancio.
      outcomes: s.preRoll[id] ?? [],
    };
    s.turns[id] = turn;
    seat.position = turn.to;
    if (turn.passedVia) settleVia(s, content, seat, turn);
  }
  // 2) Poi ognuno risolve la propria casella. Le attività comprate in questo round
  //    cambiano proprietario solo alla fine: chi ci arriva insieme le contende.
  for (const id of s.active) {
    land(s, content, seatById(s, id) as SeatState, s.turns[id]);
  }
  // 3) Le attività libere toccate in questo lancio vanno all'asta, dopo le altre decisioni.
  const lots: AuctionLot[] = [];
  for (const id of s.active) {
    for (const o of s.turns[id].outcomes) {
      if (o.type !== 'asta' || lots.some((l) => l.businessId === o.businessId)) continue;
      const base = auctionBase(s.rules, businessById(content, o.businessId));
      lots.push({ businessId: o.businessId, base, bids: [], leader: null, amount: 0, quiz: null, result: null });
    }
  }
  s.auction =
    lots.length > 0 ? { kind: s.rules.mode === 'squadre' ? 'rialzo' : 'busta', lots, done: [], startMs: 0, deadlineMs: 0 } : null;
  s.preRoll = {};
  s.phase = 'movimento';
}

function rollDice(s: GameState, content: Content, auto: boolean): void {
  const dice: Record<SeatId, number[]> = {};
  for (const id of s.active) {
    dice[id] = Array.from({ length: s.rules.diceCount }, () => rollDie(s));
  }
  doRoll(s, content, dice, auto);
}

/** Fine dell'animazione: parte il timer, oppure si va al riepilogo se nessuno deve decidere. */
function arrive(s: GameState, content: Content): void {
  const now = s.clock.elapsedMs;
  s.decisionStartMs = now;
  for (const id of s.active) {
    const p = s.turns[id]?.pending;
    if (p && p.kind === 'domanda') p.questionShownMs = now;
  }
  if (undecidedSeats(s).length === 0) {
    finishDecision(s, content);
  } else {
    s.phase = 'decisione';
    s.decisionDeadlineMs = now + s.rules.decisionSeconds * 1000;
  }
}

// ───────────────────────── Decisioni ─────────────────────────

function recordAnswer(
  s: GameState,
  seat: SeatState,
  turn: TurnInfo,
  source: QuestionSource,
  q: AskedQuestion,
  answer: Answer,
  prize: number,
  supplierPct = 0,
): void {
  const answered = answer.choice !== null;
  seat.asked += 1;
  if (answer.correct) seat.correct += 1;
  s.answers.push({
    seatId: seat.id,
    round: s.round,
    source,
    questionId: q.id,
    topic: q.topic,
    answered,
    correct: answer.correct,
    ms: answer.ms,
  });
  turn.outcomes.push({ type: 'risposta', source, questionId: q.id, answered, correct: answer.correct, prize, supplierPct });
}

/**
 * Chiude la domanda di un imprevisto o di un fornitore.
 * Imprevisto: premio se giusta, penale se sbagliata o non data.
 * Fornitore: se giusta, sconto sui costi variabili (resta il migliore ottenuto).
 */
function settleQuestion(
  s: GameState,
  seat: SeatState,
  turn: TurnInfo,
  p: Extract<Pending, { kind: 'domanda' }>,
  answer: Answer,
): void {
  p.answer = answer;
  let prize = 0;
  let supplierPct = 0;
  if (p.source === 'imprevisto') {
    prize = answer.correct ? s.rules.chanceBonus : -s.rules.chanceMalus;
    moveCash(seat, prize, 'imprevisto');
  } else if (answer.correct) {
    supplierPct = p.supplierPct;
    seat.supplierDiscountPct = Math.max(seat.supplierDiscountPct, supplierPct);
  }
  recordAnswer(s, seat, turn, p.source, p.question, answer, prize, supplierPct);
  p.stage = 'fatto';
  ensureSolvent(s, seat);
}

/** Chi non decide in tempo passa. */
function timeoutAll(s: GameState): void {
  const now = s.clock.elapsedMs;
  for (const id of s.active) {
    const turn = s.turns[id];
    const seat = seatById(s, id);
    const p = turn?.pending;
    if (!turn || !seat || !p || p.stage === 'fatto') continue;
    if (p.kind === 'acquisto') {
      if (p.stage === 'domanda' && p.question) {
        p.answer = { choice: null, correct: false, ms: now - (p.questionShownMs ?? now) };
        recordAnswer(s, seat, turn, 'acquisto', p.question, p.answer, 0);
      }
      p.wantsBuy = false;
      p.stage = 'fatto';
      turn.outcomes.push({ type: 'rinuncia', businessId: p.businessId });
    } else {
      settleQuestion(s, seat, turn, p, { choice: null, correct: false, ms: now - p.questionShownMs });
    }
  }
}

/**
 * Chiude la fase di decisione e assegna le attività.
 * Con le domande attive: vince chi risponde correttamente (con lo sconto); a parità il più veloce.
 * Se un solo giocatore la vuole e sbaglia, la compra a prezzo pieno.
 * Se più giocatori la vogliono e sbagliano tutti, resta libera.
 * Con le domande disattivate: vince chi ha scelto "Compra" per primo.
 */
function finishDecision(s: GameState, content: Content): void {
  type Bid = { seat: SeatState; turn: TurnInfo; p: Extract<Pending, { kind: 'acquisto' }> };
  const bids = new Map<string, Bid[]>();
  for (const id of s.active) {
    const turn = s.turns[id];
    const seat = seatById(s, id);
    const p = turn?.pending;
    if (turn && seat && p && p.kind === 'acquisto' && p.wantsBuy) {
      const list = bids.get(p.businessId) ?? [];
      list.push({ seat, turn, p });
      bids.set(p.businessId, list);
    }
  }
  for (const [businessId, list] of bids) {
    const b = businessById(content, businessId);
    let winner: Bid | null = null;
    let price = b.price;
    if (s.rules.purchaseQuestions) {
      const right = list.filter((x) => x.p.answer?.correct).sort((x, y) => (x.p.answer?.ms ?? 0) - (y.p.answer?.ms ?? 0));
      if (right.length > 0) {
        winner = right[0];
        price = discountedPrice(s.rules, b);
      } else if (list.length === 1) {
        winner = list[0];
      }
    } else {
      winner = [...list].sort((x, y) => (x.p.decidedMs ?? 0) - (y.p.decidedMs ?? 0))[0];
    }
    if (winner && winner.seat.cash < price) winner = null;
    for (const bid of list) {
      if (bid === winner) {
        moveCash(bid.seat, -price, 'acquisto');
        bid.seat.businesses.push(b.id);
        bid.turn.outcomes.push({ type: 'acquisto', businessId: b.id, price, discount: b.price - price });
      } else {
        bid.turn.outcomes.push({ type: 'contesaPersa', businessId: b.id, winnerId: winner ? winner.seat.id : null });
      }
    }
  }
  s.decisionDeadlineMs = null;
  openAuction(s, content);
}

// ───────────────────────── Asta e quiz a raffica ─────────────────────────

const NESSUN_VINCITORE: AuctionResult = { winner: null, bid: 0, pct: 0, price: 0, correct: 0, wrong: 0, loan: 0 };

/** Dopo le decisioni: se qualcuno è arrivato su un'attività libera si aprono le offerte. */
function openAuction(s: GameState, content: Content): void {
  const a = s.auction;
  if (!a) {
    s.phase = 'riepilogo';
    return;
  }
  const now = s.clock.elapsedMs;
  a.startMs = now;
  // Se nessuno può permettersi nemmeno la base, non si perde tempo ad aspettare.
  const qualcunoPuo = a.lots.some((lot) => s.seats.some((seat) => bidLimit(s.rules, seat) >= lot.base));
  if (!qualcunoPuo) {
    closeBidding(s, content);
    return;
  }
  // Al rialzo la prima offerta ha il tempo di una decisione (bisogna leggere la scheda);
  // da lì in poi ogni rilancio fa ripartire il conto alla rovescia breve.
  const secondi = a.kind === 'rialzo' ? s.rules.decisionSeconds : s.rules.auctionSeconds;
  a.deadlineMs = now + secondi * 1000;
  s.phase = 'asta';
}

function bid(s: GameState, content: Content, seatId: SeatId, businessId: string, amount: number): boolean {
  const a = s.auction;
  if (s.phase !== 'asta' || !a) return false;
  const seat = seatById(s, seatId);
  const lot = a.lots.find((l) => l.businessId === businessId);
  if (!seat || !lot) return false;
  const step = s.rules.auctionStep;
  if (!Number.isInteger(amount) || amount < lot.base || (amount - lot.base) % step !== 0) return false;
  if (amount > bidLimit(s.rules, seat)) return false;
  const now = s.clock.elapsedMs;
  if (a.kind === 'rialzo') {
    // Non ci si rilancia da soli, e ogni rilancio deve superare l'offerta più alta.
    if (lot.leader === seatId || amount < minBid(s.rules, lot)) return false;
    lot.leader = seatId;
    lot.amount = amount;
    lot.bids.push({ seatId, amount, ms: now - a.startMs });
    a.deadlineMs = now + s.rules.auctionSeconds * 1000;
    return true;
  }
  // Busta chiusa: una sola offerta per pedina, su una sola attività.
  if (a.done.includes(seatId)) return false;
  lot.bids.push({ seatId, amount, ms: now - a.startMs });
  a.done.push(seatId);
  if (a.done.length >= s.seats.length) closeBidding(s, content);
  return true;
}

function auctionPass(s: GameState, content: Content, seatId: SeatId): boolean {
  const a = s.auction;
  if (s.phase !== 'asta' || !a || a.kind !== 'busta') return false;
  if (!seatById(s, seatId) || a.done.includes(seatId)) return false;
  a.done.push(seatId);
  if (a.done.length >= s.seats.length) closeBidding(s, content);
  return true;
}

/** Pesca la prossima domanda veloce. */
function nextRapidQuestion(s: GameState, content: Content): AskedQuestion | null {
  const id = draw(
    s,
    'rapid',
    content.rapidQuestions.map((q) => q.id),
  );
  const q = content.rapidQuestions.find((x) => x.id === id);
  return q ? askQuestion(s, q) : null;
}

/** Chiude le offerte: chi ha vinto passa al quiz a raffica, oppure paga subito. */
function closeBidding(s: GameState, content: Content): void {
  const a = s.auction;
  if (!a) return;
  if (a.kind === 'busta') {
    // Vince l'offerta più alta; a parità chi l'ha fatta prima.
    for (const lot of a.lots) {
      const best = [...lot.bids].sort((x, y) => y.amount - x.amount || x.ms - y.ms)[0];
      lot.leader = best ? best.seatId : null;
      lot.amount = best ? best.amount : 0;
    }
  }
  const now = s.clock.elapsedMs;
  const sold = a.lots.filter((lot) => lot.leader !== null);
  if (sold.length === 0 || !s.rules.features.rapidQuiz || content.rapidQuestions.length === 0) {
    settleAuction(s);
    return;
  }
  for (const lot of sold) {
    lot.quiz = {
      seatId: lot.leader as SeatId,
      pct: 0,
      correct: 0,
      wrong: 0,
      question: nextRapidQuestion(s, content),
      questionShownMs: now,
      last: null,
      done: false,
    };
  }
  a.deadlineMs = now + s.rules.rapidSeconds * 1000;
  s.phase = 'raffica';
}

function rapidAnswer(s: GameState, content: Content, seatId: SeatId, choice: number): boolean {
  const a = s.auction;
  if (s.phase !== 'raffica' || !a) return false;
  const seat = seatById(s, seatId);
  const quiz = a.lots.find((lot) => lot.quiz && lot.quiz.seatId === seatId && !lot.quiz.done)?.quiz;
  if (!seat || !quiz || !quiz.question || !validChoice(quiz.question, choice)) return false;
  const now = s.clock.elapsedMs;
  const correct = choice === quiz.question.correct;
  const max = s.rules.rapidMaxPct;
  quiz.pct = Math.max(-max, Math.min(max, quiz.pct + (correct ? -s.rules.rapidStepPct : s.rules.rapidStepPct)));
  if (correct) quiz.correct += 1;
  else quiz.wrong += 1;
  quiz.last = correct;
  seat.rapidAsked += 1;
  if (correct) seat.rapidCorrect += 1;
  s.answers.push({
    seatId,
    round: s.round,
    source: 'raffica',
    questionId: quiz.question.id,
    topic: quiz.question.topic,
    answered: true,
    correct,
    ms: now - quiz.questionShownMs,
  });
  if (quiz.pct <= -max) {
    // Sconto massimo raggiunto: il quiz finisce qui.
    quiz.done = true;
    quiz.question = null;
  } else {
    quiz.question = nextRapidQuestion(s, content);
    quiz.questionShownMs = now;
  }
  if (a.lots.every((lot) => !lot.quiz || lot.quiz.done)) settleAuction(s);
  return true;
}

/**
 * Fine dell'asta: chi ha vinto paga l'offerta, corretta dal quiz a raffica, e diventa proprietario.
 * Se i contanti non bastano la banca presta la differenza, a tagli interi.
 */
function settleAuction(s: GameState): void {
  const a = s.auction;
  if (a) {
    for (const lot of a.lots) {
      const seat = lot.leader ? seatById(s, lot.leader) : undefined;
      if (!seat) {
        lot.leader = null;
        lot.result = { ...NESSUN_VINCITORE };
        continue;
      }
      const pct = lot.quiz ? lot.quiz.pct : 0;
      const price = rapidPrice(lot.amount, pct);
      let loan = 0;
      if (seat.cash < price) {
        const step = s.rules.loanStep;
        loan = Math.ceil((price - seat.cash) / step) * step;
        seat.debt += loan;
        seat.loansTaken += loan;
        moveCash(seat, loan, 'prestito');
      }
      moveCash(seat, -price, 'acquisto');
      seat.businesses.push(lot.businessId);
      if (lot.quiz) {
        lot.quiz.done = true;
        lot.quiz.question = null;
      }
      lot.result = { winner: seat.id, bid: lot.amount, pct, price, correct: lot.quiz?.correct ?? 0, wrong: lot.quiz?.wrong ?? 0, loan };
    }
  }
  s.phase = 'riepilogo';
}

/** Asta annullata dal docente ("salta turno" durante le offerte): le attività restano libere. */
function cancelAuction(s: GameState): void {
  for (const lot of s.auction?.lots ?? []) lot.leader = null;
  settleAuction(s);
}

// ───────────────────────── Gestione: prezzi e investimenti ─────────────────────────

/**
 * Chi può fare gestione adesso, e solo sulle proprie attività.
 * Squadre (uno schermo solo): la squadra di turno, prima del lancio.
 * Individuale (un telefono a testa): chiunque, in qualsiasi momento, senza fermare il round.
 */
function manager(s: GameState, seatId: SeatId, businessId: string): SeatState | null {
  if (s.phase === 'finita' || !s.active.includes(seatId)) return null;
  if (sequential(s) && s.phase !== 'lancio') return null;
  const seat = seatById(s, seatId);
  return seat && seat.businesses.includes(businessId) ? seat : null;
}

/** Turni in sequenza su uno schermo solo: la gestione fa parte del turno e ferma i dadi. */
function sequential(s: GameState): boolean {
  return s.rules.mode === 'squadre';
}

function ensureShop(s: GameState, businessId: string): ShopState {
  if (!s.shops[businessId]) s.shops[businessId] = { ...NESSUNA_SCELTA, investments: [] };
  return s.shops[businessId];
}

/** C'è una domanda d'investimento ancora aperta? (Finché è aperta non si tirano i dadi.) */
function investmentOpen(s: GameState, seatId?: SeatId): boolean {
  return Object.entries(s.investing).some(([id, p]) => p.answer === null && (seatId === undefined || id === seatId));
}

/** Aggiunge una voce al riepilogo della pedina: a quello del turno in corso, o a quello del prossimo lancio. */
function note(s: GameState, seatId: SeatId, outcome: GameState['preRoll'][SeatId][number]): void {
  const turn = s.turns[seatId];
  if (turn) turn.outcomes.push(outcome);
  else s.preRoll[seatId] = [...(s.preRoll[seatId] ?? []), outcome];
}

/** Il proprietario sceglie lo scalino di prezzo: vale dal prossimo conto del Via e per gli scontrini. */
function setPrice(s: GameState, seatId: SeatId, businessId: string, level: number): boolean {
  if (!s.rules.features.ownerPricing || !manager(s, seatId, businessId) || investmentOpen(s, seatId)) return false;
  if (!Number.isInteger(level) || Math.abs(level) > s.rules.priceLevels) return false;
  const shop = ensureShop(s, businessId);
  if (shop.priceLevel === level) return false;
  shop.priceLevel = level;
  // Nel riepilogo resta solo l'ultima scelta fatta per ogni attività.
  const altra = (o: GameState['preRoll'][SeatId][number]) => !(o.type === 'prezzo' && o.businessId === businessId);
  if (s.preRoll[seatId]) s.preRoll[seatId] = s.preRoll[seatId].filter(altra);
  const turn = s.turns[seatId];
  if (turn) turn.outcomes = turn.outcomes.filter(altra);
  note(s, seatId, { type: 'prezzo', businessId, level });
  return true;
}

/**
 * Investimento: si paga subito e arriva una domanda di calcolo su quell'investimento.
 * Uno per turno, e ogni investimento una volta sola per attività.
 */
function invest(s: GameState, content: Content, seatId: SeatId, businessId: string, investmentId: string): boolean {
  const seat = manager(s, seatId, businessId);
  if (!s.rules.features.investments || !seat || s.investing[seatId]) return false;
  const inv = content.investments.find((x) => x.id === investmentId);
  if (!inv || shopOf(s, businessId).investments.some((x) => x.id === investmentId)) return false;
  const b = businessById(content, businessId);
  const cost = investmentCost(s.rules, b, inv);
  // Servono i contanti: chi non li ha passa prima dalla banca.
  if (seat.cash < cost) return false;
  const list = content.investmentQuestions(inv, b, cost);
  if (list.length === 0) return false;
  const now = s.clock.elapsedMs;
  moveCash(seat, -cost, 'investimento');
  s.investing[seatId] = {
    businessId,
    investmentId,
    cost,
    question: askQuestion(s, list[randInt(s, list.length)]),
    questionShownMs: now,
    deadlineMs: now + s.rules.decisionSeconds * 1000,
    answer: null,
  };
  // La domanda ha il suo tempo: in Squadre i dadi non partono da soli prima che sia finito.
  if (sequential(s) && s.turnDeadlineMs !== null) s.turnDeadlineMs = Math.max(s.turnDeadlineMs, s.investing[seatId].deadlineMs);
  return true;
}

/** Chiude la domanda dell'investimento: effetto pieno se giusta, ridotto se sbagliata o non data. */
function settleInvestment(s: GameState, content: Content, seatId: SeatId, choice: number | null): void {
  const p = s.investing[seatId];
  const seat = seatById(s, seatId);
  const inv = p ? content.investments.find((x) => x.id === p.investmentId) : undefined;
  if (!p || !seat || !inv || p.answer !== null) return;
  const correct = choice !== null && choice === p.question.correct;
  p.answer = { choice, correct, ms: s.clock.elapsedMs - p.questionShownMs };
  const part = (n: number) => (correct ? n : Math.trunc((n * s.rules.investWrongPct) / 100));
  const shop = ensureShop(s, p.businessId);
  shop.quality += part(inv.quality);
  shop.customersPct += part(inv.customersPct);
  shop.variableCostPct += part(inv.variableCostPct);
  shop.fixedCostsPct += part(inv.fixedCostsPct);
  shop.investments.push({ id: inv.id, full: correct, cost: p.cost });
  // Come per il quiz a raffica: la risposta decide l'effetto, non dà punti ragionamento.
  seat.investAsked += 1;
  if (correct) seat.investCorrect += 1;
  s.answers.push({
    seatId,
    round: s.round,
    source: 'investimento',
    questionId: p.question.id,
    topic: p.question.topic,
    answered: choice !== null,
    correct,
    ms: p.answer.ms,
  });
  note(s, seatId, {
    type: 'investimento',
    businessId: p.businessId,
    investmentId: inv.id,
    cost: p.cost,
    answered: choice !== null,
    correct,
  });
}

function investAnswer(s: GameState, content: Content, seatId: SeatId, choice: number): boolean {
  const p = s.investing[seatId];
  if (!p || p.answer !== null || !validChoice(p.question, choice)) return false;
  // Una risposta arrivata a tempo scaduto vale come non data.
  settleInvestment(s, content, seatId, s.clock.elapsedMs > p.deadlineMs ? null : choice);
  return true;
}

/**
 * Chiude le domande d'investimento rimaste aperte: valgono come non risposte.
 * "all" = tutte (tempo del turno scaduto, turno saltato); altrimenti solo quelle già scadute.
 */
function closeInvestments(s: GameState, content: Content, all: boolean): void {
  for (const [id, p] of Object.entries(s.investing)) {
    if (p.answer === null && (all || s.clock.elapsedMs >= p.deadlineMs)) settleInvestment(s, content, id, null);
  }
}

// ───────────────────────── Avanzamento ─────────────────────────

function advance(s: GameState, content: Content): void {
  closeInvestments(s, content, sequential(s));
  if (s.rules.mode === 'squadre' && s.turnIndex + 1 < s.seats.length) {
    s.turnIndex += 1;
    startTurn(s);
    return;
  }
  endRound(s, content);
}

/** Fine del round: qui (e solo qui) la partita può finire per giri o per tempo. */
function endRound(s: GameState, content: Content): void {
  const leaderLaps = Math.max(...s.seats.map((x) => x.laps));
  if (leaderLaps >= s.rules.maxLaps) return finish(s, 'giri');
  if (s.clock.elapsedMs >= s.rules.maxMinutes * 60_000) return finish(s, 'tempo');
  // Nuovo giro di mercato quando la pedina più avanti completa un giro: si pesca un evento.
  if (leaderLaps + 1 > s.marketLap) {
    s.marketLap = leaderLaps + 1;
    s.eventId = draw(
      s,
      'events',
      content.events.map((e) => e.id),
    );
  }
  s.round += 1;
  s.turnIndex = 0;
  startTurn(s);
}

// ───────────────────────── Riduttore principale ─────────────────────────

/**
 * Applica un'azione e restituisce il NUOVO stato. Lo stato in ingresso non viene mai modificato.
 * Un'azione non valida (fase sbagliata, pedina sbagliata, importo non ammesso) viene ignorata:
 * la funzione restituisce lo stesso identico oggetto ricevuto.
 */
export function reduce(state: GameState, action: Action, content: Content): GameState {
  if (state.phase === 'finita') return state;
  const s = structuredClone(state);
  tick(s, action.at);
  return apply(s, action, content) ? s : state;
}

/** Come ROLL, ma con i dadi decisi da chi chiama. Serve ai test e alla simulazione guidata. */
export function rollWith(state: GameState, content: Content, dice: Record<SeatId, number[]>, at: number): GameState {
  if (state.phase !== 'lancio' || state.clock.paused || (sequential(state) && investmentOpen(state))) return state;
  const s = structuredClone(state);
  tick(s, at);
  doRoll(s, content, dice);
  return s;
}

function apply(s: GameState, a: Action, content: Content): boolean {
  if (s.clock.paused) {
    // In pausa passano solo i comandi dell'admin.
    if (a.type === 'RESUME') {
      s.clock.paused = false;
      return true;
    }
    if (a.type === 'END_NOW') {
      finish(s, 'admin');
      return true;
    }
    if (a.type === 'ADJUST_CASH') return adjustCash(s, a.seatId, a.delta);
    if (a.type === 'REMOVE_SEAT') return removeSeat(s, content, a.seatId);
    return false;
  }

  switch (a.type) {
    case 'ROLL':
      // In Squadre, con una domanda d'investimento aperta prima si risponde, poi si tira.
      if (s.phase !== 'lancio' || (sequential(s) && investmentOpen(s))) return false;
      rollDice(s, content, false);
      return true;
    case 'SET_PRICE':
      return setPrice(s, a.seatId, a.businessId, a.level);
    case 'INVEST':
      return invest(s, content, a.seatId, a.businessId, a.investmentId);
    case 'INVEST_ANSWER':
      return investAnswer(s, content, a.seatId, a.choice);
    case 'ARRIVE':
      if (s.phase !== 'movimento') return false;
      arrive(s, content);
      return true;
    case 'BUY_DECISION':
      return buyDecision(s, content, a.seatId, a.buy);
    case 'ANSWER':
      return answer(s, content, a.seatId, a.choice);
    case 'BANK':
      return bank(s, a.seatId, a.amount);
    case 'BID':
      return bid(s, content, a.seatId, a.businessId, a.amount);
    case 'AUCTION_PASS':
      return auctionPass(s, content, a.seatId);
    case 'AUCTION_END':
      if (s.phase !== 'asta') return false;
      closeBidding(s, content);
      return true;
    case 'RAPID_ANSWER':
      return rapidAnswer(s, content, a.seatId, a.choice);
    case 'TIMEOUT':
      if (s.phase === 'lancio') {
        // Una domanda d'investimento scaduta si chiude da sola (vale come non risposta).
        const open = Object.values(s.investing).filter((p) => p.answer === null).length;
        closeInvestments(s, content, false);
        const closed = Object.values(s.investing).filter((p) => p.answer === null).length < open;
        // Tempo scaduto prima del lancio: i dadi partono da soli.
        if (s.turnDeadlineMs === null || s.clock.elapsedMs < s.turnDeadlineMs) return closed;
        closeInvestments(s, content, sequential(s));
        rollDice(s, content, true);
        return true;
      }
      if (s.phase === 'asta' || s.phase === 'raffica') {
        // Vale solo a tempo davvero scaduto: un rilancio arrivato all'ultimo fa ripartire il conto.
        if (!s.auction || s.clock.elapsedMs < s.auction.deadlineMs) return false;
        if (s.phase === 'asta') closeBidding(s, content);
        else settleAuction(s);
        return true;
      }
      if (s.phase !== 'decisione') return false;
      timeoutAll(s);
      finishDecision(s, content);
      return true;
    case 'NEXT':
      if (s.phase !== 'riepilogo') return false;
      advance(s, content);
      return true;
    case 'PAUSE':
      s.clock.paused = true;
      return true;
    case 'RESUME':
      return false;
    case 'SKIP_TURN': {
      // Prima del lancio o nel riepilogo si passa oltre; a turno in corso si chiude tutto
      // quello che è aperto (decisioni scadute, asta annullata, quiz fermato) e si va al riepilogo.
      if (s.phase === 'lancio' || s.phase === 'riepilogo') {
        advance(s, content);
        return true;
      }
      const fase = (): string => s.phase;
      if (fase() === 'movimento') arrive(s, content);
      if (fase() === 'decisione') {
        timeoutAll(s);
        finishDecision(s, content);
      }
      if (fase() === 'asta') cancelAuction(s);
      if (fase() === 'raffica') settleAuction(s);
      return true;
    }
    case 'ADJUST_CASH':
      return adjustCash(s, a.seatId, a.delta);
    case 'END_NOW':
      finish(s, 'admin');
      return true;
    case 'REMOVE_SEAT':
      return removeSeat(s, content, a.seatId);
  }
}

/**
 * Toglie una pedina dalla partita. Solo prima del lancio: in quel momento non ci sono decisioni,
 * aste o quiz aperti che la riguardano, e il riepilogo del turno è già passato.
 * Le attività tornano libere (con prezzo e investimenti di partenza), contanti e prestiti spariscono
 * con la pedina, le sue risposte non contano più. La pedina finisce in "retired".
 */
function removeSeat(s: GameState, content: Content, seatId: SeatId): boolean {
  const i = s.seats.findIndex((x) => x.id === seatId);
  if (i < 0 || s.seats.length <= 1 || s.phase !== 'lancio') return false;
  const seat = s.seats[i];
  for (const b of seat.businesses) delete s.shops[b];
  s.retired = [...(s.retired ?? []), { ...seat, businesses: [] }];
  s.seats.splice(i, 1);
  s.active = s.active.filter((id) => id !== seatId);
  delete s.turns[seatId];
  delete s.preRoll[seatId];
  delete s.investing[seatId];
  s.answers = s.answers.filter((x) => x.seatId !== seatId);
  if (sequential(s)) {
    if (i < s.turnIndex) s.turnIndex -= 1;
    else if (i === s.turnIndex) {
      // Toccava a lei: il turno passa a chi viene dopo (o il round finisce).
      s.turnIndex = i - 1;
      advance(s, content);
    }
  }
  return true;
}

function adjustCash(s: GameState, seatId: SeatId, delta: number): boolean {
  const seat = seatById(s, seatId);
  if (!seat || !Number.isInteger(delta) || delta === 0) return false;
  moveCash(seat, delta, 'correzione');
  ensureSolvent(s, seat);
  return true;
}

/** Trova la decisione in sospeso di una pedina, solo se è il suo momento. */
function openPending(s: GameState, seatId: SeatId): { seat: SeatState; turn: TurnInfo; p: Pending } | null {
  if (s.phase !== 'decisione' || !s.active.includes(seatId)) return null;
  const seat = seatById(s, seatId);
  const turn = s.turns[seatId];
  const p = turn?.pending;
  if (!seat || !turn || !p || p.stage === 'fatto') return null;
  return { seat, turn, p };
}

function afterDecision(s: GameState, content: Content): void {
  if (undecidedSeats(s).length === 0) finishDecision(s, content);
}

function buyDecision(s: GameState, content: Content, seatId: SeatId, buy: boolean): boolean {
  const open = openPending(s, seatId);
  if (!open || open.p.kind !== 'acquisto' || open.p.stage !== 'offerta') return false;
  const { turn, p } = open;
  const now = s.clock.elapsedMs;
  if (!buy) {
    p.stage = 'fatto';
    turn.outcomes.push({ type: 'rinuncia', businessId: p.businessId });
  } else {
    // Servono i contanti per il prezzo pieno: chi non li ha passa prima dalla banca.
    if (open.seat.cash < businessById(content, p.businessId).price) return false;
    p.wantsBuy = true;
    p.decidedMs = now - (s.decisionStartMs ?? now);
    if (s.rules.purchaseQuestions) {
      // Chi contende la stessa attività riceve la stessa domanda.
      let q = s.sharedQuestions[p.businessId];
      if (!q) {
        const list = content.purchaseQuestions(businessById(content, p.businessId), s.rules.purchaseDiscountPct);
        q = askQuestion(s, list[randInt(s, list.length)]);
        s.sharedQuestions[p.businessId] = q;
      }
      p.question = q;
      p.questionShownMs = now;
      p.stage = 'domanda';
    } else {
      p.stage = 'fatto';
    }
  }
  afterDecision(s, content);
  return true;
}

function answer(s: GameState, content: Content, seatId: SeatId, choice: number): boolean {
  const open = openPending(s, seatId);
  if (!open) return false;
  const { seat, turn, p } = open;
  const now = s.clock.elapsedMs;
  if (p.kind === 'acquisto' && p.stage === 'domanda' && p.question) {
    if (!validChoice(p.question, choice)) return false;
    p.answer = { choice, correct: choice === p.question.correct, ms: now - (p.questionShownMs ?? now) };
    recordAnswer(s, seat, turn, 'acquisto', p.question, p.answer, 0);
    p.stage = 'fatto';
  } else if (p.kind === 'domanda' && p.stage === 'domanda') {
    if (!validChoice(p.question, choice)) return false;
    settleQuestion(s, seat, turn, p, { choice, correct: choice === p.question.correct, ms: now - p.questionShownMs });
  } else {
    return false;
  }
  afterDecision(s, content);
  return true;
}

function validChoice(q: AskedQuestion, choice: number): boolean {
  return Number.isInteger(choice) && choice >= 0 && choice < q.options.length;
}

/**
 * Banca: sempre aperta nel proprio turno, prima del lancio e durante le decisioni.
 * Prestito (amount > 0) entro il tetto, oppure rimborso (amount < 0), sempre a tagli interi.
 */
function bank(s: GameState, seatId: SeatId, amount: number): boolean {
  if ((s.phase !== 'lancio' && s.phase !== 'decisione') || !s.active.includes(seatId)) return false;
  const seat = seatById(s, seatId);
  if (!seat) return false;
  const step = s.rules.loanStep;
  if (!Number.isInteger(amount) || amount === 0 || amount % step !== 0) return false;
  if (amount > 0) {
    if (seat.debt + amount > s.rules.loanMax) return false;
    seat.debt += amount;
    seat.loansTaken += amount;
    moveCash(seat, amount, 'prestito');
  } else {
    const repay = -amount;
    if (repay > seat.debt || repay > seat.cash) return false;
    seat.debt -= repay;
    moveCash(seat, -repay, 'rimborso');
  }
  const outcome = { type: 'banca' as const, amount };
  note(s, seatId, outcome);
  return true;
}
