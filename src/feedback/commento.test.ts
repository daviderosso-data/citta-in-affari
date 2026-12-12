import { describe, expect, it } from 'vitest';
import { regoleDefault, STIMA_TEMPI } from '../content';
import { ARGOMENTI, FRASI_COMMENTO, SOGLIE_COMMENTO } from '../content/commenti';
import { ranking, simulateGame } from '../game';
import { C } from '../game/testkit';
import { euro, numero } from '../lib/formato';
import { argomentoDebole, argomentoForte, commentoFinale as commentoVero, risultatiCommentati, risultatiDellaPartita } from './index';
import type { DettagliRisultato, RisultatoPedina } from './index';

// Gli importi usano uno spazio che non va a capo ("1.000 €"): nei confronti diventa uno spazio normale.
const commentoFinale = (...args: Parameters<typeof commentoVero>): string[] => commentoVero(...args).map((r) => r.replace(/\s/g, ' '));

const dettagli = (d: Partial<DettagliRisultato> = {}): DettagliRisultato => ({
  colore: 0,
  contanti: 4000,
  prestiti: 0,
  giri: 3,
  attivita: ['Bar'],
  stipendi: 3000,
  utile: 2400,
  tasse: 300,
  interessi: 0,
  scontriniPagati: 500,
  scontriniIncassati: 700,
  investimenti: 0,
  prestitiPresi: 0,
  prestitiObbligati: 0,
  migliore: { nome: 'Bar', utile: 2400 },
  patrimonioPerGiro: [10000, 11000, 12000, 13000],
  argomenti: [],
  raffica: { domande: 0, corrette: 0 },
  domandeInvestimento: { domande: 0, corrette: 0 },
  ...d,
});

const pedina = (r: Partial<RisultatoPedina> = {}, d: Partial<DettagliRisultato> = {}): RisultatoPedina => ({
  seatId: 'a',
  position: 2,
  score: 150,
  netWorth: 13000,
  wealthPoints: 130,
  answerPoints: 20,
  correct: 2,
  asked: 4,
  ...r,
  details: dettagli(d),
});

const contesto = (voce: 'tu' | 'voi' = 'tu', pedine = 6) => ({
  pedine,
  capitaleIniziale: 10000,
  soglie: SOGLIE_COMMENTO,
  frasi: FRASI_COMMENTO[voce],
  argomenti: ARGOMENTI,
  euro,
  numero,
});

