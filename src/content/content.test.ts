import { describe, expect, it } from 'vitest';
import { MAZZO_GENERICO as C, regoleDefault } from './index';
import type { Business, Question, TileKind } from '../game/types';
import { DOMANDE_BONUS } from './domandeBonus';
import { euro, euroPreciso } from '../lib/formato';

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
    expect(conta('attivita')).toBe(16);
    expect(conta('via')).toBe(1);
    expect(conta('imprevisto')).toBe(5);
    expect(conta('fornitore')).toBe(2);
    expect(conta('sosta')).toBe(0);
  });

  it('con il Via nell\'angolo in alto a sinistra: imprevisti negli altri 3 angoli e a metà dei lati corti, fornitori a metà dei lati lunghi', () => {
    // Sullo schermo l'anello è 9 × 5 e il Via occupa il posto 0 (vedi src/ui/Tabellone.tsx):
    // il posto di una casella è quindi il suo numero nel percorso.
    const dove = (kind: TileKind) => C.board.map((t, i) => (t.kind === kind ? i : -1)).filter((n) => n >= 0);
    expect(dove('via')).toEqual([0]);
    expect(dove('imprevisto')).toEqual([8, 10, 12, 20, 22]);
    expect(dove('fornitore')).toEqual([4, 16]);
  });

  it('le attività si incontrano in ordine di prezzo', () => {
    const prezzi = C.board.filter((t) => t.kind === 'attivita').map((t) => C.businesses.find((b) => b.id === t.businessId)!.price);
    expect(prezzi).toEqual([...prezzi].sort((a, b) => a - b));
  });

  it('ogni attività compare una volta sola sul tabellone', () => {
    const ids = C.board.filter((t) => t.kind === 'attivita').map((t) => t.businessId);
    expect(new Set(ids).size).toBe(16);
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
  it('domande facili del vecchio mazzo bonus: almeno 40, ben formate e con id unici', () => {
    expect(DOMANDE_BONUS.length).toBeGreaterThanOrEqual(40);
    DOMANDE_BONUS.forEach(controllaDomanda);
    expect(new Set(DOMANDE_BONUS.map((q) => q.id)).size).toBe(DOMANDE_BONUS.length);
  });

  it('quiz a raffica: almeno 100 domande veloci, ben formate, brevi da leggere', () => {
    expect(C.rapidQuestions.length).toBeGreaterThanOrEqual(100);
    C.rapidQuestions.forEach(controllaDomanda);
    expect(new Set(C.rapidQuestions.map((q) => q.id)).size).toBe(C.rapidQuestions.length);
    for (const q of C.rapidQuestions) {
      expect(q.text.length, q.id).toBeLessThanOrEqual(72);
      expect(Math.max(...q.options.map((o) => o.length)), q.id).toBeLessThanOrEqual(20);
    }
    // Una parte viene dal vecchio mazzo delle domande bonus.
    expect(C.rapidQuestions.some((q) => q.id.startsWith('bon-'))).toBe(true);
    const argomenti = new Set(C.rapidQuestions.map((q) => q.topic));
    for (const t of ['percentuali', 'sconti', 'ricavi-costi-utile', 'proporzioni']) {
      expect(argomenti.has(t as Question['topic']), t).toBe(true);
    }
  });

  it('imprevisti: almeno 16 domande difficili, ben formate, su tutti gli argomenti di base', () => {
    expect(C.chanceQuestions.length).toBeGreaterThanOrEqual(16);
    C.chanceQuestions.forEach(controllaDomanda);
    expect(new Set(C.chanceQuestions.map((q) => q.id)).size).toBe(C.chanceQuestions.length);
    const argomenti = new Set(C.chanceQuestions.map((q) => q.topic));
    for (const t of ['percentuali', 'sconti', 'ricavi-costi-utile', 'tasse', 'prestiti', 'proporzioni']) {
      expect(argomenti.has(t as Question['topic']), t).toBe(true);
    }
  });

  it('quesiti del fornitore ben formati, con almeno 4 domande per ogni livello di sconto (10, 20, 30%)', () => {
    C.supplierQuestions.forEach(controllaDomanda);
    expect(new Set(C.supplierQuestions.map((q) => q.id)).size).toBe(C.supplierQuestions.length);
    for (const sconto of [10, 20, 30]) {
      expect(C.supplierQuestions.filter((q) => q.discountPct === sconto).length, `sconto ${sconto}%`).toBeGreaterThanOrEqual(4);
    }
    expect(C.supplierQuestions.every((q) => [10, 20, 30].includes(q.discountPct))).toBe(true);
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

describe('investimenti', () => {
  it('catalogo: almeno 3 in qualità e 3 in quantità, con effetti pari (la metà è un numero intero)', () => {
    expect(new Set(C.investments.map((i) => i.id)).size).toBe(C.investments.length);
    const qualita = C.investments.filter((i) => i.family === 'qualita');
    const quantita = C.investments.filter((i) => i.family === 'quantita');
    expect(qualita.length).toBeGreaterThanOrEqual(3);
    expect(quantita.length).toBeGreaterThanOrEqual(3);
    // Qualità: punti positivi. Quantità: più clienti e punti negativi.
    qualita.forEach((i) => expect(i.quality, i.id).toBeGreaterThan(0));
    quantita.forEach((i) => {
      expect(i.quality, i.id).toBeLessThan(0);
      expect(i.customersPct, i.id).toBeGreaterThan(0);
    });
    for (const i of C.investments) {
      for (const n of [i.quality, i.customersPct, i.variableCostPct, i.fixedCostsPct]) expect(Math.abs(n % 2), i.id).toBe(0);
      expect(i.costPct, i.id).toBeGreaterThan(0);
      expect(i.costPct, i.id).toBeLessThanOrEqual(10);
      expect(i.text.length, i.id).toBeLessThanOrEqual(120);
    }
  });

  it('domande: almeno una per ogni investimento in ogni attività, ben formate e senza numeri con la virgola strani', () => {
    const rules = regoleDefault('squadre');
    for (const b of C.businesses) {
      for (const inv of C.investments) {
        const costo = Math.max(rules.investStep, Math.round((b.price * inv.costPct) / 100 / rules.investStep) * rules.investStep);
        const domande = C.investmentQuestions(inv, b, costo);
        expect(domande.length, `${inv.id}/${b.id}`).toBeGreaterThanOrEqual(1);
        domande.forEach(controllaDomanda);
        for (const q of domande) {
          expect(q.id.startsWith('inv-'), q.id).toBe(true);
          expect(q.text.length, q.id).toBeLessThanOrEqual(230);
        }
      }
    }
  });

  it('le risposte giuste sono calcolate dalla scheda dell\'attività', () => {
    const salone = C.businesses.find((b) => b.id === 'salone')!;
    const insegna = C.investments.find((i) => i.id === 'insegna')!;
    const domande = C.investmentQuestions(insegna, salone, 600);
    // 105 clienti + 20% = 126
    const clienti = domande.find((q) => q.id.startsWith('inv-clienti'))!;
    expect(clienti.options[clienti.correct]).toBe('126');
    // 21 clienti in più × (40 - 10) € = 630 € a giro; in 2 giri 1.260 €, meno 600 € di costo
    const rientro = domande.find((q) => q.id.startsWith('inv-rientro'))!;
    expect(rientro.options[rientro.correct]).toBe(`+${euro(660)}`);
    const bar = C.businesses.find((b) => b.id === 'bar')!;
    const locale = C.investments.find((i) => i.id === 'locale')!;
    const prezzo = C.investmentQuestions(locale, bar, 600).find((q) => q.id.startsWith('inv-prezzo'))!;
    expect(prezzo.options[prezzo.correct]).toBe(euroPreciso(6));
    expect(euroPreciso(5.5)).toBe(`5,50${' '}€`);
    expect(euroPreciso(1234.5)).toBe(`1.234,50${' '}€`);
    expect(euroPreciso(44)).toBe(euro(44));
  });
});

describe('eventi', () => {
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
    expect(squadre.maxMinutes).toBe(43);
    expect(individuale.maxMinutes).toBe(45);
    for (const r of [squadre, individuale]) {
      expect(r).toMatchObject({
        startingCash: 10000,
        salary: 1000,
        taxRatePct: 20,
        loanRatePct: 10,
        loanStep: 1000,
        loanMax: 5000,
        purchaseDiscountPct: 10,
        chanceBonus: 500,
        chanceMalus: 300,
        level: 1,
      });
      const { progressiveTax, auction, rapidQuiz, ownerPricing, investments, ...futuri } = r.features;
      expect(ownerPricing).toBe(true);
      expect(investments).toBe(true);
      expect(r).toMatchObject({ priceLevels: 2, priceStepPct: 10, priceCustomersPct: 15, investStep: 100, investWrongPct: 50 });
      expect(progressiveTax).toBe(true);
      expect(auction).toBe(true);
      expect(rapidQuiz).toBe(true);
      expect(r).toMatchObject({ auctionBasePct: 50, auctionStep: 200, rapidSeconds: 30, rapidStepPct: 5, rapidMaxPct: 25 });
      expect(Object.values(futuri).every((v) => v === false)).toBe(true);
      // Scaglioni in ordine crescente, l'ultimo senza limite, fino al 43%.
      const soglie = r.taxBrackets.map((b) => b.upTo);
      expect(soglie[soglie.length - 1]).toBeNull();
      expect(soglie.slice(0, -1)).toEqual([...soglie.slice(0, -1)].sort((a, b) => (a ?? 0) - (b ?? 0)));
      expect(r.taxBrackets.map((b) => b.ratePct)).toEqual([23, 33, 43]);
    }
    expect(squadre.decisionSeconds).toBe(45);
    expect(individuale.decisionSeconds).toBe(30);
    expect(squadre.turnSeconds).toBe(60);
    expect(individuale.turnSeconds).toBe(45);
  });
});

describe('illustrazioni delle attività', () => {
  it('ogni illustrazione elencata è di qualcosa che esiste nel gioco, e il suo file c\'è', async () => {
    const { existsSync } = await import('node:fs');
    const { ILLUSTRAZIONI } = await import('./illustrazioni');
    // Attività, tipi di casella, eventi di mercato, investimenti ("inv-" + id), più banca e asta.
    const conosciuti = new Set<string>([
      ...C.businesses.map((b) => b.id),
      ...C.board.map((t) => t.kind),
      ...C.events.map((e) => e.id),
      ...C.investments.map((inv) => `inv-${inv.id}`),
      'banca',
      'asta',
    ]);
    for (const id of ILLUSTRAZIONI) {
      expect(conosciuti.has(id), `"${id}" non è un'attività, una casella, un evento o un investimento`).toBe(true);
      expect(existsSync(`public/illustrazioni/${id}.webp`), `manca public/illustrazioni/${id}.webp`).toBe(true);
    }
  });

  it('ogni evento di mercato e ogni investimento ha la sua illustrazione', async () => {
    const { ILLUSTRAZIONI } = await import('./illustrazioni');
    for (const e of C.events) expect(ILLUSTRAZIONI.has(e.id), `manca il disegno di ${e.id}`).toBe(true);
    for (const inv of C.investments) expect(ILLUSTRAZIONI.has(`inv-${inv.id}`), `manca il disegno di inv-${inv.id}`).toBe(true);
  });
});
