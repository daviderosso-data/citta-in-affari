import { describe, expect, it } from 'vitest';
import { checkInvariants } from './invariants';
import {
  activeEvent,
  auctionBase,
  breakEvenCustomers,
  businessById,
  businessFigures,
  effectiveReceipt,
  elapsedAt,
  investmentCost,
  minBid,
  priceSensitivityPct,
  rapidPrice,
  servicePriceAt,
  shopOf,
  reduce,
  rollWith,
  taxesOn,
  undecidedSeats,
} from './engine';
import { isUndoable, pushHistory, resumeSaved, undoLast } from './history';
import { netWorth, ranking, scoreOf } from './scoring';
import { C, give, lend, newGame, patch, rollTo, run, seat, senzaAsta, tile } from './testkit';
import type { Content, GameState, Outcome } from './types';

function outcomes(s: GameState, id: string): Outcome[] {
  return s.turns[id]?.outcomes ?? [];
}

function outcome<T extends Outcome['type']>(s: GameState, id: string, type: T): Extract<Outcome, { type: T }> | undefined {
  return outcomes(s, id).find((o) => o.type === type) as Extract<Outcome, { type: T }> | undefined;
}

/** Indice di una risposta sbagliata per la domanda aperta della pedina. */
function wrongChoice(s: GameState, id: string): number {
  const p = s.turns[id].pending;
  if (!p || !p.question) throw new Error('Nessuna domanda aperta');
  return (p.question.correct + 1) % p.question.options.length;
}

function rightChoice(s: GameState, id: string): number {
  const p = s.turns[id].pending;
  if (!p || !p.question) throw new Error('Nessuna domanda aperta');
  return p.question.correct;
}

function ok(s: GameState, content: Content = C): void {
  expect(checkInvariants(s, content)).toEqual([]);
}

describe('movimento', () => {
  it('sposta la pedina della somma dei dadi', () => {
    const s = rollWith(newGame('squadre', 2), C, { p1: [3, 4] }, 100);
    expect(seat(s, 'p1').position).toBe(7);
    expect(s.turns.p1).toMatchObject({ from: 0, to: 7, passedVia: false, dice: [3, 4] });
    expect(s.phase).toBe('movimento');
    ok(s);
  });

  it('fa il giro del tabellone e conta il passaggio dal Via', () => {
    const start = patch(newGame('squadre', 2), (s) => {
      s.seats[0].position = 22;
    });
    const s = rollWith(start, C, { p1: [2, 3] }, 100);
    expect(seat(s, 'p1').position).toBe(3);
    expect(s.turns.p1.passedVia).toBe(true);
    expect(seat(s, 'p1').laps).toBe(1);
    expect(seat(s, 'p1').cash).toBe(11000);
    ok(s);
  });

  it('fermarsi esattamente sul Via vale come un passaggio, una volta sola', () => {
    const start = patch(newGame('squadre', 2), (s) => {
      s.seats[0].position = 20;
    });
    const s = rollWith(start, C, { p1: [4] }, 100);
    expect(seat(s, 'p1').position).toBe(0);
    expect(seat(s, 'p1').laps).toBe(1);
    expect(seat(s, 'p1').cash).toBe(11000);
    expect(s.turns.p1.pending).toBeNull();
  });

  it('in Squadre gioca una pedina alla volta, in Individuale tutte insieme', () => {
    expect(newGame('squadre', 4).active).toEqual(['p1']);
    expect(newGame('individuale', 5).active).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });

  it('ROLL usa il numero di dadi delle regole e dà sempre valori da 1 a 6', () => {
    const due = reduce(newGame('squadre', 2), { type: 'ROLL', at: 10 }, C);
    expect(due.turns.p1.dice).toHaveLength(2);
    const uno = reduce(newGame('individuale', 9), { type: 'ROLL', at: 10 }, C);
    for (const id of uno.active) {
      expect(uno.turns[id].dice).toHaveLength(1);
      expect(uno.turns[id].dice[0]).toBeGreaterThanOrEqual(1);
      expect(uno.turns[id].dice[0]).toBeLessThanOrEqual(6);
    }
  });
});