describe('commento finale', () => {
  it('dice posizione, patrimonio, attività migliore e risposte', () => {
    const righe = commentoFinale(pedina(), contesto());
    expect(righe[0]).toBe('Sei sul podio: 2° posto con 150 punti.');
    expect(righe[1]).toBe('Il tuo patrimonio è cresciuto del 30%: da 10.000 € a 13.000 €.');
    expect(righe[2]).toBe("L'attività che ti ha reso di più: Bar, con 2.400 € di utile.");
    expect(righe[3]).toBe('Calcoli: 2 risposte giuste su 4.');
    expect(righe).toHaveLength(4);
  });

  it('a squadre parla al plurale', () => {
    const righe = commentoFinale(pedina({ position: 1 }), contesto('voi', 4));
    expect(righe[0]).toBe('Avete vinto la partita con 150 punti.');
    expect(righe[1]).toContain('Il vostro patrimonio');
  });

  it('con poche pedine non parla di podio', () => {
    expect(commentoFinale(pedina({ position: 3 }), contesto('tu', 3))[0]).toBe('Hai chiuso al 3° posto su 3, con 150 punti.');
  });

  it('sceglie una sola osservazione economica, la più importante', () => {
    const senza = commentoFinale(pedina({}, { attivita: [], migliore: null, prestitiObbligati: 2, interessi: 900 }), contesto());
    expect(senza[2]).toContain('Non hai comprato attività');
    const obbligato = commentoFinale(pedina({}, { prestitiObbligati: 2, interessi: 900 }), contesto());
    expect(obbligato[2]).toContain('2 volte sei rimasto senza contanti');
    const interessi = commentoFinale(pedina({}, { interessi: 900 }), contesto());
    expect(interessi[2]).toContain('Hai pagato 900 € di interessi');
    const pochi = commentoFinale(pedina({}, { interessi: 100 }), contesto());
    expect(pochi[2]).toContain('Bar');
    const presto = commentoFinale(pedina({}, { migliore: null, utile: 0 }), contesto());
    expect(presto[2]).toContain('non hanno ancora reso');
  });

  it('patrimonio sceso o rimasto uguale', () => {
    expect(commentoFinale(pedina({ netWorth: 8000 }), contesto())[1]).toBe('Il tuo patrimonio è sceso del 20%: da 10.000 € a 8.000 €.');
    expect(commentoFinale(pedina({ netWorth: 10200 }), contesto())[1]).toBe('Il tuo patrimonio è rimasto quasi uguale: 10.200 €.');
  });

  it('le tasse compaiono solo se hanno pesato', () => {
    expect(commentoFinale(pedina({}, { tasse: 400 }), contesto()).join(' ')).not.toContain('tasse');
    expect(commentoFinale(pedina({}, { tasse: 800 }), contesto()).join(' ')).toContain('Hai versato 800 € di tasse');
  });

  it('risposte: bene, da allenare, nessuna domanda', () => {
    expect(commentoFinale(pedina({ correct: 4, asked: 4 }), contesto()).join(' ')).toContain('molto bene, 4 risposte giuste su 4');
    expect(commentoFinale(pedina({ correct: 1, asked: 4 }), contesto()).join(' ')).toContain('Calcoli da allenare: 1 risposta giusta su 4');
    // Con poche domande niente giudizi: solo il conto.
    expect(commentoFinale(pedina({ correct: 0, asked: 1 }), contesto()).join(' ')).toContain('Calcoli: 0 risposte giuste su 1.');
    expect(commentoFinale(pedina({ correct: 2, asked: 2 }), contesto()).join(' ')).toContain('Calcoli: 2 risposte giuste su 2.');
    expect(commentoFinale(pedina({ correct: 0, asked: 0 }), contesto()).join(' ')).toContain('nessuna domanda');
  });

  it('nomina un argomento da ripassare, oppure un punto forte', () => {
    const argomenti = [
      { topic: 'sconti' as const, domande: 4, corrette: 1 },
      { topic: 'percentuali' as const, domande: 3, corrette: 3 },
      { topic: 'tasse' as const, domande: 1, corrette: 0 },
    ];
    expect(argomentoDebole(argomenti, SOGLIE_COMMENTO)?.topic).toBe('sconti');
    expect(argomentoForte(argomenti, SOGLIE_COMMENTO)?.topic).toBe('percentuali');
    expect(commentoFinale(pedina({}, { argomenti }), contesto()).at(-1)).toBe('Da ripassare: Sconti (1 su 4).');
    expect(commentoFinale(pedina({}, { argomenti: [argomenti[1]] }), contesto()).at(-1)).toBe('Punto forte: Percentuali.');
    // Una sola domanda non basta per dire che un argomento va ripassato.
    expect(argomentoDebole([argomenti[2]], SOGLIE_COMMENTO)).toBeNull();
  });

  it('non supera mai il numero massimo di frasi: se serve toglie le tasse', () => {
    const righe = commentoFinale(
      pedina({ correct: 1, asked: 4 }, { tasse: 900, argomenti: [{ topic: 'sconti', domande: 4, corrette: 1 }] }),
      contesto(),
    );
    expect(righe).toHaveLength(SOGLIE_COMMENTO.frasiMassime);
    expect(righe.join(' ')).not.toContain('tasse');
    expect(righe.at(-1)).toContain('Da ripassare');
  });
});

describe('risultati di una partita', () => {
  it('partite intere simulate: una riga per pedina, numeri coerenti, commenti leggibili', () => {
    for (const mode of ['squadre', 'individuale'] as const) {
      for (const seed of [5, 17, 41]) {
        const { state } = simulateGame({ rules: regoleDefault(mode), content: C, seats: mode === 'squadre' ? 4 : 8, seed, timing: STIMA_TEMPI[mode] });
        expect(state.phase).toBe('finita');
        const base = risultatiDellaPartita(state, C);
        const classifica = ranking(state, C);
        expect(base.pedine.map((p) => p.seatId)).toEqual(classifica.map((r) => r.seatId));
        for (const p of base.pedine) {
          const seat = state.seats.find((s) => s.id === p.seatId)!;
          expect(p.score).toBe(p.wealthPoints + p.answerPoints);
          expect(p.details.tasse).toBeGreaterThanOrEqual(0);
          expect(p.details.interessi).toBeGreaterThanOrEqual(0);
          expect(p.details.attivita).toHaveLength(seat.businesses.length);
          // Le domande per argomento sono tutte quelle ricevute: con punti, raffica e investimenti.
          const domande = p.details.argomenti.reduce((n, a) => n + a.domande, 0);
          expect(domande).toBe(seat.asked + seat.rapidAsked + seat.investAsked);
        }
        const commentati = risultatiCommentati(state, C, () => (mode === 'squadre' ? 'voi' : 'tu'));
        for (const p of commentati.pedine) {
          expect(p.comment.length).toBeGreaterThanOrEqual(3);
          expect(p.comment.length).toBeLessThanOrEqual(SOGLIE_COMMENTO.frasiMassime);
          for (const frase of p.comment) {
            expect(frase).not.toMatch(/undefined|NaN|null|\[object/);
            expect(frase.length).toBeLessThanOrEqual(150);
          }
        }
      }
    }
  });
});
