import { describe, expect, it } from 'vitest';
import { regoleDefault, STIMA_TEMPI } from '../content';
import { NASCOSTA, publicState, reduce, simulateGame } from './index';
import type { AskedQuestion, GameState } from './index';
import { C, newGame, rollTo, senzaAsta, tile } from './testkit';

/** Tutte le domande a cui in questo momento qualcuno può ancora rispondere. */
function domandeAperte(s: GameState): AskedQuestion[] {
  const aperte: AskedQuestion[] = [];
  for (const turn of Object.values(s.turns)) {
    const p = turn.pending;
    if (!p || !p.question) continue;
    if (p.kind === 'acquisto' ? s.phase === 'decisione' : p.stage !== 'fatto') aperte.push(p.question);
  }
  // Una domanda già chiusa, ma uguale a una ancora aperta di un'altra pedina, è "aperta" anche lei.
  const ids = new Set(aperte.map((q) => q.id));
  for (const turn of Object.values(s.turns)) {
    const p = turn.pending;
    if (p?.question && p.stage === 'fatto' && ids.has(p.question.id) && s.phase === 'decisione') aperte.push(p.question);
  }
  for (const inv of Object.values(s.investing)) if (inv.answer === null) aperte.push(inv.question);
  for (const lot of s.auction?.lots ?? []) if (lot.quiz?.question) aperte.push(lot.quiz.question);
  return aperte;
}

