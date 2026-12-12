// Simulazione di partite complete con giocatori automatici ("bot") che fanno mosse casuali.
// Serve a due cose: verificare che il gioco non si blocchi mai e che i conti tornino,
// e stimare quanto dura una partita reale con un modello dei tempi.

import type { Action, Content, GameState, Pending, Rules, SeatId } from './types';
import { borrowable, businessById, createGame, reduce } from './engine';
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
}

export interface SimOptions {
  rules: Rules;
  content: Content;
  seats: number;
  seed: number;
  timing: TimingModel;
  /** Probabilità di rispondere correttamente (0-1). */
  skill?: number;
  /** Probabilità di comprare un'attività libera (0-1). */
  buyProb?: number;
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
      at += bankMs + timing.lancio * 1000;
      const deadline = turnStart + rules.turnSeconds * 1000;
      if (rules.turnSeconds > 0 && at >= deadline) {
        // Troppo lenti: i dadi partono da soli.
        at = deadline;
        run({ type: 'TIMEOUT', at });
      } else {
        run({ type: 'ROLL', at });
      }
    } else if (state.phase === 'movimento') {
      // Il conto del Via si legge: in Squadre uno alla volta, in Individuale tutti insieme.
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
