// La parte dello stato che tutti possono vedere: è quella che l'host pubblica per i telefoni.
// Ha la stessa forma dello stato vero, così interfaccia e funzioni di calcolo sono le stesse,
// ma senza quello che permetterebbe di barare leggendo i dati:
//   - il generatore casuale e l'ordine dei mazzi (dadi e domande future);
//   - la risposta giusta e la spiegazione delle domande ancora aperte;
//   - le offerte in busta chiusa finché le buste non si aprono.

import type { AskedQuestion, GameState } from './types';

/** Valore di "correct" quando la risposta giusta non è (ancora) pubblica. */
export const NASCOSTA = -1;

function senzaRisposta(q: AskedQuestion): AskedQuestion {
  return { ...q, correct: NASCOSTA, explanation: '' };
}

export function publicState(state: GameState): GameState {
  const p = structuredClone(state);
  p.rng = 0;
  p.decks = { chance: [], supplier: [], events: [], rapid: [] };
  // Lo storico delle risposte serve solo ai risultati finali, che li calcola l'host.
  p.answers = [];
  // Le domande d'acquisto condivise stanno già dentro le decisioni di chi le ha ricevute.
  p.sharedQuestions = {};

  // Le domande a cui qualcuno può ancora rispondere. Due pedine possono avere la stessa domanda
  // (la stessa attività contesa, o lo stesso imprevisto pescato due volte): finché una delle due
  // è aperta, anche l'altra non mostra né la risposta giusta né quella scelta.
  const aperte = new Set<string>();
  if (p.phase === 'decisione') {
    for (const turn of Object.values(p.turns)) {
      const pending = turn.pending;
      if (pending?.question && pending.stage !== 'fatto') aperte.add(pending.question.id);
      // Chi ha scelto "Compra" ma non ha ancora la domanda la riceverà uguale a quella degli altri.
      if (pending?.kind === 'acquisto' && pending.stage === 'offerta') aperte.add(`acquisto/${pending.businessId}`);
    }
  }
  for (const turn of Object.values(p.turns)) {
    const pending = turn.pending;
    if (!pending?.question) continue;
    const contesa = pending.kind === 'acquisto' && p.phase === 'decisione';
    if (pending.stage !== 'fatto' || aperte.has(pending.question.id) || contesa) {
      pending.question = senzaRisposta(pending.question);
      if (pending.answer) pending.answer = { ...pending.answer, choice: null };
    }
  }

  for (const inv of Object.values(p.investing)) {
    if (inv.answer === null) inv.question = senzaRisposta(inv.question);
  }

  if (p.auction) {
    for (const lot of p.auction.lots) {
      if (p.auction.kind === 'busta' && p.phase === 'asta') lot.bids = [];
      if (lot.quiz?.question) lot.quiz.question = senzaRisposta(lot.quiz.question);
    }
  }
  return p;
}
