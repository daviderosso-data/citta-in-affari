// Simulazione di partite complete con giocatori automatici ("bot") che fanno mosse casuali.
// Serve a due cose: verificare che il gioco non si blocchi mai e che i conti tornino,
// e stimare quanto dura una partita reale con un modello dei tempi.

import type { Action, Content, GameState, Pending, Rules, SeatId } from './types';
import { bidLimit, borrowable, businessById, createGame, investmentCost, minBid, reduce, shopOf } from './engine';
import { rand, randInt, type HasRng } from './rng';

/** Stima dei tempi reali, in secondi. I valori stanno in src/content/regole.ts. */
export interface TimingModel {
  cambioTurno: number;
  lancio: number;
  via: number;
  riepilogo: number;
  offerta: [number, number];
  domanda: [number, number];
  imprevisto: [number, number];
  banca: [number, number];
  /** Probabilità di passare dalla banca prima del lancio (0-1). */
  bancaPrimaDelLancio: number;
  /** Asta al rialzo: secondi tra un rilancio e il successivo. */
  rilancio: [number, number];
  /** Asta in busta chiusa: secondi per decidere e scrivere l'offerta. */
  busta: [number, number];
  /** Quiz a raffica: secondi per ogni risposta. */
  raffica: [number, number];
  /** Probabilità che chi possiede un'attività faccia gestione (prezzo o investimento) nel suo turno (0-1). */
  gestione: number;
  /** Gestione: secondi per scegliere un nuovo prezzo. */
  prezzo: [number, number];
  /** Gestione: secondi per scegliere un investimento, prima della sua domanda. */
  investimento: [number, number];
}

export interface SimOptions {
  rules: Rules;
  content: Content;
  seats: number;
  seed: number;
  timing: TimingModel;
  /** Probabilità di rispondere correttamente (0-1). */
  skill?: number;
  /** Probabilità di comprare un'attività libera, o di volerla all'asta (0-1). */
  buyProb?: number;
  /** Probabilità di rispondere bene nel quiz a raffica (domande più facili). Default: un po' più di skill. */
  rapidSkill?: number;
  /** Chiamata dopo ogni azione: i test la usano per controllare gli invarianti. */
  onStep?: (state: GameState, action: Action) => void;
}

export interface SimResult {
  state: GameState;
  /** Durata stimata della partita in minuti reali. */
  minutes: number;
  rounds: number;
  steps: number;
  /** true se la simulazione si è fermata senza arrivare alla fine (non deve mai succedere). */
  stuck: boolean;
}

const MAX_STEPS = 20_000;

function between(r: HasRng, [min, max]: [number, number]): number {
  return Math.round((min + rand(r) * (max - min)) * 1000);
}

function thinkMs(r: HasRng, p: Pending, t: TimingModel): number {
  if (p.kind === 'domanda') return between(r, p.source === 'imprevisto' ? t.imprevisto : t.domanda);
  return p.stage === 'offerta' ? between(r, t.offerta) : between(r, t.domanda);
}

/** Un'operazione in banca a caso (prestito o rimborso), se in questo momento se ne può fare una. */
function botBank(r: HasRng, state: GameState, seatId: SeatId, at: number): Action | null {
  const seat = state.seats.find((x) => x.id === seatId)!;
  const step = state.rules.loanStep;
  const canBorrow = borrowable(state.rules, seat) / step;
  const canRepay = Math.floor(Math.min(seat.debt, seat.cash) / step);
  if (canRepay > 0 && (canBorrow === 0 || rand(r) < 0.5)) {
    return { type: 'BANK', at, seatId, amount: -(1 + randInt(r, canRepay)) * step };
  }
  if (canBorrow > 0) return { type: 'BANK', at, seatId, amount: (1 + randInt(r, canBorrow)) * step };
  return null;
}