describe('acquisto diretto di un\'attività (asta spenta)', () => {
  const arrivaSuEdicola = () =>
    run(rollTo(newGame('squadre', 2, senzaAsta('squadre')), { p1: tile('edicola') }, 100), [{ type: 'ARRIVE', at: 200 }]);

  it('offre la scheda e fa partire il timer', () => {
    const s = arrivaSuEdicola();
    expect(s.phase).toBe('decisione');
    expect(s.turns.p1.pending).toMatchObject({ kind: 'acquisto', businessId: 'edicola', stage: 'offerta' });
    expect(s.decisionDeadlineMs).toBe(200 + 45_000);
    expect(undecidedSeats(s)).toEqual(['p1']);
  });

  it('risposta corretta: sconto del 10%', () => {
    let s = reduce(arrivaSuEdicola(), { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true }, C);
    expect(s.turns.p1.pending).toMatchObject({ stage: 'domanda' });
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: rightChoice(s, 'p1') }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').businesses).toEqual(['edicola']);
    expect(seat(s, 'p1').cash).toBe(10000 - 2700);
    expect(outcome(s, 'p1', 'acquisto')).toMatchObject({ price: 2700, discount: 300 });
    expect(seat(s, 'p1').correct).toBe(1);
    ok(s);
  });

  it('risposta sbagliata: prezzo pieno', () => {
    let s = reduce(arrivaSuEdicola(), { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true }, C);
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    expect(seat(s, 'p1').businesses).toEqual(['edicola']);
    expect(seat(s, 'p1').cash).toBe(7000);
    expect(outcome(s, 'p1', 'acquisto')).toMatchObject({ price: 3000, discount: 0 });
    expect(seat(s, 'p1')).toMatchObject({ correct: 0, asked: 1 });
    ok(s);
  });

  it('con le domande disattivate si compra subito a prezzo pieno', () => {
    let s = rollTo(newGame('squadre', 2, senzaAsta('squadre', { purchaseQuestions: false })), { p1: tile('edicola') }, 100);
    s = run(s, [
      { type: 'ARRIVE', at: 200 },
      { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true },
    ]);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').cash).toBe(7000);
    expect(seat(s, 'p1').asked).toBe(0);
  });

  it('si può rinunciare', () => {
    const s = reduce(arrivaSuEdicola(), { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: false }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').businesses).toEqual([]);
    expect(seat(s, 'p1').cash).toBe(10000);
    expect(outcome(s, 'p1', 'rinuncia')).toBeDefined();
  });

  it('chi non ha i contanti per il prezzo pieno deve prima passare dalla banca', () => {
    let s = reduce(newGame('squadre', 2, senzaAsta('squadre')), { type: 'ADJUST_CASH', at: 10, seatId: 'p1', delta: -8000 }, C);
    s = run(rollTo(s, { p1: tile('edicola') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    // 2.000 € in cassa, l'edicola ne costa 3.000: l'offerta c'è, ma "Compra" non passa.
    expect(s.turns.p1.pending).toMatchObject({ kind: 'acquisto', stage: 'offerta' });
    expect(reduce(s, { type: 'BUY_DECISION', at: 300, seatId: 'p1', buy: true }, C)).toBe(s);
    s = run(s, [
      { type: 'BANK', at: 400, seatId: 'p1', amount: 1000 },
      { type: 'BUY_DECISION', at: 500, seatId: 'p1', buy: true },
    ]);
    expect(s.turns.p1.pending).toMatchObject({ stage: 'domanda' });
    s = reduce(s, { type: 'ANSWER', at: 600, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 0, debt: 1000, businesses: ['edicola'] });
    expect(outcomes(s, 'p1').map((o) => o.type)).toEqual(['banca', 'risposta', 'acquisto']);
    ok(s);
  });

  it('se nemmeno con un prestito si arriva al prezzo, non c\'è offerta', () => {
    let s = lend(newGame('squadre', 2, senzaAsta('squadre')), 'p1', 4000); // può chiedere ancora solo 1.000 €
    s = reduce(s, { type: 'ADJUST_CASH', at: 10, seatId: 'p1', delta: -13000 }, C);
    s = run(rollTo(s, { p1: tile('edicola') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    expect(s.phase).toBe('riepilogo');
    expect(outcome(s, 'p1', 'senzaContanti')).toBeDefined();
    expect(seat(s, 'p1').cash).toBe(1000);
  });

  it('chi non decide in tempo passa', () => {
    const s = reduce(arrivaSuEdicola(), { type: 'TIMEOUT', at: 45_200 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').businesses).toEqual([]);
  });

  it('tempo scaduto durante la domanda: niente acquisto, domanda contata come non risposta', () => {
    const s = run(arrivaSuEdicola(), [
      { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true },
      { type: 'TIMEOUT', at: 45_200 },
    ]);
    expect(seat(s, 'p1').businesses).toEqual([]);
    expect(seat(s, 'p1').cash).toBe(10000);
    expect(s.answers).toHaveLength(1);
    expect(s.answers[0]).toMatchObject({ answered: false, correct: false, source: 'acquisto' });
  });
});

describe('scontrino', () => {
  it('chi capita sull\'attività di un altro paga lo scontrino al proprietario', () => {
    const start = give(newGame('squadre', 2), 'p2', 'bar');
    const s = rollTo(start, { p1: tile('bar') }, 100);
    expect(seat(s, 'p1').cash).toBe(9700);
    expect(seat(s, 'p2').cash).toBe(10300);
    expect(outcome(s, 'p1', 'scontrino')).toMatchObject({ ownerId: 'p2', amount: 300 });
    expect(s.turns.p1.pending).toBeNull();
    ok(s);
  });

  it('sulla propria attività non si paga niente', () => {
    const s = rollTo(give(newGame('squadre', 2), 'p1', 'bar'), { p1: tile('bar') }, 100);
    expect(seat(s, 'p1').cash).toBe(10000);
    expect(outcome(s, 'p1', 'proprio')).toBeDefined();
  });

  it('evento "turisti": scontrini +20%', () => {
    const start = patch(give(newGame('squadre', 2), 'p2', 'bar'), (s) => {
      s.eventId = 'ev-turisti';
    });
    const s = rollTo(start, { p1: tile('bar') }, 100);
    expect(outcome(s, 'p1', 'scontrino')?.amount).toBe(360);
  });

  it('chi non può pagare riceve un prestito obbligatorio', () => {
    let s = give(newGame('squadre', 2), 'p2', 'bar');
    s = reduce(s, { type: 'ADJUST_CASH', at: 10, seatId: 'p1', delta: -9900 }, C);
    s = rollTo(s, { p1: tile('bar') }, 100);
    expect(seat(s, 'p1')).toMatchObject({ cash: 800, debt: 1000, forcedLoans: 1 });
    expect(outcome(s, 'p1', 'prestitoForzato')?.amount).toBe(1000);
    expect(seat(s, 'p2').cash).toBe(10300);
    ok(s);
  });
});

describe('passaggio dal Via', () => {
  const versoIlVia = (s: GameState) =>
    patch(s, (x) => {
      x.seats[0].position = 22;
    });

  it('stipendio, conto economico di ogni attività, tasse sull\'utile totale, interessi', () => {
    let s = lend(give(newGame('squadre', 2), 'p1', 'bar', 'edicola'), 'p1', 2000);
    s = rollWith(versoIlVia(s), C, { p1: [2] }, 100);
    const via = outcome(s, 'p1', 'via')?.breakdown;
    expect(via).toMatchObject({
      salary: 1000,
      totalRevenue: 5500,
      totalVariableCosts: 2200,
      totalFixedCosts: 1200,
      totalProfit: 2100,
      taxableProfit: 2100,
      taxes: 483, // primo scaglione: 23% di 2.100
      debt: 2000,
      loanRatePct: 10,
      interest: 200,
      net: 2417,
    });
    expect(via?.supplierDiscountPct).toBe(0);
    expect(via?.taxLines).toEqual([{ from: 0, to: 3000, ratePct: 23, base: 2100, tax: 483 }]);
    expect(via?.lines).toEqual([
      // bar: 800 clienti × 5 € = 4.000; costi variabili 800 × 2 € = 1.600; costi fissi 900
      { businessId: 'bar', customers: 800, servicePrice: 5, priceLevel: 0, variableCost: 2, revenue: 4000, variableCosts: 1600, fixedCosts: 900, profit: 1500 },
      // edicola: 300 × 5 € = 1.500; 300 × 2 € = 600; costi fissi 300
      { businessId: 'edicola', customers: 300, servicePrice: 5, priceLevel: 0, variableCost: 2, revenue: 1500, variableCosts: 600, fixedCosts: 300, profit: 600 },
    ]);
    expect(seat(s, 'p1').cash).toBe(12000 + 2417);
    expect(seat(s, 'p1').flows).toMatchObject({ stipendio: 1000, utile: 2100, tasse: -483, interessi: -200 });
    expect(seat(s, 'p1').profitByBusiness).toEqual({ bar: 1500, edicola: 600 });
    ok(s);
  });

  it('con una perdita le tasse sono zero', () => {
    const inPerdita: Content = {
      ...C,
      businesses: C.businesses.map((b) => (b.id === 'edicola' ? { ...b, fixedCosts: 2000 } : b)),
    };
    let s = give(newGame('squadre', 2, {}, inPerdita), 'p1', 'edicola');
    s = rollWith(versoIlVia(s), inPerdita, { p1: [2] }, 100);
    const via = outcome(s, 'p1', 'via')?.breakdown;
    // 1.500 - 600 - 2.000 = -1.100: la perdita si paga, le tasse no.
    expect(via).toMatchObject({ totalProfit: -1100, taxableProfit: 0, taxLines: [], taxes: 0, net: -100 });
    expect(seat(s, 'p1').cash).toBe(9900);
  });

  it('la perdita di un\'attività riduce l\'utile su cui si pagano le tasse', () => {
    const inPerdita: Content = {
      ...C,
      businesses: C.businesses.map((b) => (b.id === 'edicola' ? { ...b, fixedCosts: 2000 } : b)),
    };
    let s = give(newGame('squadre', 2, {}, inPerdita), 'p1', 'edicola', 'bar');
    s = rollWith(versoIlVia(s), inPerdita, { p1: [2] }, 100);
    // bar +1.500, edicola -1.100: utile totale 400, tasse 23% = 92
    expect(outcome(s, 'p1', 'via')?.breakdown).toMatchObject({ totalProfit: 400, taxableProfit: 400, taxes: 92 });
    ok(s, inPerdita);
  });

  it('tasse progressive: ogni scaglione paga la sua aliquota solo sulla sua parte', () => {
    const s = newGame('squadre', 2);
    expect(taxesOn(s, C, 3000)).toEqual({ lines: [{ from: 0, to: 3000, ratePct: 23, base: 3000, tax: 690 }], taxes: 690 });
    expect(taxesOn(s, C, 5000)).toEqual({
      lines: [
        { from: 0, to: 3000, ratePct: 23, base: 3000, tax: 690 },
        { from: 3000, to: 6000, ratePct: 33, base: 2000, tax: 660 },
      ],
      taxes: 1350,
    });
    // 690 + 990 + 43% di 4.000 = 1.720
    expect(taxesOn(s, C, 10000).taxes).toBe(3400);
    expect(taxesOn(s, C, 10000).lines[2]).toEqual({ from: 6000, to: null, ratePct: 43, base: 4000, tax: 1720 });
    expect(taxesOn(s, C, 0)).toEqual({ lines: [], taxes: 0 });
    expect(taxesOn(s, C, -500)).toEqual({ lines: [], taxes: 0 });
  });

  it('chi guadagna di più paga una percentuale più alta, ma non perde mai soldi guadagnando di più', () => {
    const s = newGame('squadre', 2);
    let prima = 0;
    for (let utile = 500; utile <= 12000; utile += 500) {
      const netto = utile - taxesOn(s, C, utile).taxes;
      expect(netto).toBeGreaterThan(prima);
      prima = netto;
    }
  });

  it('con le tasse progressive spente si usa l\'aliquota unica', () => {
    const regole = newGame('squadre', 2).rules;
    const s = newGame('squadre', 2, { features: { ...regole.features, progressiveTax: false } });
    expect(taxesOn(s, C, 10000)).toEqual({ lines: [{ from: 0, to: null, ratePct: 20, base: 10000, tax: 2000 }], taxes: 2000 });
  });

  it('punto di pareggio: costi fissi ÷ margine per cliente', () => {
    const bar = businessFigures(newGame('squadre', 2), C, businessById(C, 'bar'));
    // 900 ÷ (5 - 2) = 300 clienti
    expect(breakEvenCustomers(bar)).toBe(300);
    expect(breakEvenCustomers({ servicePrice: 4, variableCost: 4, fixedCosts: 100 })).toBeNull();
  });

  it('evento "inflazione": costi fissi +5%', () => {
    let s = patch(give(newGame('squadre', 2), 'p1', 'bar'), (x) => {
      x.eventId = 'ev-inflazione';
    });
    s = rollWith(versoIlVia(s), C, { p1: [2] }, 100);
    const via = outcome(s, 'p1', 'via')?.breakdown;
    expect(via?.lines[0]).toMatchObject({ revenue: 4000, variableCosts: 1600, fixedCosts: 945, profit: 1455 });
    expect(via?.taxes).toBe(335); // 23% di 1.455 = 334,65
  });

  it('evento "rincaro delle materie prime": costi variabili +10%', () => {
    let s = patch(give(newGame('squadre', 2), 'p1', 'bar'), (x) => {
      x.eventId = 'ev-materie-prime';
    });
    s = rollWith(versoIlVia(s), C, { p1: [2] }, 100);
    expect(outcome(s, 'p1', 'via')?.breakdown.lines[0]).toMatchObject({ revenue: 4000, variableCosts: 1760, profit: 1340 });
  });

  it('evento "nuova catena": i bar perdono il 10% dei clienti (meno incasso e meno costi variabili)', () => {
    let s = patch(give(newGame('squadre', 2), 'p1', 'bar', 'edicola'), (x) => {
      x.eventId = 'ev-nuova-catena';
    });
    s = rollWith(versoIlVia(s), C, { p1: [2] }, 100);
    const lines = outcome(s, 'p1', 'via')?.breakdown.lines;
    expect(lines?.[0]).toMatchObject({ businessId: 'bar', customers: 720, revenue: 3600, variableCosts: 1440, profit: 1260 });
    expect(lines?.[1]).toMatchObject({ businessId: 'edicola', revenue: 1500, profit: 600 });
  });

  it('eventi su tasse e interessi cambiano le aliquote', () => {
    const base = lend(give(newGame('squadre', 2), 'p1', 'bar'), 'p1', 2000);
    const sgravio = rollWith(
      versoIlVia(
        patch(base, (x) => {
          x.eventId = 'ev-sgravio-fiscale';
        }),
      ),
      C,
      { p1: [2] },
      100,
    );
    // utile del bar 1.500: l'aliquota del primo scaglione scende dal 23% al 18%
    expect(outcome(sgravio, 'p1', 'via')?.breakdown).toMatchObject({ taxLines: [{ ratePct: 18, base: 1500, tax: 270 }], taxes: 270 });
    const tassi = rollWith(
      versoIlVia(
        patch(base, (x) => {
          x.eventId = 'ev-tassi-in-salita';
        }),
      ),
      C,
      { p1: [2] },
      100,
    );
    expect(outcome(tassi, 'p1', 'via')?.breakdown).toMatchObject({ loanRatePct: 15, interest: 300 });
  });

  it('se gli interessi mandano in rosso scatta il prestito obbligatorio', () => {
    let s = lend(newGame('squadre', 2, { salary: 0 }), 'p1', 5000);
    s = reduce(s, { type: 'ADJUST_CASH', at: 10, seatId: 'p1', delta: -14900 }, C);
    expect(seat(s, 'p1').cash).toBe(100);
    s = rollWith(versoIlVia(s), C, { p1: [2] }, 100);
    // interessi 500 € con 100 € in cassa: -400 €, quindi prestito di 1.000 €
    expect(seat(s, 'p1')).toMatchObject({ cash: 600, debt: 6000, forcedLoans: 1 });
    ok(s);
  });

  it('registra il patrimonio netto a ogni giro', () => {
    const s = rollWith(versoIlVia(newGame('squadre', 2)), C, { p1: [2] }, 100);
    expect(seat(s, 'p1').netWorthByLap).toEqual([10000, 11000]);
  });
});

describe('banca: sempre aperta nel proprio turno', () => {
  it('prestito a tagli da 1.000 € prima del lancio; finisce nel riepilogo del turno', () => {
    let s = reduce(newGame('squadre', 2), { type: 'BANK', at: 1000, seatId: 'p1', amount: 3000 }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 13000, debt: 3000, loansTaken: 3000 });
    expect(s.phase).toBe('lancio');
    ok(s);
    s = rollTo(s, { p1: tile('sosta') }, 2000);
    expect(outcomes(s, 'p1')).toEqual([{ type: 'banca', amount: 3000 }, { type: 'sosta' }]);
    expect(s.preRoll).toEqual({});
  });

  it('rifiuta importi oltre il massimo, non a tagli interi o nulli', () => {
    const s = newGame('squadre', 2);
    expect(reduce(s, { type: 'BANK', at: 1000, seatId: 'p1', amount: 6000 }, C)).toBe(s);
    expect(reduce(s, { type: 'BANK', at: 1000, seatId: 'p1', amount: 1500 }, C)).toBe(s);
    expect(reduce(s, { type: 'BANK', at: 1000, seatId: 'p1', amount: 0 }, C)).toBe(s);
    const giaIndebitato = lend(newGame('squadre', 2), 'p1', 4000);
    expect(reduce(giaIndebitato, { type: 'BANK', at: 1000, seatId: 'p1', amount: 2000 }, C)).toBe(giaIndebitato);
  });

  it('rimborso, mai più del debito', () => {
    const start = lend(newGame('squadre', 2), 'p1', 3000);
    expect(reduce(start, { type: 'BANK', at: 1000, seatId: 'p1', amount: -4000 }, C)).toBe(start);
    const s = reduce(start, { type: 'BANK', at: 1000, seatId: 'p1', amount: -2000 }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 11000, debt: 1000 });
    ok(s);
  });

  it('solo chi è di turno, e non durante il movimento o il riepilogo', () => {
    const lancio = newGame('squadre', 2);
    expect(reduce(lancio, { type: 'BANK', at: 10, seatId: 'p2', amount: 1000 }, C)).toBe(lancio);
    const movimento = rollTo(lancio, { p1: tile('sosta') }, 100);
    expect(reduce(movimento, { type: 'BANK', at: 150, seatId: 'p1', amount: 1000 }, C)).toBe(movimento);
    const riepilogo = reduce(movimento, { type: 'ARRIVE', at: 200 }, C);
    expect(riepilogo.phase).toBe('riepilogo');
    expect(reduce(riepilogo, { type: 'BANK', at: 300, seatId: 'p1', amount: 1000 }, C)).toBe(riepilogo);
  });

  it('durante una decisione la banca non chiude la decisione', () => {
    let s = run(rollTo(newGame('squadre', 2), { p1: tile('fornitore') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    s = reduce(s, { type: 'BANK', at: 300, seatId: 'p1', amount: 2000 }, C);
    expect(s.phase).toBe('decisione');
    expect(seat(s, 'p1')).toMatchObject({ cash: 12000, debt: 2000 });
    expect(outcome(s, 'p1', 'banca')).toEqual({ type: 'banca', amount: 2000 });
    ok(s);
  });
});

describe('tempo massimo prima del lancio', () => {
  it('allo scadere i dadi partono da soli', () => {
    const start = newGame('squadre', 2);
    expect(start.turnDeadlineMs).toBe(60_000);
    // Prima dello scadere il TIMEOUT non fa niente.
    expect(reduce(start, { type: 'TIMEOUT', at: 59_000 }, C)).toBe(start);
    const s = reduce(start, { type: 'TIMEOUT', at: 60_000 }, C);
    expect(s.phase).toBe('movimento');
    expect(s.turns.p1.auto).toBe(true);
    expect(s.turns.p1.dice).toHaveLength(2);
    expect(s.turnDeadlineMs).toBeNull();
    ok(s);
  });

  it('un lancio normale non è segnato come automatico', () => {
    const s = reduce(newGame('squadre', 2), { type: 'ROLL', at: 5000 }, C);
    expect(s.turns.p1.auto).toBe(false);
  });

  it('a ogni turno il tempo riparte; in pausa non scorre', () => {
    let s = run(rollTo(newGame('squadre', 2), { p1: tile('sosta') }, 10_000), [
      { type: 'ARRIVE', at: 12_000 },
      { type: 'NEXT', at: 15_000 },
    ]);
    expect(s.active).toEqual(['p2']);
    expect(s.turnDeadlineMs).toBe(15_000 + 60_000);
    s = run(s, [
      { type: 'PAUSE', at: 20_000 },
      { type: 'RESUME', at: 200_000 },
    ]);
    // Sono passati 5 secondi di gioco, non 185: il tempo non è ancora scaduto.
    const fermo = reduce(s, { type: 'TIMEOUT', at: 210_000 }, C);
    expect(fermo).toBe(s);
    expect(reduce(s, { type: 'TIMEOUT', at: 255_000 }, C).phase).toBe('movimento');
  });

  it('con turnSeconds = 0 non c\'è limite', () => {
    const s = newGame('squadre', 2, { turnSeconds: 0 });
    expect(s.turnDeadlineMs).toBeNull();
    expect(reduce(s, { type: 'TIMEOUT', at: 999_000 }, C)).toBe(s);
  });
});

describe('imprevisto: domanda difficile con premio o penale', () => {
  const sullImprevisto = (s: GameState = newGame('squadre', 2)) =>
    run(rollTo(s, { p1: tile('imprevisto') }, 100), [{ type: 'ARRIVE', at: 200 }]);

  it('risposta corretta: premio in contanti', () => {
    let s = sullImprevisto();
    expect(s.turns.p1.pending).toMatchObject({ kind: 'domanda', source: 'imprevisto' });
    s = reduce(s, { type: 'ANSWER', at: 8200, seatId: 'p1', choice: rightChoice(s, 'p1') }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 10500, correct: 1, asked: 1 });
    expect(seat(s, 'p1').flows.imprevisto).toBe(500);
    expect(s.answers[0]).toMatchObject({ seatId: 'p1', source: 'imprevisto', correct: true, answered: true, ms: 8000 });
    expect(outcome(s, 'p1', 'risposta')).toMatchObject({ correct: true, prize: 500, supplierPct: 0 });
    expect(s.phase).toBe('riepilogo');
    ok(s);
  });

  it('risposta sbagliata: penale', () => {
    let s = sullImprevisto();
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 9700, correct: 0, asked: 1 });
    expect(outcome(s, 'p1', 'risposta')).toMatchObject({ correct: false, answered: true, prize: -300 });
    ok(s);
  });

  it('tempo scaduto: penale come per la risposta sbagliata', () => {
    const s = reduce(sullImprevisto(), { type: 'TIMEOUT', at: 45_200 }, C);
    expect(seat(s, 'p1').cash).toBe(9700);
    expect(outcome(s, 'p1', 'risposta')).toMatchObject({ answered: false, correct: false, prize: -300 });
    ok(s);
  });

  it('se la penale manda in rosso scatta il prestito obbligatorio', () => {
    let s = reduce(newGame('squadre', 2), { type: 'ADJUST_CASH', at: 10, seatId: 'p1', delta: -9900 }, C);
    s = sullImprevisto(s);
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 800, debt: 1000, forcedLoans: 1 });
    ok(s);
  });

  it('le opzioni mescolate contengono ancora la risposta giusta al posto giusto', () => {
    const s = sullImprevisto();
    const p = s.turns.p1.pending;
    if (!p || p.kind !== 'domanda') throw new Error('domanda attesa');
    const originale = C.chanceQuestions.find((q) => q.id === p.question.id)!;
    expect(p.question.options[p.question.correct]).toBe(originale.options[originale.correct]);
    expect([...p.question.options].sort()).toEqual([...originale.options].sort());
  });
});

describe('fornitore: sconto sui costi variabili', () => {
  const dalFornitore = (s: GameState) => run(rollTo(s, { p1: tile('fornitore') }, 100), [{ type: 'ARRIVE', at: 200 }]);
  const scontoInPalio = (s: GameState) => {
    const p = s.turns.p1.pending;
    if (!p || p.kind !== 'domanda') throw new Error('domanda attesa');
    return p.supplierPct;
  };

  it('risposta corretta: nessun premio in contanti, ma sconto del 10, 20 o 30% fino al prossimo Via', () => {
    let s = dalFornitore(give(newGame('squadre', 2), 'p1', 'bar'));
    const sconto = scontoInPalio(s);
    expect([10, 20, 30]).toContain(sconto);
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: rightChoice(s, 'p1') }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 10000, correct: 1, supplierDiscountPct: sconto });
    expect(outcome(s, 'p1', 'risposta')).toMatchObject({ source: 'fornitore', correct: true, prize: 0, supplierPct: sconto });
    ok(s);
  });

  it('risposta sbagliata: nessun effetto', () => {
    let s = dalFornitore(newGame('squadre', 2));
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    expect(seat(s, 'p1')).toMatchObject({ cash: 10000, correct: 0, asked: 1, supplierDiscountPct: 0 });
    expect(s.answers[0]).toMatchObject({ source: 'fornitore', correct: false });
  });

  it('lo sconto non si somma: resta il migliore', () => {
    let s = dalFornitore(patch(newGame('squadre', 2), (x) => { x.seats[0].supplierDiscountPct = 30; }));
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: rightChoice(s, 'p1') }, C);
    expect(seat(s, 'p1').supplierDiscountPct).toBe(30);
  });

  it('al Via lo sconto abbassa i costi variabili di tutte le attività, poi si azzera', () => {
    let s = patch(give(newGame('squadre', 2), 'p1', 'bar', 'edicola'), (x) => {
      x.seats[0].supplierDiscountPct = 20;
      x.seats[0].position = 22;
    });
    s = rollWith(s, C, { p1: [2] }, 100);
    const via = outcome(s, 'p1', 'via')!.breakdown;
    // bar: 1.600 - 20% = 1.280; edicola: 600 - 20% = 480
    expect(via.supplierDiscountPct).toBe(20);
    expect(via.lines.map((l) => l.variableCosts)).toEqual([1280, 480]);
    expect(via.totalProfit).toBe(2100 + 320 + 120);
    expect(seat(s, 'p1').supplierDiscountPct).toBe(0);
    ok(s);
  });

  it('lo sconto è di chi l\'ha ottenuto: le altre squadre pagano il prezzo pieno', () => {
    const s = patch(newGame('squadre', 2), (x) => { x.seats[0].supplierDiscountPct = 30; });
    const bar = businessById(C, 'bar');
    expect(businessFigures(s, C, bar, seat(s, 'p1').supplierDiscountPct).variableCosts).toBe(1120);
    expect(businessFigures(s, C, bar, seat(s, 'p2').supplierDiscountPct).variableCosts).toBe(1600);
  });

  it('evento e fornitore insieme: le percentuali si sommano (+10% e -30% = -20%)', () => {
    const s = patch(newGame('squadre', 2), (x) => { x.eventId = 'ev-materie-prime'; });
    expect(businessFigures(s, C, businessById(C, 'bar'), 30).variableCosts).toBe(1280);
  });
});