describe('vista pubblica dello stato', () => {
  it('non modifica lo stato vero e ne conserva la forma', () => {
    const s = newGame('individuale', 3);
    const copia = structuredClone(s);
    const p = publicState(s);
    expect(s).toEqual(copia);
    expect(Object.keys(p).sort()).toEqual(Object.keys(s).sort());
    expect(p.seats).toEqual(s.seats);
    expect(p.rules).toEqual(s.rules);
  });

  it('nasconde il generatore casuale e l\'ordine dei mazzi', () => {
    const p = publicState(newGame('individuale', 3));
    expect(p.rng).toBe(0);
    expect(p.decks).toEqual({ chance: [], supplier: [], events: [], rapid: [] });
  });

  it('la risposta giusta di un imprevisto si vede solo dopo aver risposto', () => {
    let s = newGame('individuale', 2);
    s = rollTo(s, { p1: tile('imprevisto') }, 1000);
    s = reduce(s, { type: 'ARRIVE', at: 2000 }, C);
    const vera = s.turns.p1.pending!.question!;
    const prima = publicState(s).turns.p1.pending!.question!;
    expect(prima.correct).toBe(NASCOSTA);
    expect(prima.explanation).toBe('');
    expect(prima.options).toEqual(vera.options);

    s = reduce(s, { type: 'ANSWER', at: 3000, seatId: 'p1', choice: vera.correct }, C);
    const turno = publicState(s).turns.p1;
    // Ha risposto: adesso vede la risposta giusta e la spiegazione.
    expect(turno.pending!.question!.correct).toBe(vera.correct);
    expect(turno.pending!.question!.explanation).toBe(vera.explanation);
  });

  it('stesso imprevisto a due pedine: chi ha già risposto non svela la risposta a chi deve ancora farlo', () => {
    let s = newGame('individuale', 2);
    s = rollTo(s, { p1: tile('imprevisto'), p2: tile('imprevisto') }, 1000);
    s = reduce(s, { type: 'ARRIVE', at: 2000 }, C);
    // Si forza la stessa domanda per tutte e due (succede quando il mazzo ricomincia).
    s = structuredClone(s);
    s.turns.p2.pending = structuredClone(s.turns.p1.pending);
    const giusta = s.turns.p1.pending!.question!.correct;
    s = reduce(s, { type: 'ANSWER', at: 3000, seatId: 'p1', choice: giusta }, C);
    expect(s.phase).toBe('decisione');
    const p = publicState(s);
    expect(p.turns.p1.pending!.stage).toBe('fatto');
    expect(p.turns.p1.pending!.question!.correct).toBe(NASCOSTA);
    expect(p.turns.p1.pending!.answer!.choice).toBeNull();
    expect(p.turns.p2.pending!.question!.correct).toBe(NASCOSTA);
  });

  it('domanda d\'acquisto contesa: finché si decide non si vede né la risposta giusta né quella degli altri', () => {
    let s = newGame('individuale', 2, senzaAsta('individuale'));
    const bar = tile('bar');
    s = rollTo(s, { p1: bar, p2: bar }, 1000);
    s = reduce(s, { type: 'ARRIVE', at: 2000 }, C);
    s = reduce(s, { type: 'BUY_DECISION', at: 3000, seatId: 'p1', buy: true }, C);
    s = reduce(s, { type: 'BUY_DECISION', at: 3000, seatId: 'p2', buy: true }, C);
    const giusta = s.turns.p1.pending!.question!.correct;
    s = reduce(s, { type: 'ANSWER', at: 4000, seatId: 'p1', choice: giusta }, C);
    expect(s.phase).toBe('decisione');

    const p = publicState(s);
    expect(p.turns.p1.pending!.stage).toBe('fatto');
    // Si sa che ha risposto, non che cosa ha scelto: senza la scelta, "giusto" non aiuta nessuno.
    expect(p.turns.p1.pending!.answer).toEqual({ choice: null, correct: true, ms: 1000 });
    expect(p.turns.p1.pending!.question!.correct).toBe(NASCOSTA);
    expect(p.turns.p2.pending!.question!.correct).toBe(NASCOSTA);
    expect(p.sharedQuestions).toEqual({});

    // Chiusa la decisione, tutto è pubblico.
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p2', choice: giusta }, C);
    expect(s.phase).not.toBe('decisione');
    expect(publicState(s).turns.p1.pending!.answer!.correct).toBe(true);
    expect(publicState(s).turns.p1.pending!.question!.correct).toBe(giusta);
  });

  it('busta chiusa: le offerte restano segrete finché le buste non si aprono', () => {
    let s = newGame('individuale', 3);
    s = rollTo(s, { p1: tile('bar') }, 1000);
    s = reduce(s, { type: 'ARRIVE', at: 2000 }, C);
    expect(s.phase).toBe('asta');
    const lotto = s.auction!.lots[0];
    s = reduce(s, { type: 'BID', at: 3000, seatId: 'p1', businessId: lotto.businessId, amount: lotto.base + 400 }, C);
    const p = publicState(s);
    expect(p.auction!.lots[0].bids).toEqual([]);
    expect(p.auction!.done).toEqual(['p1']);
    expect(JSON.stringify(p)).not.toContain(String(lotto.base + 400));

    s = reduce(s, { type: 'AUCTION_PASS', at: 4000, seatId: 'p2' }, C);
    s = reduce(s, { type: 'AUCTION_PASS', at: 4000, seatId: 'p3' }, C);
    expect(s.phase).toBe('raffica');
    const dopo = publicState(s).auction!.lots[0];
    expect(dopo.bids).toHaveLength(1);
    expect(dopo.leader).toBe('p1');
    // Il quiz a raffica è in corso: la domanda si vede, la risposta no.
    expect(dopo.quiz!.question!.correct).toBe(NASCOSTA);
  });

  it('in partite intere (entrambe le modalità, con e senza asta) nessuna risposta aperta trapela mai', () => {
    for (const mode of ['individuale', 'squadre'] as const) {
      for (const asta of [true, false]) {
        const base = regoleDefault(mode);
        const rules = asta ? base : { ...base, features: { ...base.features, auction: false, rapidQuiz: false } };
        for (const seed of [3, 11, 29]) {
          let controlli = 0;
          simulateGame({
            rules,
            content: C,
            seats: mode === 'squadre' ? 4 : 7,
            seed,
            timing: STIMA_TEMPI[mode],
            onStep: (stato) => {
              const p = publicState(stato);
              const testo = JSON.stringify(p);
              for (const q of domandeAperte(p)) {
                expect(q.correct).toBe(NASCOSTA);
                expect(q.explanation).toBe('');
              }
              for (const q of domandeAperte(stato)) {
                // (confronto con includes: se fallisce non stampa tutto lo stato)
                if (q.explanation.length > 20) expect(testo.includes(JSON.stringify(q.explanation).slice(1, -1)), q.id).toBe(false);
                controlli += 1;
              }
              if (p.auction?.kind === 'busta' && p.phase === 'asta') {
                expect(p.auction.lots.every((l) => l.bids.length === 0)).toBe(true);
              }
              expect(p.rng).toBe(0);
            },
          });
          expect(controlli).toBeGreaterThan(20);
        }
      }
    }
  }, 60_000);
});
