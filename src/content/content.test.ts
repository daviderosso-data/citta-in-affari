import { describe, expect, it } from 'vitest';
import { MAZZO_GENERICO as C, regoleDefault } from './index';
import type { Business, Question, TileKind } from '../game/types';
import { euro } from '../lib/formato';

/** Utile per giro di un'attività: incasso - costi variabili - costi fissi. */
function utileDi(b: Business): number {
  return b.customers * b.servicePrice - b.customers * b.variableCost - b.fixedCosts;
}

function conta(kind: TileKind): number {
  return C.board.filter((t) => t.kind === kind).length;
}

function controllaDomanda(q: Question): void {
  expect(q.text.length, q.id).toBeGreaterThan(10);
  expect(q.options, q.id).toHaveLength(4);
  expect(new Set(q.options).size, `${q.id}: opzioni doppie`).toBe(4);
  expect(q.correct, q.id).toBeGreaterThanOrEqual(0);
  expect(q.correct, q.id).toBeLessThan(4);
  expect(q.explanation.length, `${q.id}: manca la spiegazione`).toBeGreaterThan(10);
}

describe('tabellone', () => {
  it('ha 24 caselle con la composizione prevista', () => {
    expect(C.board).toHaveLength(24);
    expect(C.board[0].kind).toBe('via');
    expect(conta('attivita')).toBe(12);
    expect(conta('via')).toBe(1);
    expect(conta('banca')).toBe(2);
    expect(conta('imprevisto')).toBe(3);
    expect(conta('bonus')).toBe(3);
    expect(conta('fornitore')).toBe(2);
    expect(conta('sosta')).toBe(1);
  });

  it('ogni attività compare una volta sola sul tabellone', () => {
    const ids = C.board.filter((t) => t.kind === 'attivita').map((t) => t.businessId);
    expect(new Set(ids).size).toBe(12);
    expect([...ids].sort()).toEqual(C.businesses.map((b) => b.id).sort());
  });
});

describe('attività', () => {
  it('prezzi tra 3.000 e 9.000 €, tempo di rientro tra 3 e 6 giri', () => {
    for (const b of C.businesses) {
      const utile = utileDi(b);
      expect(b.price, b.id).toBeGreaterThanOrEqual(3000);
      expect(b.price, b.id).toBeLessThanOrEqual(9000);
      expect(utile, b.id).toBeGreaterThan(0);
      expect(b.price / utile, b.id).toBeGreaterThanOrEqual(3);
      expect(b.price / utile, b.id).toBeLessThanOrEqual(6);
      expect(b.receipt, b.id).toBeGreaterThan(0);
    }
  });

  it('il tempo di rientro è sempre un numero intero di giri (calcolo a mente)', () => {
    for (const b of C.businesses) {
      expect(Number.isInteger(b.price / utileDi(b)), b.id).toBe(true);
    }
  });

  it('ogni cliente lascia un margine e il punto di pareggio è un numero intero di clienti, sotto i clienti attuali', () => {
    for (const b of C.businesses) {
      const margine = b.servicePrice - b.variableCost;
      expect(margine, b.id).toBeGreaterThan(0);
      const pareggio = b.fixedCosts / margine;
      expect(Number.isInteger(pareggio), b.id).toBe(true);
      expect(pareggio, b.id).toBeLessThan(b.customers);
    }
  });
});