describe('turni simultanei senza asta: conflitti sulla stessa attività', () => {
  /** p1 e p2 arrivano insieme sull'edicola, p3 sulla sosta. */
  const contesa = (over = {}) =>
    run(rollTo(newGame('individuale', 3, senzaAsta('individuale', over)), { p1: tile('edicola'), p2: tile('edicola') }, 100), [
      { type: 'ARRIVE', at: 200 },
    ]);

  const entrambiComprano = (s: GameState) =>
    run(s, [
      { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true },
      { type: 'BUY_DECISION', at: 1200, seatId: 'p2', buy: true },
    ]);

  it('i contendenti ricevono la stessa domanda', () => {
    const s = entrambiComprano(contesa());
    const q1 = s.turns.p1.pending;
    const q2 = s.turns.p2.pending;
    if (q1?.kind !== 'acquisto' || q2?.kind !== 'acquisto') throw new Error('acquisto atteso');
    expect(q1.question).toEqual(q2.question);
    expect(undecidedSeats(s)).toEqual(['p1', 'p2']);
  });

  it('entrambi corretti: vince il più veloce a rispondere', () => {
    let s = entrambiComprano(contesa());
    // p1 impiega 8.000 ms (dalle 1.000), p2 impiega 4.800 ms (dalle 1.200)
    s = reduce(s, { type: 'ANSWER', at: 6000, seatId: 'p2', choice: rightChoice(s, 'p2') }, C);
    expect(s.phase).toBe('decisione');
    s = reduce(s, { type: 'ANSWER', at: 9000, seatId: 'p1', choice: rightChoice(s, 'p1') }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p2').businesses).toEqual(['edicola']);
    expect(seat(s, 'p2').cash).toBe(7300);
    expect(seat(s, 'p1').businesses).toEqual([]);
    expect(seat(s, 'p1').cash).toBe(10000);
    expect(outcome(s, 'p1', 'contesaPersa')).toMatchObject({ winnerId: 'p2' });
    // la risposta corretta conta comunque per il punteggio di chi ha perso la contesa
    expect(seat(s, 'p1').correct).toBe(1);
    ok(s);
  });

  it('uno solo corretto: vince lui anche se è più lento', () => {
    let s = entrambiComprano(contesa());
    s = reduce(s, { type: 'ANSWER', at: 2000, seatId: 'p2', choice: wrongChoice(s, 'p2') }, C);
    s = reduce(s, { type: 'ANSWER', at: 20000, seatId: 'p1', choice: rightChoice(s, 'p1') }, C);
    expect(seat(s, 'p1').businesses).toEqual(['edicola']);
    expect(seat(s, 'p1').cash).toBe(7300);
    expect(outcome(s, 'p2', 'contesaPersa')).toMatchObject({ winnerId: 'p1' });
  });

  it('tutti sbagliano: l\'attività resta libera', () => {
    let s = entrambiComprano(contesa());
    s = reduce(s, { type: 'ANSWER', at: 2000, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    s = reduce(s, { type: 'ANSWER', at: 3000, seatId: 'p2', choice: wrongChoice(s, 'p2') }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').businesses).toEqual([]);
    expect(seat(s, 'p2').businesses).toEqual([]);
    expect(seat(s, 'p1').cash).toBe(10000);
    expect(outcome(s, 'p1', 'contesaPersa')).toMatchObject({ winnerId: null });
    ok(s);
  });

  it('se l\'altro rinuncia, chi resta compra anche sbagliando (a prezzo pieno)', () => {
    let s = run(contesa(), [
      { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true },
      { type: 'BUY_DECISION', at: 1200, seatId: 'p2', buy: false },
    ]);
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p1', choice: wrongChoice(s, 'p1') }, C);
    expect(seat(s, 'p1').businesses).toEqual(['edicola']);
    expect(seat(s, 'p1').cash).toBe(7000);
  });

  it('domande disattivate: vince chi tocca "Compra" per primo', () => {
    const s = run(contesa({ purchaseQuestions: false }), [
      { type: 'BUY_DECISION', at: 800, seatId: 'p2', buy: true },
      { type: 'BUY_DECISION', at: 1000, seatId: 'p1', buy: true },
    ]);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p2').businesses).toEqual(['edicola']);
    expect(seat(s, 'p1').businesses).toEqual([]);
    expect(outcome(s, 'p1', 'contesaPersa')).toMatchObject({ winnerId: 'p2' });
  });

  it('il round aspetta tutti; allo scadere chi manca passa', () => {
    let s = entrambiComprano(contesa());
    s = reduce(s, { type: 'ANSWER', at: 6000, seatId: 'p2', choice: rightChoice(s, 'p2') }, C);
    expect(undecidedSeats(s)).toEqual(['p1']);
    s = reduce(s, { type: 'TIMEOUT', at: 30_200 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p2').businesses).toEqual(['edicola']);
    expect(seat(s, 'p1').asked).toBe(1);
  });

  it('nello stesso round ognuno risolve la propria casella', () => {
    const start = give(newGame('individuale', 3, senzaAsta('individuale')), 'p3', 'bar');
    let s = rollTo(start, { p1: tile('bar'), p2: tile('fornitore'), p3: tile('imprevisto') }, 100);
    expect(seat(s, 'p1').cash).toBe(9700);
    expect(seat(s, 'p3').cash).toBe(10300);
    s = reduce(s, { type: 'ARRIVE', at: 200 }, C);
    expect(undecidedSeats(s)).toEqual(['p2', 'p3']);
    // Ognuno può passare dalla banca mentre decide, senza chiudere la propria decisione.
    s = reduce(s, { type: 'BANK', at: 3000, seatId: 'p2', amount: 1000 }, C);
    expect(undecidedSeats(s)).toEqual(['p2', 'p3']);
    s = reduce(s, { type: 'ANSWER', at: 3500, seatId: 'p2', choice: wrongChoice(s, 'p2') }, C);
    s = reduce(s, { type: 'ANSWER', at: 4000, seatId: 'p3', choice: rightChoice(s, 'p3') }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p3').cash).toBe(10800);
    ok(s);
  });
});

// ───────────────────────── Asta e quiz a raffica (tappa b4) ─────────────────────────

const lotto = (s: GameState, i = 0) => s.auction!.lots[i];
const quizDi = (s: GameState, id: string) => s.auction!.lots.find((l) => l.quiz?.seatId === id)!.quiz!;

/** Risponde al quiz a raffica di una pedina, bene o male. */
function raffica(s: GameState, id: string, giusta: boolean, at: number): GameState {
  const q = quizDi(s, id).question!;
  const choice = giusta ? q.correct : (q.correct + 1) % q.options.length;
  return reduce(s, { type: 'RAPID_ANSWER', at, seatId: id, choice }, C);
}

describe('asta al rialzo (Squadre)', () => {
  const soloAsta = { features: { ...newGame('squadre', 1).rules.features, rapidQuiz: false } };
  /** p1 arriva sul bar (listino 6.000 €): l'asta è aperta a tutte le squadre. */
  const asta = (over: Partial<GameState['rules']> = {}, seats = 3) =>
    run(rollTo(newGame('squadre', seats, over), { p1: tile('bar') }, 100), [{ type: 'ARRIVE', at: 200 }]);
  const offre = (s: GameState, seatId: string, amount: number, at: number) =>
    reduce(s, { type: 'BID', at, seatId, businessId: 'bar', amount }, C);

  it('chi arriva su un\'attività libera non la compra: parte l\'asta, da metà del prezzo di listino', () => {
    const s = asta();
    expect(s.phase).toBe('asta');
    expect(s.turns.p1.pending).toBeNull();
    expect(outcome(s, 'p1', 'asta')).toMatchObject({ businessId: 'bar' });
    // Per la prima offerta c'è il tempo di una decisione: bisogna leggere la scheda.
    expect(s.auction).toMatchObject({ kind: 'rialzo', deadlineMs: 200 + 45_000 });
    expect(lotto(s)).toMatchObject({ businessId: 'bar', base: 3000, leader: null, result: null });
    ok(s);
  });

  it('la base è arrotondata al taglio dei rilanci', () => {
    const rules = newGame('squadre', 1).rules;
    expect(auctionBase(rules, businessById(C, 'bar'))).toBe(3000);
    expect(auctionBase(rules, businessById(C, 'pasticceria'))).toBe(2800); // metà di 5.400 è 2.700
    expect(auctionBase({ ...rules, auctionBasePct: 100 }, businessById(C, 'palestra'))).toBe(9000);
  });

  it('partecipano tutte le squadre; ogni rilancio fa ripartire il tempo', () => {
    let s = offre(asta(), 'p2', 3000, 2000);
    expect(lotto(s)).toMatchObject({ leader: 'p2', amount: 3000 });
    expect(s.auction!.deadlineMs).toBe(10_000);
    s = offre(s, 'p3', 3200, 5000);
    expect(lotto(s)).toMatchObject({ leader: 'p3', amount: 3200 });
    expect(s.auction!.deadlineMs).toBe(13_000);
    // Il vecchio conto alla rovescia non vale più: il tempo scaduto conta solo alla nuova scadenza.
    expect(reduce(s, { type: 'TIMEOUT', at: 10_000 }, C)).toBe(s);
    expect(minBid(s.rules, lotto(s))).toBe(3400);
    ok(s);
  });

  it('rifiuta le offerte non valide', () => {
    let s = asta();
    expect(offre(s, 'p2', 2800, 1000)).toBe(s); // sotto la base
    expect(offre(s, 'p2', 3100, 1000)).toBe(s); // fuori taglio
    expect(offre(s, 'p2', 15_200, 1000)).toBe(s); // più di contanti + prestito possibile
    expect(offre(s, 'p9', 3000, 1000)).toBe(s); // squadra inesistente
    expect(reduce(s, { type: 'BID', at: 1000, seatId: 'p2', businessId: 'pizzeria', amount: 3800 }, C)).toBe(s);
    expect(reduce(s, { type: 'AUCTION_PASS', at: 1000, seatId: 'p2' }, C)).toBe(s); // la rinuncia è solo per la busta chiusa
    s = offre(s, 'p2', 3000, 1000);
    expect(offre(s, 'p2', 3200, 2000)).toBe(s); // non ci si rilancia da soli
    expect(offre(s, 'p3', 3000, 2000)).toBe(s); // non supera l'offerta più alta
    expect(lotto(offre(s, 'p3', 15_000, 2000)).amount).toBe(15_000); // il massimo possibile è valido
  });

  it('con il quiz spento chi vince paga la sua offerta e diventa proprietario', () => {
    let s = offre(asta(soloAsta), 'p2', 3000, 1000);
    s = offre(s, 'p1', 4000, 2000);
    s = reduce(s, { type: 'TIMEOUT', at: 10_000 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').businesses).toEqual(['bar']);
    expect(seat(s, 'p1').cash).toBe(6000);
    expect(seat(s, 'p1').flows.acquisto).toBe(-4000);
    expect(seat(s, 'p2').cash).toBe(10_000);
    expect(lotto(s).result).toEqual({ winner: 'p1', bid: 4000, pct: 0, price: 4000, correct: 0, wrong: 0, loan: 0 });
    ok(s);
    // Il turno prosegue come sempre, e l'asta si chiude con il turno.
    s = reduce(s, { type: 'NEXT', at: 11_000 }, C);
    expect(s.active).toEqual(['p2']);
    expect(s.auction).toBeNull();
  });

  it('senza offerte l\'attività resta libera', () => {
    expect(reduce(asta(), { type: 'TIMEOUT', at: 8200 }, C).phase).toBe('asta');
    const s = reduce(asta(), { type: 'TIMEOUT', at: 45_200 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s).result).toMatchObject({ winner: null, price: 0 });
    expect(s.seats.every((x) => x.businesses.length === 0)).toBe(true);
    ok(s);
  });

  it('il docente può chiudere subito le offerte', () => {
    const vuota = reduce(asta(), { type: 'AUCTION_END', at: 1000 }, C);
    expect(vuota.phase).toBe('riepilogo');
    expect(lotto(vuota).result?.winner).toBeNull();
    const venduta = reduce(offre(asta(soloAsta), 'p3', 3000, 1000), { type: 'AUCTION_END', at: 1500 }, C);
    expect(seat(venduta, 'p3').businesses).toEqual(['bar']);
    expect(reduce(venduta, { type: 'AUCTION_END', at: 2000 }, C)).toBe(venduta);
  });

  it('chi offre più dei contanti che ha riceve dalla banca il prestito per la differenza', () => {
    let s = reduce(newGame('squadre', 2, soloAsta), { type: 'ADJUST_CASH', at: 10, seatId: 'p2', delta: -8000 }, C);
    s = run(rollTo(s, { p1: tile('bar') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    expect(offre(s, 'p2', 7200, 1000)).toBe(s); // 2.000 € di contanti + 5.000 € di prestito al massimo
    s = offre(s, 'p2', 3400, 1000);
    s = reduce(s, { type: 'TIMEOUT', at: 9000 }, C);
    expect(lotto(s).result).toMatchObject({ winner: 'p2', price: 3400, loan: 2000 });
    expect(seat(s, 'p2')).toMatchObject({ cash: 600, debt: 2000, businesses: ['bar'], forcedLoans: 0 });
    ok(s);
  });

  it('se nessuno può permettersi la base, l\'asta non si apre nemmeno', () => {
    const s = asta({ startingCash: 1000, loanMax: 0 });
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s).result?.winner).toBeNull();
    ok(s);
  });

  it('salta turno durante le offerte: asta annullata, nessuno paga', () => {
    const s = reduce(offre(asta(), 'p2', 3000, 1000), { type: 'SKIP_TURN', at: 2000 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s).result?.winner).toBeNull();
    expect(seat(s, 'p2')).toMatchObject({ cash: 10_000, businesses: [] });
    ok(s);
  });

  it('un rilancio fatto per sbaglio si può annullare', () => {
    expect(isUndoable('BID')).toBe(true);
    expect(isUndoable('RAPID_ANSWER')).toBe(true);
    const prima = asta();
    const dopo = offre(prima, 'p2', 3000, 1000);
    const annullato = undoLast(pushHistory([], prima, 'BID'), 5000)!;
    expect(dopo.auction!.lots[0].leader).toBe('p2');
    expect(annullato.state.auction!.lots[0].leader).toBeNull();
  });
});

describe('asta in busta chiusa (Individuale)', () => {
  const soloAsta = { features: { ...newGame('individuale', 1).rules.features, rapidQuiz: false } };
  /** p1 e p3 arrivano sul bar, p2 sull'edicola, p4 sulla sosta. */
  const busta = (over: Partial<GameState['rules']> = soloAsta) =>
    run(rollTo(newGame('individuale', 4, over), { p1: tile('bar'), p2: tile('edicola'), p3: tile('bar') }, 100), [
      { type: 'ARRIVE', at: 200 },
    ]);
  const offre = (s: GameState, seatId: string, businessId: string, amount: number, at: number) =>
    reduce(s, { type: 'BID', at, seatId, businessId, amount }, C);

  it('tutte le attività libere toccate nel round vanno all\'asta insieme', () => {
    const s = busta();
    expect(s.phase).toBe('asta');
    expect(s.auction).toMatchObject({ kind: 'busta', deadlineMs: 200 + 20_000, done: [] });
    expect(s.auction!.lots.map((l) => [l.businessId, l.base])).toEqual([
      ['bar', 3000],
      ['edicola', 1600],
    ]);
    ok(s);
  });

  it('una sola offerta per pedina, su una sola attività; offre anche chi è su un\'altra casella', () => {
    let s = offre(busta(), 'p4', 'bar', 3000, 1000);
    expect(s.auction!.done).toEqual(['p4']);
    expect(offre(s, 'p4', 'edicola', 1600, 2000)).toBe(s);
    expect(offre(s, 'p4', 'bar', 3200, 2000)).toBe(s);
    // Finché le buste sono chiuse non c'è nessuno "in testa".
    expect(lotto(s).leader).toBeNull();
    s = offre(s, 'p1', 'edicola', 1600, 3000);
    expect(s.auction!.done).toEqual(['p4', 'p1']);
  });

  it('vince l\'offerta più alta; a parità chi l\'ha fatta prima', () => {
    let s = offre(busta(), 'p1', 'bar', 3400, 1000);
    s = offre(s, 'p2', 'bar', 3600, 2000);
    s = offre(s, 'p3', 'bar', 3600, 3000);
    expect(s.phase).toBe('asta');
    // Con l'ultima busta (o rinuncia) l'asta si chiude da sola.
    s = reduce(s, { type: 'AUCTION_PASS', at: 4000, seatId: 'p4' }, C);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s, 0).result).toMatchObject({ winner: 'p2', bid: 3600, price: 3600 });
    expect(lotto(s, 1).result).toMatchObject({ winner: null });
    expect(seat(s, 'p2')).toMatchObject({ cash: 6400, businesses: ['bar'] });
    expect(seat(s, 'p3').cash).toBe(10_000);
    ok(s);
  });

  it('chi rinuncia non offre più; allo scadere contano le buste arrivate', () => {
    let s = reduce(busta(), { type: 'AUCTION_PASS', at: 1000, seatId: 'p1' }, C);
    expect(offre(s, 'p1', 'bar', 3000, 2000)).toBe(s);
    expect(reduce(s, { type: 'AUCTION_PASS', at: 2000, seatId: 'p1' }, C)).toBe(s);
    s = offre(s, 'p2', 'edicola', 1800, 3000);
    expect(reduce(s, { type: 'TIMEOUT', at: 20_000 }, C)).toBe(s); // non ancora scaduto
    s = reduce(s, { type: 'TIMEOUT', at: 20_200 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p2')).toMatchObject({ cash: 8200, businesses: ['edicola'] });
    expect(lotto(s, 0).result?.winner).toBeNull();
    ok(s);
  });

  it('prima delle offerte ognuno risolve la propria casella', () => {
    let s = run(rollTo(newGame('individuale', 3, soloAsta), { p1: tile('bar'), p2: tile('imprevisto') }, 100), [
      { type: 'ARRIVE', at: 200 },
    ]);
    expect(s.phase).toBe('decisione');
    expect(offre(s, 'p3', 'bar', 3000, 1000)).toBe(s);
    s = reduce(s, { type: 'ANSWER', at: 5000, seatId: 'p2', choice: rightChoice(s, 'p2') }, C);
    expect(s.phase).toBe('asta');
    expect(s.auction!.deadlineMs).toBe(5000 + 20_000);
    ok(s);
  });

  it('ogni vincitore fa il suo quiz a raffica, tutti nello stesso tempo', () => {
    let s = offre(busta({}), 'p1', 'bar', 3000, 1000);
    s = offre(s, 'p2', 'edicola', 2000, 2000);
    s = run(s, [
      { type: 'AUCTION_PASS', at: 3000, seatId: 'p3' },
      { type: 'AUCTION_PASS', at: 4000, seatId: 'p4' },
    ]);
    expect(s.phase).toBe('raffica');
    expect(s.auction!.deadlineMs).toBe(4000 + 30_000);
    expect(quizDi(s, 'p1').question).not.toBeNull();
    expect(quizDi(s, 'p2').question).not.toBeNull();
    s = raffica(s, 'p1', true, 6000);
    s = raffica(s, 'p2', false, 7000);
    s = reduce(s, { type: 'TIMEOUT', at: 34_000 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s, 0).result).toMatchObject({ winner: 'p1', bid: 3000, pct: -5, price: 2850 });
    expect(lotto(s, 1).result).toMatchObject({ winner: 'p2', bid: 2000, pct: 5, price: 2100 });
    ok(s);
  });
});

describe('quiz a raffica sul prezzo', () => {
  /** p2 vince il bar con un'offerta di 4.000 € e comincia il quiz. */
  const quiz = () => {
    let s = run(rollTo(newGame('squadre', 3), { p1: tile('bar') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    s = reduce(s, { type: 'BID', at: 1000, seatId: 'p2', businessId: 'bar', amount: 4000 }, C);
    return reduce(s, { type: 'TIMEOUT', at: 9000 }, C);
  };

  it('chi vince l\'asta risponde a una domanda veloce dopo l\'altra, per il tempo scelto dal docente', () => {
    const s = quiz();
    expect(s.phase).toBe('raffica');
    expect(s.auction!.deadlineMs).toBe(9000 + 30_000);
    const q = quizDi(s, 'p2');
    expect(q).toMatchObject({ seatId: 'p2', pct: 0, correct: 0, wrong: 0, last: null, done: false });
    expect(C.rapidQuestions.some((x) => x.id === q.question!.id)).toBe(true);
    expect(seat(s, 'p2').cash).toBe(10_000); // si paga solo alla fine
    ok(s);
  });

  it('ogni risposta giusta toglie il 5% dal prezzo, ogni sbagliata lo aggiunge', () => {
    let s = quiz();
    const prima = quizDi(s, 'p2').question!.id;
    s = raffica(s, 'p2', true, 12_000);
    expect(quizDi(s, 'p2')).toMatchObject({ pct: -5, correct: 1, wrong: 0, last: true });
    expect(quizDi(s, 'p2').question!.id).not.toBe(prima);
    s = raffica(s, 'p2', false, 15_000);
    s = raffica(s, 'p2', false, 18_000);
    expect(quizDi(s, 'p2')).toMatchObject({ pct: 5, correct: 1, wrong: 2, last: false });
    expect(s.phase).toBe('raffica');
    ok(s);
  });

  it('le risposte del quiz cambiano il prezzo ma non danno punti ragionamento', () => {
    let s = quiz();
    s = raffica(s, 'p2', true, 12_000);
    s = raffica(s, 'p2', false, 15_000);
    expect(seat(s, 'p2')).toMatchObject({ rapidAsked: 2, rapidCorrect: 1, asked: 0, correct: 0 });
    expect(s.answers.map((a) => [a.source, a.correct, a.ms])).toEqual([
      ['raffica', true, 3000],
      ['raffica', false, 3000],
    ]);
    expect(scoreOf(seat(s, 'p2'), s.rules, C).answerPoints).toBe(0);
  });

  it('allo scadere si paga l\'offerta con lo sconto accumulato', () => {
    let s = quiz();
    s = raffica(s, 'p2', true, 12_000);
    s = raffica(s, 'p2', true, 15_000);
    expect(reduce(s, { type: 'TIMEOUT', at: 38_000 }, C)).toBe(s); // il tempo non è ancora finito
    s = reduce(s, { type: 'TIMEOUT', at: 39_000 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s).result).toEqual({ winner: 'p2', bid: 4000, pct: -10, price: 3600, correct: 2, wrong: 0, loan: 0 });
    expect(seat(s, 'p2')).toMatchObject({ cash: 6400, businesses: ['bar'] });
    expect(rapidPrice(4000, -10)).toBe(3600);
    ok(s);
  });

  it('tante risposte sbagliate: sovrapprezzo, ma mai più del 25%', () => {
    let s = quiz();
    for (let i = 0; i < 7; i++) s = raffica(s, 'p2', false, 10_000 + i * 2000);
    expect(quizDi(s, 'p2')).toMatchObject({ pct: 25, wrong: 7 });
    s = reduce(s, { type: 'TIMEOUT', at: 39_000 }, C);
    expect(lotto(s).result).toMatchObject({ pct: 25, price: 5000 });
    expect(seat(s, 'p2').cash).toBe(5000);
    ok(s);
  });

  it('raggiunto lo sconto massimo del 25% il quiz finisce subito', () => {
    let s = quiz();
    for (let i = 0; i < 5; i++) s = raffica(s, 'p2', true, 10_000 + i * 2000);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s).result).toMatchObject({ pct: -25, price: 3000, correct: 5 });
    expect(lotto(s).quiz).toMatchObject({ done: true, question: null });
    ok(s);
  });

  it('risponde solo chi ha vinto l\'asta', () => {
    const s = quiz();
    expect(reduce(s, { type: 'RAPID_ANSWER', at: 10_000, seatId: 'p1', choice: 0 }, C)).toBe(s);
    expect(reduce(s, { type: 'RAPID_ANSWER', at: 10_000, seatId: 'p2', choice: 9 }, C)).toBe(s);
    expect(reduce(s, { type: 'BID', at: 10_000, seatId: 'p3', businessId: 'bar', amount: 4200 }, C)).toBe(s);
  });

  it('se il sovrapprezzo supera i contanti, la banca presta la differenza', () => {
    let s = reduce(newGame('squadre', 2), { type: 'ADJUST_CASH', at: 10, seatId: 'p2', delta: -6000 }, C);
    s = run(rollTo(s, { p1: tile('bar') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    s = reduce(s, { type: 'BID', at: 1000, seatId: 'p2', businessId: 'bar', amount: 4000 }, C);
    s = reduce(s, { type: 'TIMEOUT', at: 9000 }, C);
    s = raffica(s, 'p2', false, 12_000);
    s = reduce(s, { type: 'TIMEOUT', at: 39_000 }, C);
    expect(lotto(s).result).toMatchObject({ price: 4200, loan: 1000 });
    expect(seat(s, 'p2')).toMatchObject({ cash: 800, debt: 1000 });
    ok(s);
  });

  it('salta turno durante il quiz: si paga con quanto accumulato fin lì', () => {
    let s = raffica(quiz(), 'p2', true, 12_000);
    s = reduce(s, { type: 'SKIP_TURN', at: 13_000 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(lotto(s).result).toMatchObject({ winner: 'p2', pct: -5, price: 3800 });
    ok(s);
  });
});

// ───────────────────────── Gestione: prezzi e investimenti (tappa b5) ─────────────────────────

describe('prezzi scelti dal proprietario', () => {
  /** p1 possiede il Salone (105 clienti × 40 €, costo 10 €, fissi 1.350 €) e il Bar; è il suo turno. */
  const mia = (over: Partial<GameState['rules']> = {}) => give(newGame('squadre', 2, over), 'p1', 'salone', 'bar');
  const prezzo = (s: GameState, level: number, at = 1000, businessId = 'salone', seatId = 'p1') =>
    reduce(s, { type: 'SET_PRICE', at, seatId, businessId, level }, C);
  const numeri = (s: GameState, id: string) => businessFigures(s, C, businessById(C, id));

  it('a prezzo di listino non cambia niente', () => {
    expect(numeri(mia(), 'salone')).toMatchObject({ priceLevel: 0, servicePrice: 40, customers: 105, profit: 1800 });
    expect(shopOf(mia(), 'salone')).toMatchObject({ priceLevel: 0, quality: 0, investments: [] });
  });

  it('prezzo più alto del 10%: il 15% di clienti in meno', () => {
    const s = prezzo(mia(), 1);
    // 105 clienti - 15% = 89; 89 × 44 € = 3.916; costi variabili 89 × 10 € = 890
    expect(numeri(s, 'salone')).toEqual({
      priceLevel: 1,
      customers: 89,
      servicePrice: 44,
      variableCost: 10,
      revenue: 3916,
      variableCosts: 890,
      fixedCosts: 1350,
      profit: 1676,
    });
    ok(s);
  });

  it('prezzo più basso: più clienti; il prezzo può avere i centesimi', () => {
    expect(numeri(prezzo(mia(), -1), 'salone')).toMatchObject({ servicePrice: 36, customers: 121, revenue: 4356, profit: 1796 });
    const bar = prezzo(mia(), 1, 1000, 'bar');
    // Bar: 5 € + 10% = 5,50 €; 800 clienti - 15% = 680
    expect(numeri(bar, 'bar')).toMatchObject({ servicePrice: 5.5, customers: 680, revenue: 3740, variableCosts: 1360, profit: 1480 });
    expect(numeri(prezzo(mia(), -2, 1000, 'bar'), 'bar')).toMatchObject({ servicePrice: 4, customers: 1040, profit: 1180 });
    expect(servicePriceAt(mia().rules, businessById(C, 'bar'), 2)).toBe(6);
  });

  it('si può vedere che cosa succederebbe con un altro prezzo, senza cambiarlo', () => {
    const s = mia();
    expect(businessFigures(s, C, businessById(C, 'salone'), 0, 2)).toMatchObject({ priceLevel: 2, servicePrice: 48, customers: 74 });
    expect(numeri(s, 'salone').priceLevel).toBe(0);
  });

  it('rifiuta le scelte non valide', () => {
    const s = mia();
    expect(prezzo(s, 3)).toBe(s); // oltre gli scalini ammessi
    expect(prezzo(s, 0.5)).toBe(s);
    expect(prezzo(s, 0)).toBe(s); // è già così
    expect(prezzo(s, 1, 1000, 'edicola')).toBe(s); // non è sua
    expect(prezzo(s, 1, 1000, 'salone', 'p2')).toBe(s); // non è il suo turno, e non è sua
    const spento = mia({ features: { ...s.rules.features, ownerPricing: false } });
    expect(prezzo(spento, 1)).toBe(spento);
    // In Squadre si fa solo prima del lancio.
    const lanciato = rollTo(s, {}, 2000);
    expect(prezzo(lanciato, 1, 3000)).toBe(lanciato);
  });

  it('il conto del Via usa il prezzo scelto', () => {
    let s = patch(mia(), (x) => {
      x.seats[0].position = 23;
    });
    s = prezzo(s, 1);
    s = rollWith(s, C, { p1: [1] }, 2000);
    const via = outcome(s, 'p1', 'via')?.breakdown;
    expect(via?.lines[0]).toMatchObject({ businessId: 'salone', priceLevel: 1, servicePrice: 44, customers: 89, profit: 1676 });
    expect(via?.totalProfit).toBe(1676 + 1500);
    ok(s);
  });

  it('anche lo scontrino pagato da chi ci capita segue il prezzo', () => {
    let s = prezzo(mia(), 2);
    expect(effectiveReceipt(s, C, businessById(C, 'salone'))).toBe(432); // 360 € + 20%
    s = run(rollTo(s, {}, 2000), [
      { type: 'ARRIVE', at: 2100 },
      { type: 'NEXT', at: 2200 },
    ]);
    s = rollTo(s, { p2: tile('salone') }, 3000);
    expect(outcome(s, 'p2', 'scontrino')).toMatchObject({ amount: 432, ownerId: 'p1' });
    ok(s);
  });

  it('nel riepilogo del turno resta l\'ultimo prezzo scelto per ogni attività', () => {
    let s = prezzo(mia(), 1);
    s = prezzo(s, 2, 2000);
    s = prezzo(s, -1, 3000, 'bar');
    expect(s.preRoll.p1).toEqual([
      { type: 'prezzo', businessId: 'salone', level: 2 },
      { type: 'prezzo', businessId: 'bar', level: -1 },
    ]);
    s = rollTo(s, {}, 4000);
    expect(s.turns.p1.outcomes.filter((o) => o.type === 'prezzo')).toHaveLength(2);
    expect(isUndoable('SET_PRICE')).toBe(true);
  });
});

describe('investimenti nelle proprie attività', () => {
  const mia = (over: Partial<GameState['rules']> = {}) => give(newGame('squadre', 2, over), 'p1', 'salone', 'bar');
  const investe = (s: GameState, investmentId: string, at = 1000, businessId = 'salone', seatId = 'p1') =>
    reduce(s, { type: 'INVEST', at, seatId, businessId, investmentId }, C);
  /** Risponde alla domanda dell'investimento, bene o male. */
  const risponde = (s: GameState, giusta: boolean, at = 5000, seatId = 'p1') => {
    const q = s.investing[seatId].question;
    return reduce(s, { type: 'INVEST_ANSWER', at, seatId, choice: giusta ? q.correct : (q.correct + 1) % q.options.length }, C);
  };
  const numeri = (s: GameState, id: string) => businessFigures(s, C, businessById(C, id));
  const inv = (id: string) => C.investments.find((x) => x.id === id)!;

  it('il costo è una quota del prezzo di listino, arrotondata ai 100 €', () => {
    const rules = newGame('squadre', 1).rules;
    expect(investmentCost(rules, businessById(C, 'salone'), inv('insegna'))).toBe(600); // 8% di 7.200 = 576
    expect(investmentCost(rules, businessById(C, 'salone'), inv('volantini'))).toBe(300); // 4% di 7.200 = 288
    expect(investmentCost(rules, businessById(C, 'edicola'), inv('volantini'))).toBe(100); // 4% di 3.000 = 120
  });

  it('si paga subito e arriva una domanda su quell\'investimento; i dadi aspettano', () => {
    const s = investe(mia(), 'insegna');
    expect(seat(s, 'p1').cash).toBe(9400);
    expect(seat(s, 'p1').flows.investimento).toBe(-600);
    expect(s.investing.p1).toMatchObject({ businessId: 'salone', investmentId: 'insegna', cost: 600, answer: null, deadlineMs: 46_000 });
    expect(s.investing.p1.question.id.startsWith('inv-')).toBe(true);
    // Finché la domanda è aperta l'effetto non c'è e non si può tirare.
    expect(numeri(s, 'salone').customers).toBe(105);
    expect(reduce(s, { type: 'ROLL', at: 2000 }, C)).toBe(s);
    expect(rollWith(s, C, { p1: [1] }, 2000)).toBe(s);
    ok(s);
  });

  it('la domanda ha il suo tempo: i dadi non partono da soli prima', () => {
    expect(investe(mia(), 'insegna', 1000).turnDeadlineMs).toBe(60_000);
    const tardi = investe(mia(), 'insegna', 40_000);
    expect(tardi.turnDeadlineMs).toBe(85_000);
    expect(reduce(tardi, { type: 'TIMEOUT', at: 60_000 }, C)).toBe(tardi);
  });

  it('risposta giusta: effetto pieno', () => {
    const s = risponde(investe(mia(), 'insegna'), true);
    expect(shopOf(s, 'salone')).toEqual({
      priceLevel: 0,
      quality: -4,
      customersPct: 20,
      variableCostPct: 0,
      fixedCostsPct: 0,
      investments: [{ id: 'insegna', full: true, cost: 600 }],
    });
    // 105 clienti + 20% = 126; 126 × (40 - 10) - 1.350 = 2.430
    expect(numeri(s, 'salone')).toMatchObject({ customers: 126, profit: 2430 });
    expect(s.preRoll.p1).toEqual([{ type: 'investimento', businessId: 'salone', investmentId: 'insegna', cost: 600, answered: true, correct: true }]);
    ok(s);
    // Ora si può tirare, e l'investimento finisce nel riepilogo del turno.
    const dopo = reduce(s, { type: 'ROLL', at: 6000 }, C);
    expect(dopo.phase).toBe('movimento');
    expect(outcome(dopo, 'p1', 'investimento')).toMatchObject({ cost: 600, correct: true });
  });

  it('risposta sbagliata: effetto dimezzato, costo intero', () => {
    const s = risponde(investe(mia(), 'insegna'), false);
    expect(shopOf(s, 'salone')).toMatchObject({ quality: -2, customersPct: 10, investments: [{ id: 'insegna', full: false, cost: 600 }] });
    expect(numeri(s, 'salone').customers).toBe(116); // 105 + 10% = 115,5
    expect(seat(s, 'p1').cash).toBe(9400);
    ok(s);
  });

  it('le domande sugli investimenti decidono l\'effetto, non danno punti ragionamento', () => {
    const s = risponde(investe(mia(), 'insegna'), true);
    expect(seat(s, 'p1')).toMatchObject({ investAsked: 1, investCorrect: 1, asked: 0, correct: 0 });
    expect(s.answers).toEqual([expect.objectContaining({ seatId: 'p1', source: 'investimento', answered: true, correct: true, ms: 4000 })]);
    expect(scoreOf(seat(s, 'p1'), s.rules, C).answerPoints).toBe(0);
    // Il patrimonio scende del costo: l'investimento rende solo ai prossimi passaggi dal Via.
    expect(netWorth(seat(s, 'p1'), C)).toBe(netWorth(seat(mia(), 'p1'), C) - 600);
  });

  it('un investimento per turno, e ognuno una volta sola per attività', () => {
    let s = risponde(investe(mia(), 'insegna'), true);
    expect(investe(s, 'volantini', 6000)).toBe(s); // già investito in questo turno
    expect(investe(s, 'volantini', 6000, 'bar')).toBe(s);
    // Due turni dopo tocca di nuovo a p1.
    s = run(rollTo(s, {}, 7000), [
      { type: 'ARRIVE', at: 7100 },
      { type: 'NEXT', at: 7200 },
      { type: 'SKIP_TURN', at: 7300 },
    ]);
    expect(s.active).toEqual(['p1']);
    expect(investe(s, 'insegna', 8000)).toBe(s); // già fatto su questa attività
    const sulBar = investe(s, 'insegna', 8000, 'bar');
    expect(sulBar.investing.p1).toMatchObject({ businessId: 'bar', cost: 500 });
    const altro = risponde(investe(s, 'volantini', 8000), true, 9000);
    expect(shopOf(altro, 'salone')).toMatchObject({ customersPct: 30, quality: -6 });
    expect(shopOf(altro, 'salone').investments.map((x) => x.id)).toEqual(['insegna', 'volantini']);
    ok(altro);
  });

  it('rifiuta gli investimenti non validi', () => {
    const s = mia();
    expect(investe(s, 'inesistente')).toBe(s);
    expect(investe(s, 'insegna', 1000, 'edicola')).toBe(s); // non è sua
    expect(investe(s, 'insegna', 1000, 'salone', 'p2')).toBe(s);
    const spento = mia({ features: { ...s.rules.features, investments: false } });
    expect(investe(spento, 'insegna')).toBe(spento);
    // Servono i contanti: chi non li ha passa prima dalla banca.
    const povero = reduce(s, { type: 'ADJUST_CASH', at: 10, seatId: 'p1', delta: -9500 }, C);
    expect(investe(povero, 'insegna')).toBe(povero);
    const conPrestito = reduce(povero, { type: 'BANK', at: 500, seatId: 'p1', amount: 1000 }, C);
    expect(investe(conPrestito, 'insegna').investing.p1).toBeDefined();
    // Nessuna risposta senza domanda, e mai due risposte.
    expect(reduce(s, { type: 'INVEST_ANSWER', at: 1000, seatId: 'p1', choice: 0 }, C)).toBe(s);
    const fatto = risponde(investe(s, 'insegna'), true);
    expect(reduce(fatto, { type: 'INVEST_ANSWER', at: 6000, seatId: 'p1', choice: 0 }, C)).toBe(fatto);
    const aperto = investe(s, 'insegna');
    expect(reduce(aperto, { type: 'INVEST_ANSWER', at: 2000, seatId: 'p1', choice: 7 }, C)).toBe(aperto);
    // Con la domanda aperta non si cambiano i prezzi.
    expect(reduce(aperto, { type: 'SET_PRICE', at: 2000, seatId: 'p1', businessId: 'salone', level: 1 }, C)).toBe(aperto);
  });

  it('tempo scaduto con la domanda aperta: effetto dimezzato e i dadi partono da soli', () => {
    const s = reduce(investe(mia(), 'insegna', 30_000), { type: 'TIMEOUT', at: 75_000 }, C);
    expect(s.phase).toBe('movimento');
    expect(s.turns.p1.auto).toBe(true);
    expect(outcome(s, 'p1', 'investimento')).toMatchObject({ answered: false, correct: false, cost: 600 });
    expect(shopOf(s, 'salone')).toMatchObject({ customersPct: 10, investments: [{ id: 'insegna', full: false, cost: 600 }] });
    expect(s.answers[0]).toMatchObject({ source: 'investimento', answered: false });
    ok(s);
  });

  it('la domanda scade dopo il tempo di una decisione: effetto dimezzato, poi si può tirare', () => {
    const aperto = investe(mia(), 'insegna', 1000);
    expect(reduce(aperto, { type: 'TIMEOUT', at: 45_000 }, C)).toBe(aperto);
    const s = reduce(aperto, { type: 'TIMEOUT', at: 46_000 }, C);
    expect(s.phase).toBe('lancio');
    expect(s.investing.p1.answer).toMatchObject({ choice: null, correct: false });
    expect(shopOf(s, 'salone').investments).toEqual([{ id: 'insegna', full: false, cost: 600 }]);
    expect(reduce(s, { type: 'TIMEOUT', at: 47_000 }, C)).toBe(s);
    expect(reduce(s, { type: 'ROLL', at: 48_000 }, C).phase).toBe('movimento');
    ok(s);
  });

  it('salta turno con la domanda aperta: vale come non risposta', () => {
    const s = reduce(investe(mia(), 'insegna'), { type: 'SKIP_TURN', at: 3000 }, C);
    expect(s.active).toEqual(['p2']);
    expect(s.investing).toEqual({});
    expect(shopOf(s, 'salone').investments).toEqual([{ id: 'insegna', full: false, cost: 600 }]);
    ok(s);
  });

  it('qualità: alzando il prezzo si perdono meno clienti', () => {
    let s = risponde(investe(mia(), 'esperto'), true);
    expect(shopOf(s, 'salone')).toMatchObject({ quality: 12, fixedCostsPct: 10 });
    expect(priceSensitivityPct(s.rules, shopOf(s, 'salone'))).toBe(3);
    s = reduce(s, { type: 'SET_PRICE', at: 6000, seatId: 'p1', businessId: 'salone', level: 2 }, C);
    // 105 clienti - 2 × 3% = 99; 99 × 48 € = 4.752; variabili 990; fissi 1.350 + 10% = 1.485
    expect(numeri(s, 'salone')).toMatchObject({ customers: 99, servicePrice: 48, revenue: 4752, variableCosts: 990, fixedCosts: 1485, profit: 2277 });
    // Senza qualità lo stesso prezzo farebbe perdere il 30% dei clienti.
    expect(businessFigures(mia(), C, businessById(C, 'salone'), 0, 2).profit).toBeLessThan(1800);
    ok(s);
  });

  it('quantità: più clienti, ma più attenti al prezzo; la sensibilità non scende sotto zero', () => {
    const s = risponde(investe(mia(), 'insegna'), true);
    expect(priceSensitivityPct(s.rules, shopOf(s, 'salone'))).toBe(19);
    expect(priceSensitivityPct(s.rules, { ...shopOf(s, 'salone'), quality: 40 })).toBe(0);
  });

  it('macchinari: costi variabili più bassi', () => {
    const s = risponde(investe(mia(), 'macchinari', 1000, 'bar'), true);
    // Bar: 800 clienti + 10% = 880; variabili 880 × 2 € = 1.760, meno il 20% = 1.408
    expect(numeri(s, 'bar')).toMatchObject({ customers: 880, revenue: 4400, variableCosts: 1408, profit: 2092 });
    // Lo sconto del fornitore si somma a quello dei macchinari.
    expect(businessFigures(s, C, businessById(C, 'bar'), 30).variableCosts).toBe(880);
  });

  it('si può annullare un investimento fatto per sbaglio', () => {
    expect(isUndoable('INVEST')).toBe(true);
    expect(isUndoable('INVEST_ANSWER')).toBe(true);
  });
});

describe('gestione in modalità Individuale: dal proprio telefono, senza fermare il round', () => {
  const mie = () => give(give(newGame('individuale', 3), 'p1', 'salone'), 'p2', 'bar');
  const investe = (s: GameState, seatId: string, businessId: string, investmentId: string, at: number) =>
    reduce(s, { type: 'INVEST', at, seatId, businessId, investmentId }, C);
  const giusta = (s: GameState, seatId: string, at: number) =>
    reduce(s, { type: 'INVEST_ANSWER', at, seatId, choice: s.investing[seatId].question.correct }, C);

  it('ognuno gestisce le proprie attività mentre il round va avanti', () => {
    let s = investe(mie(), 'p1', 'salone', 'insegna', 1000);
    s = investe(s, 'p2', 'bar', 'volantini', 1500);
    // I dadi non aspettano nessuno.
    s = rollTo(s, {}, 2000);
    expect(s.phase).toBe('movimento');
    s = giusta(s, 'p1', 3000);
    expect(shopOf(s, 'salone').customersPct).toBe(20);
    expect(outcome(s, 'p1', 'investimento')).toMatchObject({ correct: true });
    // Anche i prezzi si cambiano in qualsiasi momento.
    s = reduce(s, { type: 'SET_PRICE', at: 3500, seatId: 'p1', businessId: 'salone', level: -1 }, C);
    expect(shopOf(s, 'salone').priceLevel).toBe(-1);
    expect(s.turns.p1.outcomes.some((o) => o.type === 'prezzo')).toBe(true);
    ok(s);
  });

  it('un investimento per round; una domanda ancora aperta resta anche nel round dopo', () => {
    let s = investe(mie(), 'p1', 'salone', 'insegna', 1000);
    s = giusta(s, 'p1', 2000);
    expect(investe(s, 'p1', 'salone', 'volantini', 2500)).toBe(s);
    s = investe(s, 'p2', 'bar', 'volantini', 3000);
    s = run(rollTo(s, {}, 4000), [
      { type: 'ARRIVE', at: 4100 },
      { type: 'NEXT', at: 4200 },
    ]);
    expect(s.round).toBe(2);
    // p1 ha chiuso il suo: può investire di nuovo. p2 ha ancora la domanda aperta.
    expect(s.investing.p1).toBeUndefined();
    expect(s.investing.p2.answer).toBeNull();
    expect(investe(s, 'p1', 'salone', 'volantini', 5000).investing.p1).toBeDefined();
    expect(investe(s, 'p2', 'bar', 'insegna', 5000)).toBe(s);
    ok(s);
  });

  it('la domanda scade da sola dopo il tempo per decidere', () => {
    let s = investe(mie(), 'p2', 'bar', 'volantini', 1000);
    expect(s.investing.p2.deadlineMs).toBe(31_000);
    // Una risposta arrivata tardi vale come non data.
    const tardi = giusta(s, 'p2', 40_000);
    expect(shopOf(tardi, 'bar').investments).toEqual([{ id: 'volantini', full: false, cost: 200 }]);
    // Chi non risponde affatto: la domanda si chiude al cambio di round.
    s = run(rollTo(s, {}, 2000), [
      { type: 'ARRIVE', at: 2100 },
      { type: 'NEXT', at: 35_000 },
    ]);
    expect(s.investing.p2).toBeUndefined();
    expect(shopOf(s, 'bar').investments).toEqual([{ id: 'volantini', full: false, cost: 200 }]);
    expect(seat(s, 'p2').investAsked).toBe(1);
    ok(s);
  });
});

describe('eventi di mercato', () => {
  it('nel primo giro non c\'è nessun evento', () => {
    expect(activeEvent(newGame('squadre', 2), C)).toBeNull();
  });

  it('quando la pedina più avanti completa un giro, a fine round si pesca un evento', () => {
    let s = patch(newGame('squadre', 2, senzaAsta('squadre')), (x) => {
      x.seats[0].position = 23;
    });
    // p1 passa dal Via e si ferma sull'edicola
    s = rollWith(s, C, { p1: [2] }, 100);
    s = run(s, [
      { type: 'ARRIVE', at: 200 },
      { type: 'BUY_DECISION', at: 300, seatId: 'p1', buy: false },
      { type: 'NEXT', at: 400 },
    ]);
    expect(s.active).toEqual(['p2']);
    expect(s.eventId).toBeNull(); // il round non è ancora finito
    s = run(rollTo(s, {}, 500), [
      { type: 'ARRIVE', at: 600 },
      { type: 'NEXT', at: 700 },
    ]);
    expect(s.round).toBe(2);
    expect(s.marketLap).toBe(2);
    expect(activeEvent(s, C)).not.toBeNull();
  });
});

describe('patrimonio netto e punteggio', () => {
  it('patrimonio netto = contanti + valore delle attività - prestiti', () => {
    const s = lend(give(newGame('squadre', 2), 'p1', 'bar', 'edicola'), 'p1', 2000);
    // 12.000 € contanti + 6.000 € + 3.000 € - 2.000 € di debito
    expect(netWorth(seat(s, 'p1'), C)).toBe(19000);
  });

  it('punteggio = patrimonio ÷ capitale iniziale × 100 + 10 punti per risposta corretta', () => {
    const s = patch(give(newGame('squadre', 2), 'p1', 'gelateria'), (x) => {
      x.seats[0].cash = 9700;
      x.seats[0].correct = 7;
    });
    expect(scoreOf(seat(s, 'p1'), s.rules, C)).toEqual({
      netWorth: 14500,
      wealthPoints: 145,
      answerPoints: 70,
      total: 215,
    });
  });

  it('con patrimonio negativo i punti patrimonio sono zero, non negativi', () => {
    const s = patch(newGame('squadre', 2), (x) => {
      x.seats[0].cash = 0;
      x.seats[0].debt = 3000;
      x.seats[0].correct = 2;
    });
    expect(scoreOf(seat(s, 'p1'), s.rules, C)).toMatchObject({ wealthPoints: 0, total: 20 });
  });

  it('classifica ordinata per punteggio; chi ragiona bene può superare chi ha più soldi', () => {
    const s = patch(newGame('individuale', 3), (x) => {
      x.seats[0].cash = 12000; // 120 punti
      x.seats[1].cash = 11000; // 110 + 30 = 140 punti
      x.seats[1].correct = 3;
      x.seats[2].cash = 12000; // pari con p1
    });
    const r = ranking(s, C);
    expect(r.map((x) => x.seatId)).toEqual(['p2', 'p1', 'p3']);
    expect(r.map((x) => x.position)).toEqual([1, 2, 2]);
    expect(r[0].total).toBe(140);
  });
});

describe('fine partita', () => {
  it('per numero di giri: si completa il round in corso', () => {
    let s = patch(newGame('squadre', 2, { maxLaps: 1 }), (x) => {
      x.seats[0].position = 22;
    });
    s = rollWith(s, C, { p1: [2] }, 100); // p1 completa il giro e si ferma sul Via
    s = run(s, [
      { type: 'ARRIVE', at: 200 },
      { type: 'NEXT', at: 300 },
    ]);
    expect(s.phase).toBe('lancio'); // tocca ancora a p2
    expect(s.active).toEqual(['p2']);
    s = run(rollTo(s, {}, 400), [
      { type: 'ARRIVE', at: 500 },
      { type: 'NEXT', at: 600 },
    ]);
    expect(s.phase).toBe('finita');
    expect(s.endReason).toBe('giri');
  });

  it('per tempo: allo scadere si completa il round e poi finisce', () => {
    let s = newGame('squadre', 2, { maxMinutes: 1 });
    s = run(rollTo(s, {}, 1000), [
      { type: 'ARRIVE', at: 2000 },
      { type: 'NEXT', at: 61_000 }, // tempo scaduto, ma p2 deve ancora giocare
    ]);
    expect(s.phase).toBe('lancio');
    expect(s.active).toEqual(['p2']);
    s = run(rollTo(s, {}, 62_000), [
      { type: 'ARRIVE', at: 63_000 },
      { type: 'NEXT', at: 64_000 },
    ]);
    expect(s.phase).toBe('finita');
    expect(s.endReason).toBe('tempo');
  });

  it('prima dello scadere la partita continua', () => {
    let s = newGame('individuale', 3, { maxMinutes: 1 });
    s = run(rollTo(s, {}, 1000), [
      { type: 'ARRIVE', at: 2000 },
      { type: 'NEXT', at: 59_000 },
    ]);
    expect(s.phase).toBe('lancio');
    expect(s.round).toBe(2);
  });

  it('"termina ora" chiude subito; dopo la fine ogni azione è ignorata', () => {
    const s = reduce(newGame('individuale', 3), { type: 'END_NOW', at: 500 }, C);
    expect(s).toMatchObject({ phase: 'finita', endReason: 'admin' });
    expect(reduce(s, { type: 'ROLL', at: 600 }, C)).toBe(s);
  });
});

describe('comandi dell\'admin', () => {
  it('la pausa ferma l\'orologio e blocca le mosse', () => {
    let s = reduce(newGame('squadre', 2), { type: 'PAUSE', at: 10_000 }, C);
    expect(s.clock).toMatchObject({ elapsedMs: 10_000, paused: true });
    expect(reduce(s, { type: 'ROLL', at: 20_000 }, C)).toBe(s);
    s = reduce(s, { type: 'RESUME', at: 100_000 }, C);
    s = reduce(s, { type: 'ROLL', at: 105_000 }, C);
    expect(s.clock.elapsedMs).toBe(15_000);
    expect(s.phase).toBe('movimento');
  });

  it('correzione manuale dei contanti', () => {
    const s = reduce(newGame('squadre', 2), { type: 'ADJUST_CASH', at: 10, seatId: 'p2', delta: 500 }, C);
    expect(seat(s, 'p2').cash).toBe(10500);
    expect(seat(s, 'p2').flows.correzione).toBe(500);
    ok(s);
  });

  it('salta turno: in Squadre passa alla squadra successiva', () => {
    const s = reduce(newGame('squadre', 3), { type: 'SKIP_TURN', at: 10 }, C);
    expect(s.active).toEqual(['p2']);
    expect(s.phase).toBe('lancio');
  });

  it('salta turno durante una decisione: vale come tempo scaduto', () => {
    let s = run(rollTo(newGame('squadre', 2, senzaAsta('squadre')), { p1: tile('edicola') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    s = reduce(s, { type: 'SKIP_TURN', at: 300 }, C);
    expect(s.phase).toBe('riepilogo');
    expect(seat(s, 'p1').businesses).toEqual([]);
  });
});

describe('robustezza', () => {
  it('ignora le azioni fuori fase o della pedina sbagliata', () => {
    const lancio = newGame('squadre', 2);
    expect(reduce(lancio, { type: 'NEXT', at: 10 }, C)).toBe(lancio);
    expect(reduce(lancio, { type: 'ARRIVE', at: 10 }, C)).toBe(lancio);
    expect(reduce(lancio, { type: 'TIMEOUT', at: 10 }, C)).toBe(lancio);
    const decisione = run(rollTo(lancio, { p1: tile('fornitore') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    expect(reduce(decisione, { type: 'ANSWER', at: 300, seatId: 'p2', choice: 0 }, C)).toBe(decisione);
    expect(reduce(decisione, { type: 'ANSWER', at: 300, seatId: 'p1', choice: 9 }, C)).toBe(decisione);
    expect(reduce(decisione, { type: 'BANK', at: 300, seatId: 'p2', amount: 1000 }, C)).toBe(decisione);
    expect(reduce(decisione, { type: 'BUY_DECISION', at: 300, seatId: 'p1', buy: true }, C)).toBe(decisione);
    expect(reduce(decisione, { type: 'ROLL', at: 300 }, C)).toBe(decisione);
  });

  it('non modifica mai lo stato ricevuto (funzione pura)', () => {
    const prima = newGame('individuale', 4);
    const fotografia = JSON.stringify(prima);
    const dopo = reduce(prima, { type: 'ROLL', at: 100 }, C);
    expect(dopo).not.toBe(prima);
    expect(JSON.stringify(prima)).toBe(fotografia);
  });

  it('stesso seme e stesse azioni = stessa partita', () => {
    const gioca = () =>
      run(newGame('individuale', 4), [
        { type: 'ROLL', at: 100 },
        { type: 'ARRIVE', at: 200 },
        { type: 'TIMEOUT', at: 40_000 },
        { type: 'NEXT', at: 41_000 },
        { type: 'ROLL', at: 42_000 },
      ]);
    expect(gioca()).toEqual(gioca());
  });

  it('lo stato si può salvare e ricaricare come JSON senza perdere nulla', () => {
    const s = run(newGame('individuale', 4), [
      { type: 'ROLL', at: 100 },
      { type: 'ARRIVE', at: 200 },
    ]);
    const ricaricato = JSON.parse(JSON.stringify(s)) as GameState;
    expect(ricaricato).toEqual(s);
    expect(reduce(ricaricato, { type: 'TIMEOUT', at: 40_000 }, C)).toEqual(reduce(s, { type: 'TIMEOUT', at: 40_000 }, C));
  });
});

describe('annulla ultima mossa e orologio', () => {
  it('elapsedAt conta il tempo dopo l\'ultima azione, ma non in pausa', () => {
    const s = reduce(newGame('squadre', 2), { type: 'ROLL', at: 4000 }, C);
    expect(elapsedAt(s, 10_000)).toBe(10_000);
    const inPausa = reduce(s, { type: 'PAUSE', at: 12_000 }, C);
    expect(elapsedAt(inPausa, 99_000)).toBe(12_000);
  });

  it('una partita ricaricata riparte in pausa e non conta il tempo a pagina chiusa', () => {
    const s = reduce(newGame('squadre', 2), { type: 'ROLL', at: 4000 }, C);
    const ripresa = resumeSaved(s, 3_600_000);
    expect(ripresa.clock.paused).toBe(true);
    expect(elapsedAt(ripresa, 3_700_000)).toBe(4000);
    const ripartita = reduce(ripresa, { type: 'RESUME', at: 3_800_000 }, C);
    expect(elapsedAt(ripartita, 3_801_000)).toBe(5000);
    expect(checkInvariants(ripartita, C)).toEqual([]);
    const finita = reduce(s, { type: 'END_NOW', at: 5000 }, C);
    expect(resumeSaved(finita, 9_000_000)).toBe(finita);
  });

  it('annullare riporta allo stato precedente e fa ripartire l\'orologio da adesso', () => {
    const prima = run(rollTo(newGame('squadre', 2), { p1: tile('fornitore') }, 100), [{ type: 'ARRIVE', at: 200 }]);
    const dopo = reduce(prima, { type: 'BANK', at: 5000, seatId: 'p1', amount: 2000 }, C);
    let storia = pushHistory([], prima, 'BANK');
    storia = pushHistory(storia, dopo, 'NEXT'); // i passaggi automatici non entrano nella cronologia
    expect(storia).toHaveLength(1);
    const annullato = undoLast(storia, 60_000);
    expect(annullato?.history).toEqual([]);
    expect(annullato?.state.phase).toBe('decisione');
    expect(seat(annullato!.state, 'p1').debt).toBe(0);
    // il minuto passato nel frattempo non viene contato
    expect(elapsedAt(annullato!.state, 60_000)).toBe(prima.clock.elapsedMs);
    expect(undoLast([], 1)).toBeNull();
  });

  it('dopo un annulla il dado dà lo stesso risultato (niente lanci ripetuti finché esce il numero giusto)', () => {
    const prima = newGame('squadre', 2);
    const a = reduce(prima, { type: 'ROLL', at: 100 }, C);
    const b = reduce(undoLast(pushHistory([], prima, 'ROLL'), 900)!.state, { type: 'ROLL', at: 1000 }, C);
    expect(b.turns.p1.dice).toEqual(a.turns.p1.dice);
  });

  it('la cronologia tiene solo le ultime mosse', () => {
    let storia = pushHistory([], newGame('squadre', 2), 'ROLL', 3);
    for (let i = 0; i < 10; i++) storia = pushHistory(storia, newGame('squadre', 2), 'ROLL', 3);
    expect(storia).toHaveLength(3);
  });
});

describe('togliere una pedina a partita in corso', () => {
  /** Individuale a 3: p2 possiede il bar, p1 ci arriva e paga lo scontrino; poi si torna al lancio. */
  function conScontrino(): GameState {
    let s = give(newGame('individuale', 3), 'p2', 'bar');
    s = rollTo(s, { p1: tile('bar') }, 100);
    s = run(s, [{ type: 'ARRIVE', at: 200 }]);
    for (let i = 0; i < 5 && s.phase !== 'lancio'; i++) {
      const dopo = reduce(s, { type: s.phase === 'riepilogo' ? 'NEXT' : 'SKIP_TURN', at: 300 + i }, C);
      if (dopo === s) break;
      s = dopo;
    }
    return s;
  }

  it('prima del lancio: le attività tornano libere, la pedina esce e i conti tornano', () => {
    const prima = conScontrino();
    expect(prima.phase).toBe('lancio');
    expect(seat(prima, 'p2').flows.scontrinoIncassato).toBeGreaterThan(0);
    const s = reduce(prima, { type: 'REMOVE_SEAT', at: 1000, seatId: 'p2' }, C);
    expect(s.seats.map((x) => x.id)).toEqual(['p1', 'p3']);
    expect(s.active).toEqual(['p1', 'p3']);
    expect(s.retired?.map((x) => x.id)).toEqual(['p2']);
    expect(s.retired?.[0].businesses).toEqual([]);
    expect(s.answers.some((a) => a.seatId === 'p2')).toBe(false);
    expect(checkInvariants(s, C)).toEqual([]);
    // Il bar si può ricomprare: nessuno lo possiede più.
    expect(s.seats.some((x) => x.businesses.includes('bar'))).toBe(false);
    // La partita va avanti con gli altri due.
    const dopo = rollTo(s, { p1: tile('edicola') }, 2000);
    expect(dopo.phase).toBe('movimento');
    expect(Object.keys(dopo.turns).sort()).toEqual(['p1', 'p3']);
  });

  it('funziona anche in pausa, ma mai a turno in corso, mai per l\'ultima pedina e mai per chi non c\'è', () => {
    const s = newGame('individuale', 2);
    const inPausa = reduce(s, { type: 'PAUSE', at: 10 }, C);
    expect(reduce(inPausa, { type: 'REMOVE_SEAT', at: 20, seatId: 'p1' }, C).seats.map((x) => x.id)).toEqual(['p2']);
    const inMovimento = rollTo(s, {}, 100);
    expect(reduce(inMovimento, { type: 'REMOVE_SEAT', at: 200, seatId: 'p1' }, C)).toBe(inMovimento);
    expect(reduce(s, { type: 'REMOVE_SEAT', at: 20, seatId: 'nessuno' }, C)).toBe(s);
    const solo = reduce(s, { type: 'REMOVE_SEAT', at: 20, seatId: 'p1' }, C);
    expect(reduce(solo, { type: 'REMOVE_SEAT', at: 30, seatId: 'p2' }, C)).toBe(solo);
  });

  it('Squadre: il turno passa alla squadra giusta', () => {
    const s = newGame('squadre', 3);
    // Tocca a p1: si toglie p1 e il turno passa a p2, sempre nello stesso round.
    const a = reduce(s, { type: 'REMOVE_SEAT', at: 10, seatId: 'p1' }, C);
    expect(a).toMatchObject({ active: ['p2'], turnIndex: 0, round: 1, phase: 'lancio' });
    // Tocca a p1: si toglie p3 (dopo nel giro), non cambia niente per p1.
    const b = reduce(s, { type: 'REMOVE_SEAT', at: 10, seatId: 'p3' }, C);
    expect(b).toMatchObject({ active: ['p1'], turnIndex: 0 });
    // Tocca all'ultima squadra del giro e si toglie proprio lei: comincia il round dopo.
    const ultima = patch(s, (x) => {
      x.turnIndex = 2;
      x.active = ['p3'];
    });
    const c = reduce(ultima, { type: 'REMOVE_SEAT', at: 10, seatId: 'p3' }, C);
    expect(c).toMatchObject({ active: ['p1'], turnIndex: 0, round: 2 });
    // Tocca a p3 e si toglie p1 (già passata): l'indice scala di uno.
    const d = reduce(ultima, { type: 'REMOVE_SEAT', at: 10, seatId: 'p1' }, C);
    expect(d).toMatchObject({ active: ['p3'], turnIndex: 1 });
    for (const x of [a, b, c, d]) expect(checkInvariants(x, C)).toEqual([]);
  });
});
