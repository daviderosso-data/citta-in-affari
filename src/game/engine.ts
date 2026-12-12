// MOTORE DI GIOCO: funzioni pure. stato + azione = nuovo stato.
// Nessuna dipendenza da React, Supabase o Three.js. Nessun numero di gioco scritto qui:
// regole e contenuti arrivano sempre come parametri (state.rules e content).

import type {
  Action,
  Answer,
  AskedQuestion,
  Business,
  BusinessFigures,
  Content,
  EventEffect,
  FlowKind,
  GameState,
  MarketEvent,
  Pending,
  Question,
  QuestionSource,
  Rules,
  SeatId,
  SeatInit,
  SeatState,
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
  'prestito',
  'rimborso',
  'imprevisto',
  'premio',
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
    decks: { cards: [], bonus: [], supplier: [], events: [] },
    clock: { elapsedMs: 0, lastAt: at, paused: false },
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
    color: index,
    position: 0,
    laps: 0,
    cash: rules.startingCash,
    debt: 0,
    businesses: [],
    flows,
    profitByBusiness: {},
    loansTaken: 0,
    forcedLoans: 0,
    correct: 0,
    asked: 0,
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

/**
 * I numeri di un'attività per il giro in corso, con l'evento di mercato applicato.
 * Incasso = clienti × prezzo. Utile = incasso - costi variabili - costi fissi.
 */
export function businessFigures(s: GameState, content: Content, b: Business): BusinessFigures {
  const ev = activeEvent(s, content);
  const customers = Math.max(0, withPct(b.customers, eventPct(ev, 'clienti', b)));
  const revenue = customers * b.servicePrice;
  const variableCosts = withPct(customers * b.variableCost, eventPct(ev, 'costiVariabili', b));
  const fixedCosts = withPct(b.fixedCosts, eventPct(ev, 'costiFissi', b));
  return {
    customers,
    servicePrice: b.servicePrice,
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

export function effectiveReceipt(s: GameState, content: Content, b: Business): number {
  return withPct(b.receipt, eventPct(activeEvent(s, content), 'scontrini', b));
}

export function effectiveLoanPct(s: GameState, content: Content): number {
  return Math.max(0, s.rules.loanRatePct + eventPoints(activeEvent(s, content), 'interessi'));
}

/** Prezzo d'acquisto con lo sconto per la risposta corretta. */
export function discountedPrice(rules: Rules, b: Business): number {
  return Math.round((b.price * (100 - rules.purchaseDiscountPct)) / 100);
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
  };
}

function tick(s: GameState, at: number): void {
  if (!s.clock.paused) s.clock.elapsedMs += Math.max(0, at - s.clock.lastAt);
  s.clock.lastAt = at;
}

function startTurn(s: GameState): void {
  s.active = s.rules.mode === 'squadre' ? [s.seats[s.turnIndex].id] : s.seats.map((x) => x.id);
  s.turns = {};
  s.sharedQuestions = {};
  s.decisionStartMs = null;
  s.decisionDeadlineMs = null;
  s.phase = 'lancio';
}

function finish(s: GameState, reason: GameState['endReason']): void {
  s.phase = 'finita';
  s.endReason = reason;
  s.active = [];
  s.turns = {};
  s.sharedQuestions = {};
  s.decisionStartMs = null;
  s.decisionDeadlineMs = null;
}

// ───────────────────────── Passaggio dal Via ─────────────────────────

/**
 * Conto economico del giro. In ordine: stipendio, utile (o perdita) di ogni attività,
 * tasse sull'utile totale, interessi sui prestiti.
 */
function settleVia(s: GameState, content: Content, seat: SeatState, turn: TurnInfo): void {
  const lines: ViaLine[] = seat.businesses.map((id) => ({
    businessId: id,
    ...businessFigures(s, content, businessById(content, id)),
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

  const breakdown: ViaBreakdown = {
    salary,
    lines,
    totalRevenue: sum((l) => l.revenue),
    totalVariableCosts: sum((l) => l.variableCosts),
    totalFixedCosts: sum((l) => l.fixedCosts),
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
      if (!owner) {
        if (seat.cash >= b.price) {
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
    case 'banca':
      turn.pending = { kind: 'banca', stage: 'scelta' };
      break;
    case 'imprevisto': {
      const cardId = draw(
        s,
        'cards',
        content.cards.map((c) => c.id),
      );
      const card = content.cards.find((c) => c.id === cardId);
      if (!card) break;
      const amount = card.effect.kind === 'fisso' ? card.effect.amount : Math.round((seat.cash * card.effect.pct) / 100);
      moveCash(seat, amount, 'imprevisto');
      turn.outcomes.push({ type: 'carta', cardId, amount });
      ensureSolvent(s, seat);
      break;
    }
    case 'bonus':
    case 'fornitore': {
      const pool = tile.kind === 'bonus' ? content.bonusQuestions : content.supplierQuestions;
      const id = draw(
        s,
        tile.kind === 'bonus' ? 'bonus' : 'supplier',
        pool.map((q) => q.id),
      );
      const q = pool.find((x) => x.id === id);
      if (!q) break;
      turn.pending = {
        kind: 'domanda',
        source: tile.kind,
        stage: 'domanda',
        question: askQuestion(s, q),
        questionShownMs: 0,
        answer: null,
      };
      break;
    }
  }
}

// ───────────────────────── Lancio e movimento ─────────────────────────

function doRoll(s: GameState, content: Content, dice: Record<SeatId, number[]>): void {
  const size = content.board.length;
  s.turns = {};
  s.sharedQuestions = {};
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
      pending: null,
      outcomes: [],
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
  s.phase = 'movimento';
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
  turn.outcomes.push({ type: 'risposta', source, questionId: q.id, answered, correct: answer.correct, prize });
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
    } else if (p.kind === 'domanda') {
      p.answer = { choice: null, correct: false, ms: now - p.questionShownMs };
      recordAnswer(s, seat, turn, p.source, p.question, p.answer, 0);
      p.stage = 'fatto';
    } else {
      p.stage = 'fatto';
      turn.outcomes.push({ type: 'banca', amount: 0 });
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
  s.phase = 'riepilogo';
}

// ───────────────────────── Avanzamento ─────────────────────────

function advance(s: GameState, content: Content): void {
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
  if (state.phase !== 'lancio' || state.clock.paused) return state;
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
    return false;
  }

  switch (a.type) {
    case 'ROLL': {
      if (s.phase !== 'lancio') return false;
      const dice: Record<SeatId, number[]> = {};
      for (const id of s.active) {
        dice[id] = Array.from({ length: s.rules.diceCount }, () => rollDie(s));
      }
      doRoll(s, content, dice);
      return true;
    }
    case 'ARRIVE':
      if (s.phase !== 'movimento') return false;
      arrive(s, content);
      return true;
    case 'BUY_DECISION':
      return buyDecision(s, content, a.seatId, a.buy);
    case 'ANSWER':
      return answer(s, content, a.seatId, a.choice);
    case 'BANK':
      return bank(s, content, a.seatId, a.amount);
    case 'TIMEOUT':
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
    case 'SKIP_TURN':
      if (s.phase === 'lancio') {
        advance(s, content);
      } else if (s.phase === 'movimento') {
        arrive(s, content);
        if ((s.phase as string) === 'decisione') {
          timeoutAll(s);
          finishDecision(s, content);
        }
      } else if (s.phase === 'decisione') {
        timeoutAll(s);
        finishDecision(s, content);
      } else {
        advance(s, content);
      }
      return true;
    case 'ADJUST_CASH':
      return adjustCash(s, a.seatId, a.delta);
    case 'END_NOW':
      finish(s, 'admin');
      return true;
  }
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
    p.answer = { choice, correct: choice === p.question.correct, ms: now - p.questionShownMs };
    const prize = p.answer.correct ? (p.source === 'bonus' ? s.rules.bonusPrize : s.rules.supplierPrize) : 0;
    moveCash(seat, prize, 'premio');
    recordAnswer(s, seat, turn, p.source, p.question, p.answer, prize);
    p.stage = 'fatto';
  } else {
    return false;
  }
  afterDecision(s, content);
  return true;
}

function validChoice(q: AskedQuestion, choice: number): boolean {
  return Number.isInteger(choice) && choice >= 0 && choice < q.options.length;
}

/** Banca: prestito (amount > 0) entro il tetto, rimborso (amount < 0), oppure niente (0). */
function bank(s: GameState, content: Content, seatId: SeatId, amount: number): boolean {
  const open = openPending(s, seatId);
  if (!open || open.p.kind !== 'banca') return false;
  const { seat, turn, p } = open;
  const step = s.rules.loanStep;
  if (!Number.isInteger(amount) || amount % step !== 0) return false;
  if (amount > 0) {
    if (seat.debt + amount > s.rules.loanMax) return false;
    seat.debt += amount;
    seat.loansTaken += amount;
    moveCash(seat, amount, 'prestito');
  } else if (amount < 0) {
    const repay = -amount;
    if (repay > seat.debt || repay > seat.cash) return false;
    seat.debt -= repay;
    moveCash(seat, -repay, 'rimborso');
  }
  p.stage = 'fatto';
  turn.outcomes.push({ type: 'banca', amount });
  afterDecision(s, content);
  return true;
}