/** Una mossa di gestione a caso su una propria attività: un nuovo prezzo oppure un investimento. */
function botManage(r: HasRng, state: GameState, content: Content, seatId: SeatId, at: number): Action | null {
  const seat = state.seats.find((x) => x.id === seatId)!;
  const { rules } = state;
  if (seat.businesses.length === 0 || state.investing[seatId]?.answer === null) return null;
  const businessId = seat.businesses[randInt(r, seat.businesses.length)];
  if (rules.features.investments && !state.investing[seatId] && rand(r) < 0.6) {
    const b = businessById(content, businessId);
    const done = shopOf(state, businessId).investments.map((x) => x.id);
    const possible = content.investments.filter((i) => !done.includes(i.id) && investmentCost(rules, b, i) <= seat.cash);
    if (possible.length > 0) return { type: 'INVEST', at, seatId, businessId, investmentId: possible[randInt(r, possible.length)].id };
  }
  if (!rules.features.ownerPricing) return null;
  const levels: number[] = [];
  for (let l = -rules.priceLevels; l <= rules.priceLevels; l++) if (l !== shopOf(state, businessId).priceLevel) levels.push(l);
  return levels.length > 0 ? { type: 'SET_PRICE', at, seatId, businessId, level: levels[randInt(r, levels.length)] } : null;
}

/** La risposta di un bot alla domanda del suo investimento. */
function botInvestAnswer(r: HasRng, state: GameState, seatId: SeatId, at: number, skill: number): Action {
  const q = state.investing[seatId].question;
  if (rand(r) < skill) return { type: 'INVEST_ANSWER', at, seatId, choice: q.correct };
  const wrong = q.options.map((_, i) => i).filter((i) => i !== q.correct);
  return { type: 'INVEST_ANSWER', at, seatId, choice: wrong[randInt(r, wrong.length)] };
}

/** La mossa (casuale) di un bot per la decisione che ha davanti. */
function botAction(
  r: HasRng,
  state: GameState,
  content: Content,
  seatId: SeatId,
  at: number,
  skill: number,
  buyProb: number,
): Action {
  const seat = state.seats.find((x) => x.id === seatId)!;
  const p = state.turns[seatId].pending!;
  if (p.kind === 'acquisto' && p.stage === 'offerta') {
    if (rand(r) >= buyProb) return { type: 'BUY_DECISION', at, seatId, buy: false };
    // Se i contanti non bastano, prima si passa dalla banca a prendere quello che manca.
    const missing = businessById(content, p.businessId).price - seat.cash;
    if (missing > 0) {
      const step = state.rules.loanStep;
      return { type: 'BANK', at, seatId, amount: Math.ceil(missing / step) * step };
    }
    return { type: 'BUY_DECISION', at, seatId, buy: true };
  }
  const q = p.question!;
  if (rand(r) < skill) return { type: 'ANSWER', at, seatId, choice: q.correct };
  const wrong = q.options.map((_, i) => i).filter((i) => i !== q.correct);
  return { type: 'ANSWER', at, seatId, choice: wrong[randInt(r, wrong.length)] };
}

