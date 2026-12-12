import type { Content, GameState, Rules, SeatId, SeatState } from './types';

/** Valore di listino delle attività possedute. */
export function businessValue(seat: SeatState, content: Content): number {
  let total = 0;
  for (const id of seat.businesses) {
    const b = content.businesses.find((x) => x.id === id);
    if (b) total += b.price;
  }
  return total;
}

/** Patrimonio netto = contanti + valore delle attività - prestiti residui. */
export function netWorth(seat: SeatState, content: Content): number {
  return seat.cash + businessValue(seat, content) - seat.debt;
}

export interface Score {
  netWorth: number;
  /** Punti patrimonio: patrimonio netto ÷ capitale iniziale × 100 (minimo 0). */
  wealthPoints: number;
  /** Punti ragionamento: risposte corrette × punti per risposta. */
  answerPoints: number;
  total: number;
}

export function scoreOf(seat: SeatState, rules: Rules, content: Content): Score {
  const nw = netWorth(seat, content);
  const wealthPoints = Math.max(0, Math.round((nw / rules.startingCash) * 100));
  const answerPoints = seat.correct * rules.pointsPerCorrect;
  return { netWorth: nw, wealthPoints, answerPoints, total: wealthPoints + answerPoints };
}

export interface RankRow extends Score {
  seatId: SeatId;
  name: string;
  position: number;
  correct: number;
  asked: number;
}

/** Classifica: prima il punteggio, poi il patrimonio, poi le risposte corrette. */
export function ranking(state: GameState, content: Content): RankRow[] {
  const rows = state.seats.map((seat) => ({
    seatId: seat.id,
    name: seat.name,
    position: 0,
    correct: seat.correct,
    asked: seat.asked,
    ...scoreOf(seat, state.rules, content),
  }));
  rows.sort((a, b) => b.total - a.total || b.netWorth - a.netWorth || b.correct - a.correct);
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    const pari = prev && prev.total === row.total && prev.netWorth === row.netWorth && prev.correct === row.correct;
    row.position = pari ? prev.position : i + 1;
  });
  return rows;
}