describe('domande', () => {
  it('almeno 40 domande bonus, tutte ben formate e con id unici', () => {
    expect(C.bonusQuestions.length).toBeGreaterThanOrEqual(40);
    C.bonusQuestions.forEach(controllaDomanda);
    expect(new Set(C.bonusQuestions.map((q) => q.id)).size).toBe(C.bonusQuestions.length);
  });

  it('le domande bonus coprono tutti gli argomenti di base', () => {
    const argomenti = new Set(C.bonusQuestions.map((q) => q.topic));
    for (const t of ['percentuali', 'sconti', 'ricavi-costi-utile', 'tasse', 'prestiti', 'proporzioni']) {
      expect(argomenti.has(t as Question['topic']), t).toBe(true);
    }
  });

  it('quesiti del fornitore ben formati', () => {
    expect(C.supplierQuestions.length).toBeGreaterThanOrEqual(8);
    C.supplierQuestions.forEach(controllaDomanda);
    expect(new Set(C.supplierQuestions.map((q) => q.id)).size).toBe(C.supplierQuestions.length);
  });

  it('domande d\'acquisto: ben formate per ogni attività, con la risposta giusta calcolata dalla scheda', () => {
    const { purchaseDiscountPct } = regoleDefault('squadre');
    for (const b of C.businesses) {
      const domande = C.purchaseQuestions(b, purchaseDiscountPct);
      expect(domande.length, b.id).toBeGreaterThanOrEqual(3);
      domande.forEach(controllaDomanda);
      const utile = domande.find((q) => q.id.startsWith('acq-utile'))!;
      expect(utile.options[utile.correct]).toBe(euro(utileDi(b)));
      const rientro = domande.find((q) => q.id.startsWith('acq-rientro'))!;
      expect(rientro.options[rientro.correct]).toBe(`${b.price / utileDi(b)} giri`);
      const incasso = domande.find((q) => q.id.startsWith('acq-incasso'))!;
      expect(incasso.options[incasso.correct]).toBe(euro(b.customers * b.servicePrice));
    }
  });
});

describe('imprevisti ed eventi', () => {
  it('carte imprevisto sia positive sia negative, fisse e in percentuale', () => {
    expect(C.cards.length).toBeGreaterThanOrEqual(10);
    const importi = C.cards.map((c) => (c.effect.kind === 'fisso' ? c.effect.amount : c.effect.pct));
    expect(importi.some((n) => n > 0)).toBe(true);
    expect(importi.some((n) => n < 0)).toBe(true);
    expect(C.cards.some((c) => c.effect.kind === 'percentuale')).toBe(true);
    expect(new Set(C.cards.map((c) => c.id)).size).toBe(C.cards.length);
  });

  it('almeno 8 eventi di mercato; le etichette usate esistono davvero', () => {
    expect(C.events.length).toBeGreaterThanOrEqual(8);
    const etichette = new Set(C.businesses.flatMap((b) => b.tags));
    for (const ev of C.events) {
      for (const e of ev.effects) {
        if ('tag' in e && e.tag) expect(etichette.has(e.tag), `${ev.id}: etichetta ${e.tag}`).toBe(true);
      }
    }
  });
});

describe('regole di default', () => {
  it('rispettano i valori del regolamento', () => {
    const squadre = regoleDefault('squadre');
    const individuale = regoleDefault('individuale');
    for (const r of [squadre, individuale]) {
      expect(r).toMatchObject({
        maxMinutes: 45,
        startingCash: 10000,
        salary: 1000,
        taxRatePct: 20,
        loanRatePct: 10,
        loanStep: 1000,
        loanMax: 5000,
        purchaseDiscountPct: 10,
        level: 1,
      });
      const { progressiveTax, ...futuri } = r.features;
      expect(progressiveTax).toBe(true);
      expect(Object.values(futuri).every((v) => v === false)).toBe(true);
      // Scaglioni in ordine crescente, l'ultimo senza limite, fino al 43%.
      const soglie = r.taxBrackets.map((b) => b.upTo);
      expect(soglie[soglie.length - 1]).toBeNull();
      expect(soglie.slice(0, -1)).toEqual([...soglie.slice(0, -1)].sort((a, b) => (a ?? 0) - (b ?? 0)));
      expect(r.taxBrackets.map((b) => b.ratePct)).toEqual([23, 33, 43]);
    }
    expect(squadre.decisionSeconds).toBe(45);
    expect(individuale.decisionSeconds).toBe(30);
  });
});