export function simulateGame(opts: SimOptions): SimResult {
  const { rules, content, timing } = opts;
  const skill = opts.skill ?? 0.6;
  const buyProb = opts.buyProb ?? 0.8;
  const rapidSkill = opts.rapidSkill ?? Math.min(1, skill * 1.3);
  /** Quanto vale un'attività per un bot: 0 se non gli interessa, altrimenti tra il 55% e il 115% del listino. */
  const valueOf = (price: number) => (rand(r) < buyProb ? Math.round(price * (0.55 + rand(r) * 0.6)) : 0);
  // Generatore separato per i bot: non tocca quello della partita.
  const r: HasRng = { rng: (opts.seed ^ 0x9e3779b9) >>> 0 || 7 };
  const seats = Array.from({ length: opts.seats }, (_, i) => ({ id: `p${i + 1}`, name: `Pedina ${i + 1}` }));

  let at = 0;
  let steps = 0;
  let state = createGame(rules, seats, content, opts.seed, at);

  const run = (action: Action) => {
    const next = reduce(state, action, content);
    steps += 1;
    opts.onStep?.(next, action);
    state = next;
  };

  while (state.phase !== 'finita' && steps < MAX_STEPS) {
    if (state.phase === 'lancio') {
      const turnStart = at;
      at += timing.cambioTurno * 1000;
      // Prima del lancio qualcuno passa dalla banca (in Individuale lo fanno in parallelo).
      let bankMs = 0;
      for (const id of state.active) {
        if (rand(r) >= timing.bancaPrimaDelLancio) continue;
        const ms = between(r, timing.banca);
        const action = botBank(r, state, id, at + ms);
        if (!action) continue;
        if (rules.mode === 'squadre') at += ms;
        else bankMs = Math.max(bankMs, ms);
        run({ ...action, at: rules.mode === 'squadre' ? at : turnStart + timing.cambioTurno * 1000 });
      }
      at += bankMs;
      // Gestione: prezzi e investimenti sulle proprie attività.
      for (const id of state.active) {
        if (rand(r) >= timing.gestione) continue;
        const action = botManage(r, state, content, id, at);
        if (!action) continue;
        if (rules.mode !== 'squadre') {
          // Dal telefono, mentre il round va avanti: non costa tempo a nessuno.
          run(action);
          continue;
        }
        at += between(r, action.type === 'INVEST' ? timing.investimento : timing.prezzo);
        run({ ...action, at });
        if (action.type !== 'INVEST' || !state.investing[id]) continue;
        at += between(r, timing.domanda);
        // Se intanto scade il tempo del turno, la domanda si chiude da sola con il lancio automatico.
        if (state.turnDeadlineMs === null || at < state.turnDeadlineMs) run(botInvestAnswer(r, state, id, at, skill));
      }
      at += timing.lancio * 1000;
      const deadline = state.turnDeadlineMs ?? Infinity;
      if (rules.turnSeconds > 0 && at >= deadline) {
        // Troppo lenti: i dadi partono da soli.
        at = deadline;
        run({ type: 'TIMEOUT', at });
      } else {
        run({ type: 'ROLL', at });
      }
    } else if (state.phase === 'movimento') {
      // Il conto del Via si legge: in Squadre uno alla volta, in Individuale tutti insieme.
      // Individuale: chi ha investito risponde dal telefono mentre le pedine si muovono (qualcuno se ne dimentica).
      for (const id of Object.keys(state.investing)) {
        if (state.investing[id].answer === null && rand(r) < 0.9) run(botInvestAnswer(r, state, id, at, skill));
      }
      const passed = state.active.some((id) => state.turns[id]?.passedVia);
      if (passed) at += timing.via * 1000;
      run({ type: 'ARRIVE', at });
    } else if (state.phase === 'decisione') {
      const deadline = at + rules.decisionSeconds * 1000;
      // Ogni bot ha il suo tempo di riflessione: le azioni vengono applicate in ordine di tempo.
      const nextAt = new Map<SeatId, number>();
      for (const id of state.active) {
        const p = state.turns[id]?.pending;
        if (p && p.stage !== 'fatto') nextAt.set(id, at + thinkMs(r, p, timing));
      }
      while (state.phase === 'decisione' && steps < MAX_STEPS) {
        let who: SeatId | null = null;
        let when = Infinity;
        for (const [id, t] of nextAt) {
          if (t < when) {
            who = id;
            when = t;
          }
        }
        if (who === null || when > deadline) {
          at = deadline;
          run({ type: 'TIMEOUT', at });
          break;
        }
        at = when;
        run(botAction(r, state, content, who, at, skill, buyProb));
        const p = state.phase === 'decisione' ? state.turns[who]?.pending : null;
        if (p && p.stage !== 'fatto') nextAt.set(who, at + thinkMs(r, p, timing));
        else nextAt.delete(who);
      }
    } else if (state.phase === 'asta' && state.auction) {
      const step = rules.auctionStep;
      if (state.auction.kind === 'rialzo') {
        // Asta al rialzo: finché qualcuno è disposto a superare l'offerta, rilancia.
        const lot0 = state.auction.lots[0];
        const price = businessById(content, lot0.businessId).price;
        const value = new Map<SeatId, number>();
        for (const seat of state.seats) value.set(seat.id, valueOf(price));
        while (state.phase === 'asta' && state.auction && steps < MAX_STEPS) {
          const lot = state.auction.lots[0];
          const min = minBid(rules, lot);
          const can = state.seats.filter((x) => x.id !== lot.leader && (value.get(x.id) ?? 0) >= min && bidLimit(rules, x) >= min);
          // La prima offerta arriva dopo aver letto la scheda; i rilanci sono rapidi.
          const when = at + between(r, lot.leader === null ? timing.offerta : timing.rilancio);
          if (can.length === 0 && lot.leader === null) {
            // Nessuno la vuole: il docente chiude l'asta senza aspettare il tempo.
            at = Math.min(when, state.auction.deadlineMs);
            run({ type: 'AUCTION_END', at });
            break;
          }
          if (can.length === 0 || when >= state.auction.deadlineMs) {
            at = Math.max(at, state.auction.deadlineMs);
            run({ type: 'TIMEOUT', at });
            break;
          }
          const who = can[randInt(r, can.length)];
          // Ogni tanto un rilancio grosso, se ci sta.
          const big = min + 4 * step;
          const amount = rand(r) < 0.3 && (value.get(who.id) ?? 0) >= big && bidLimit(rules, who) >= big ? big : min;
          at = when;
          run({ type: 'BID', at, seatId: who.id, businessId: lot.businessId, amount });
        }
      } else {
        // Busta chiusa: ognuno fa (o non fa) la sua offerta, tutti insieme.
        const deadline = state.auction.deadlineMs;
        const moves = state.seats.map((seat) => ({ id: seat.id, when: at + between(r, timing.busta) })).sort((x, y) => x.when - y.when);
        for (const m of moves) {
          if (state.phase !== 'asta' || !state.auction || m.when >= deadline) break;
          at = m.when;
          const seat = state.seats.find((x) => x.id === m.id)!;
          const limit = bidLimit(rules, seat);
          const lots = state.auction.lots.filter((l) => l.base <= limit);
          const lot = lots.length > 0 ? lots[randInt(r, lots.length)] : null;
          const value = lot ? Math.min(limit, valueOf(businessById(content, lot.businessId).price)) : 0;
          if (!lot || value < lot.base) {
            run({ type: 'AUCTION_PASS', at, seatId: m.id });
          } else {
            const amount = lot.base + Math.floor(((value - lot.base) * rand(r)) / step) * step;
            run({ type: 'BID', at, seatId: m.id, businessId: lot.businessId, amount });
          }
        }
        if (state.phase === 'asta' && state.auction) {
          at = Math.max(at, state.auction.deadlineMs);
          run({ type: 'TIMEOUT', at });
        }
      }
    } else if (state.phase === 'raffica' && state.auction) {
      // Quiz a raffica: chi ha vinto risponde finché c'è tempo (in Individuale tutti insieme).
      const deadline = state.auction.deadlineMs;
      const nextAt = new Map<SeatId, number>();
      for (const lot of state.auction.lots) {
        if (lot.quiz && !lot.quiz.done) nextAt.set(lot.quiz.seatId, at + between(r, timing.raffica));
      }
      while (state.phase === 'raffica' && state.auction && steps < MAX_STEPS) {
        let who: SeatId | null = null;
        let when = Infinity;
        for (const [id, t] of nextAt) {
          if (t < when) {
            who = id;
            when = t;
          }
        }
        if (who === null || when >= deadline) {
          at = Math.max(at, deadline);
          run({ type: 'TIMEOUT', at });
          break;
        }
        at = when;
        const seatId: SeatId = who;
        const q = state.auction.lots.find((l) => l.quiz?.seatId === seatId && !l.quiz.done)?.quiz?.question;
        if (!q) {
          nextAt.delete(seatId);
          continue;
        }
        const wrong = q.options.map((_, i) => i).filter((i) => i !== q.correct);
        const choice = rand(r) < rapidSkill ? q.correct : wrong[randInt(r, wrong.length)];
        run({ type: 'RAPID_ANSWER', at, seatId, choice });
        const still = state.phase === 'raffica' && state.auction?.lots.some((l) => l.quiz?.seatId === seatId && !l.quiz.done);
        if (still) nextAt.set(seatId, at + between(r, timing.raffica));
        else nextAt.delete(seatId);
      }
    } else {
      at += timing.riepilogo * 1000;
      run({ type: 'NEXT', at });
    }
  }

  return {
    state,
    minutes: state.clock.elapsedMs / 60_000,
    rounds: state.round,
    steps,
    stuck: state.phase !== 'finita',
  };
}
