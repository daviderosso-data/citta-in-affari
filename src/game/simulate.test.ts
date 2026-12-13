import { describe, expect, it } from 'vitest';
import { MAZZO_GENERICO as C, MAX_PEDINE, STIMA_TEMPI, regoleDefault } from '../content';
import { checkInvariants } from './invariants';
import { ranking } from './scoring';
import { simulateGame } from './simulate';
import type { Mode, Rules } from './types';

/** Simula una partita controllando gli invarianti dopo OGNI azione. */
function partita(mode: Mode, seats: number, seed: number, over: Partial<Rules> = {}, bot: { skill?: number; buyProb?: number } = {}) {
  const problemi: string[] = [];
  const res = simulateGame({
    rules: { ...regoleDefault(mode), ...over },
    content: C,
    seats,
    seed,
    timing: STIMA_TEMPI[mode],
    ...bot,
    onStep: (state) => {
      if (problemi.length === 0) problemi.push(...checkInvariants(state, C));
    },
  });
  return { ...res, problemi };
}

describe('simulazione di partite complete con mosse casuali', () => {
  for (const mode of ['squadre', 'individuale'] as Mode[]) {
    it(`${mode}: non si blocca mai e i conti tornano sempre`, { timeout: 30_000 }, () => {
      for (let seats = 1; seats <= MAX_PEDINE[mode]; seats++) {
        for (let seed = 1; seed <= 25; seed++) {
          const res = partita(mode, seats, seed * 7919 + seats);
          expect(res.stuck, `bloccata: ${mode} ${seats} pedine seme ${seed}`).toBe(false);
          expect(res.problemi, `${mode} ${seats} pedine seme ${seed}`).toEqual([]);
          expect(res.state.phase).toBe('finita');
          const classifica = ranking(res.state, C);
          expect(classifica).toHaveLength(seats);
          expect(classifica[0].position).toBe(1);
        }
      }
    });

    it(`${mode}: regge anche i casi estremi`, { timeout: 30_000 }, () => {
      const casi: Array<[Partial<Rules>, { skill?: number; buyProb?: number }]> = [
        [{}, { skill: 0, buyProb: 1 }], // sbagliano sempre e comprano sempre
        [{}, { skill: 1, buyProb: 1 }], // rispondono sempre bene
        [{}, { skill: 0.5, buyProb: 0 }], // non comprano mai
        [{ purchaseQuestions: false }, {}],
        [{ startingCash: 1000, salary: 0 }, { buyProb: 1 }], // tutti poveri: prestiti obbligatori
        [{ decisionSeconds: 5 }, {}], // quasi tutti fuori tempo
        [{ features: { ...regoleDefault(mode).features, ownerPricing: false } }, {}], // solo investimenti
        [{ features: { ...regoleDefault(mode).features, investments: false } }, {}], // solo prezzi
        [{ priceLevels: 4, priceCustomersPct: 30, investWrongPct: 0 }, { skill: 0.2 }], // prezzi estremi
        [{ turnSeconds: 5 }, {}], // i dadi partono sempre da soli
        [{ turnSeconds: 0 }, {}], // nessun limite prima del lancio
        [{ chanceMalus: 4000, startingCash: 3000 }, { skill: 0 }], // penali pesanti: prestiti obbligatori
        [{ maxLaps: 1 }, {}],
        [{ maxMinutes: 3, maxLaps: 99 }, {}],
        [{ diceCount: mode === 'squadre' ? 1 : 2 }, {}],
        [{ taxRatePct: 50, loanRatePct: 40 }, { buyProb: 1 }],
        // Asta e quiz a raffica
        [{ features: { ...regoleDefault(mode).features, rapidQuiz: false } }, {}], // asta senza quiz
        [{ features: { ...regoleDefault(mode).features, auction: false, rapidQuiz: false } }, { buyProb: 1 }], // acquisto diretto
        [{ auctionBasePct: 100, auctionStep: 500 }, { buyProb: 1 }], // base al prezzo pieno
        [{ auctionBasePct: 10, rapidSeconds: 60, rapidMaxPct: 50 }, { skill: 0, buyProb: 1 }], // quiz lungo, sempre sbagliato
        [{ auctionSeconds: 2, rapidSeconds: 5 }, { skill: 1, buyProb: 1 }], // tempi strettissimi
        [{ startingCash: 2000, loanMax: 1000 }, { buyProb: 1 }], // quasi nessuno può offrire
      ];
      casi.forEach(([over, bot], i) => {
        for (let seed = 1; seed <= 8; seed++) {
          const res = partita(mode, MAX_PEDINE[mode], seed * 104729 + i, over, bot);
          expect(res.stuck, `caso ${i} seme ${seed}`).toBe(false);
          expect(res.problemi, `caso ${i} seme ${seed}`).toEqual([]);
        }
      });
    });
  }
});

