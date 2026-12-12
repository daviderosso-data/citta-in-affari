// I risultati di una partita finita, pedina per pedina: i numeri che servono alla classifica,
// al commento finale e al database. Funzioni pure: ricevono lo stato e i contenuti, non leggono
// niente da fuori.

import { ranking } from '../game';
import type { AnswerRecord, Content, GameState, SeatId, Topic } from '../game';

export interface ArgomentoRisultato {
  topic: Topic;
  domande: number;
  corrette: number;
}

/** Numeri di contorno di una pedina. Niente nomi di persone: solo importi e conteggi. */
export interface DettagliRisultato {
  /** Indice di colore e forma della pedina durante la partita. */
  colore: number;
  contanti: number;
  prestiti: number;
  giri: number;
  /** Nomi delle attività possedute a fine partita. */
  attivita: string[];
  stipendi: number;
  /** Utile delle attività incassato ai passaggi dal Via (prima delle tasse). */
  utile: number;
  tasse: number;
  interessi: number;
  scontriniPagati: number;
  scontriniIncassati: number;
  investimenti: number;
  prestitiPresi: number;
  prestitiObbligati: number;
  /** L'attività che ha reso di più (null se nessuna ha prodotto utile). */
  migliore: { nome: string; utile: number } | null;
  patrimonioPerGiro: number[];
  /** Tutte le domande ricevute, divise per argomento (comprese quelle senza punti). */
  argomenti: ArgomentoRisultato[];
  raffica: { domande: number; corrette: number };
  domandeInvestimento: { domande: number; corrette: number };
}

export interface RisultatoPedina {
  seatId: SeatId;
  position: number;
  score: number;
  netWorth: number;
  wealthPoints: number;
  answerPoints: number;
  correct: number;
  asked: number;
  details: DettagliRisultato;
}

export interface RisultatiPartita {
  pedine: RisultatoPedina[];
  risposte: AnswerRecord[];
  capitaleIniziale: number;
}

export function perArgomento(risposte: AnswerRecord[]): ArgomentoRisultato[] {
  const conti = new Map<Topic, ArgomentoRisultato>();
  for (const r of risposte) {
    const riga = conti.get(r.topic) ?? { topic: r.topic, domande: 0, corrette: 0 };
    riga.domande += 1;
    if (r.correct) riga.corrette += 1;
    conti.set(r.topic, riga);
  }
  return [...conti.values()].sort((a, b) => a.topic.localeCompare(b.topic));
}

export function risultatiDellaPartita(state: GameState, content: Content): RisultatiPartita {
  const pedine: RisultatoPedina[] = [];
  for (const riga of ranking(state, content)) {
    const seat = state.seats.find((s) => s.id === riga.seatId);
    if (!seat) continue;
    let migliore: DettagliRisultato['migliore'] = null;
    for (const [id, utile] of Object.entries(seat.profitByBusiness)) {
      if (utile <= 0 || (migliore && utile <= migliore.utile)) continue;
      migliore = { nome: content.businesses.find((b) => b.id === id)?.name ?? id, utile };
    }
    pedine.push({
      seatId: seat.id,
      position: riga.position,
      score: riga.total,
      netWorth: riga.netWorth,
      wealthPoints: riga.wealthPoints,
      answerPoints: riga.answerPoints,
      correct: seat.correct,
      asked: seat.asked,
      details: {
        colore: seat.color,
        contanti: seat.cash,
        prestiti: seat.debt,
        giri: seat.laps,
        attivita: seat.businesses.map((id) => content.businesses.find((b) => b.id === id)?.name ?? id),
        stipendi: seat.flows.stipendio,
        utile: seat.flows.utile,
        tasse: -seat.flows.tasse,
        interessi: -seat.flows.interessi,
        scontriniPagati: -seat.flows.scontrinoPagato,
        scontriniIncassati: seat.flows.scontrinoIncassato,
        investimenti: -seat.flows.investimento,
        prestitiPresi: seat.loansTaken,
        prestitiObbligati: seat.forcedLoans,
        migliore,
        patrimonioPerGiro: [...seat.netWorthByLap],
        argomenti: perArgomento(state.answers.filter((a) => a.seatId === seat.id)),
        raffica: { domande: seat.rapidAsked, corrette: seat.rapidCorrect },
        domandeInvestimento: { domande: seat.investAsked, corrette: seat.investCorrect },
      },
    });
  }
  return { pedine, risposte: state.answers, capitaleIniziale: state.rules.startingCash };
}