describe('durata stimata con i parametri di default', () => {
  const PARTITE = 120;

  for (const mode of ['squadre', 'individuale'] as Mode[]) {
    it(`${mode} al completo: in media sotto i 45 minuti, quasi sempre sotto i 48, mai oltre i 52`, { timeout: 30_000 }, () => {
      const minuti: number[] = [];
      for (let seed = 1; seed <= PARTITE; seed++) {
        minuti.push(partita(mode, MAX_PEDINE[mode], seed * 31 + 5).minutes);
      }
      const media = minuti.reduce((a, b) => a + b, 0) / minuti.length;
      expect(media).toBeLessThan(45);
      // Il caso fa variare l'ultimo round: si guarda il 95% delle partite, più un tetto per le
      // rarissime più lunghe (il limite vero della lezione è 60 minuti).
      const ordinati = [...minuti].sort((a, b) => a - b);
      expect(ordinati[Math.floor(ordinati.length * 0.95)]).toBeLessThan(48);
      expect(Math.max(...minuti)).toBeLessThan(52);
      // Non deve nemmeno essere troppo corta: sotto i 20 minuti non è una lezione.
      expect(media).toBeGreaterThan(20);
    });

    it(`${mode}: anche senza limite di giri il timer chiude entro i 50 minuti`, { timeout: 30_000 }, () => {
      for (let seed = 1; seed <= 40; seed++) {
        const res = partita(mode, MAX_PEDINE[mode], seed * 13 + 1, { maxLaps: 999 });
        expect(res.state.endReason).toBe('tempo');
        expect(res.minutes).toBeGreaterThanOrEqual(regoleDefault(mode).maxMinutes);
        expect(res.minutes).toBeLessThan(50);
      }
    });
  }

  it('la partita non dura mai più di 60 minuti, nemmeno con una classe lenta', () => {
    // Tutti usano quasi tutto il tempo a disposizione per ogni decisione.
    for (const mode of ['squadre', 'individuale'] as Mode[]) {
      const rules = regoleDefault(mode);
      const lenti = {
        ...STIMA_TEMPI[mode],
        offerta: [rules.decisionSeconds * 0.4, rules.decisionSeconds * 0.5] as [number, number],
        domanda: [rules.decisionSeconds * 0.45, rules.decisionSeconds * 0.5] as [number, number],
        imprevisto: [rules.decisionSeconds * 0.9, rules.decisionSeconds * 1.2] as [number, number],
        banca: [rules.turnSeconds * 0.5, rules.turnSeconds] as [number, number],
        bancaPrimaDelLancio: 0.5,
        rilancio: [rules.auctionSeconds * 0.6, rules.auctionSeconds * 0.9] as [number, number],
        busta: [rules.auctionSeconds * 0.8, rules.auctionSeconds * 1.2] as [number, number],
        // Quasi tutti fanno gestione, e ci mettono tanto.
        gestione: 0.6,
        prezzo: [15, 30] as [number, number],
        investimento: [20, 35] as [number, number],
        riepilogo: 10,
        via: 60,
      };
      for (let seed = 1; seed <= 30; seed++) {
        const res = simulateGame({ rules, content: C, seats: MAX_PEDINE[mode], seed, timing: lenti });
        expect(res.stuck).toBe(false);
        expect(res.minutes).toBeLessThan(60);
      }
    }
  });
});
