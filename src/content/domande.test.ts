import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { C, newGame, rollTo, run, tile } from '../game/testkit';
import {
  controllaDomanda,
  contenutoPartita,
  DOMANDE_DI_PARTENZA,
  domandePartita,
  leggiFileDomande,
  MAZZO_GENERICO,
  MIN_DOMANDE,
  SCONTO_FORNITORE,
  type DomandaArchivio,
} from '.';
import { ESEMPIO_DOMANDE, ESEMPIO_JSON, istruzioniLlm } from './domandeEsempio';

const buona = {
  tipo: 'raffica',
  difficolta: 'facile',
  argomento: 'percentuali',
  testo: 'Quanto è il 50% di 30 €?',
  risposte: ['10 €', '15 €', '20 €', '25 €'],
  giusta: '15 €',
  spiegazione: 'La metà di 30 è 15.',
};

function archivio(n: number, tipo: DomandaArchivio['tipo'], difficolta: DomandaArchivio['difficolta']): DomandaArchivio[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `${tipo}-${difficolta}-${i}`,
    tipo,
    difficolta,
    argomento: 'sconti',
    testo: `Domanda ${tipo} ${difficolta} numero ${i}`,
    opzioni: ['1 €', '2 €', '3 €', '4 €'],
    corretta: 1,
    spiegazione: '',
  }));
}

describe('archivio delle domande', () => {
  it('le domande già pronte rispettano tutti i limiti e hanno tutte una difficoltà', () => {
    expect(DOMANDE_DI_PARTENZA).toHaveLength(
      MAZZO_GENERICO.chanceQuestions.length + MAZZO_GENERICO.supplierQuestions.length + MAZZO_GENERICO.rapidQuestions.length,
    );
    for (const { id, ...d } of DOMANDE_DI_PARTENZA) {
      expect(controllaDomanda(d), id).toEqual({ domanda: d });
    }
    // Il fornitore tiene lo stesso sconto di prima.
    for (const q of MAZZO_GENERICO.supplierQuestions) {
      const d = DOMANDE_DI_PARTENZA.find((x) => x.id === q.id)!;
      expect(SCONTO_FORNITORE[d.difficolta]).toBe(q.discountPct);
    }
  });

  it('una domanda del file: giusta come testo o come numero da 1, nomi alla buona', () => {
    const esito = controllaDomanda(buona);
    expect(esito).toEqual({
      domanda: { tipo: 'raffica', difficolta: 'facile', argomento: 'percentuali', testo: buona.testo, opzioni: buona.risposte, corretta: 1, spiegazione: buona.spiegazione },
    });
    expect(controllaDomanda({ ...buona, giusta: 2 })).toEqual(esito);
    const allaBuona = controllaDomanda({ ...buona, tipo: 'Raffica', difficoltà: 'media', difficolta: undefined, argomento: 'Interessi', giusta: ' 15  € ' });
    expect('domanda' in allaBuona && allaBuona.domanda).toMatchObject({ difficolta: 'normale', argomento: 'prestiti', corretta: 1 });
  });

  it('una domanda sbagliata dice che cosa non va', () => {
    const errore = (x: object) => {
      const e = controllaDomanda({ ...buona, ...x });
      return 'errore' in e ? e.errore : '';
    };
    expect(errore({ tipo: 'bonus' })).toMatch(/tipo/);
    expect(errore({ difficolta: 'impossibile' })).toMatch(/difficoltà/);
    expect(errore({ argomento: 'storia' })).toMatch(/argomento/);
    expect(errore({ testo: 'x'.repeat(81) })).toMatch(/81 caratteri/);
    expect(errore({ tipo: 'imprevisto', testo: 'x'.repeat(81) })).toBe('');
    expect(errore({ risposte: ['1 €'] })).toMatch(/da 2 a 4/);
    expect(errore({ risposte: ['1 €', '2 €', '3 €', '4 €', '5 €'] })).toMatch(/da 2 a 4/);
    expect(errore({ risposte: ['10 €', '10 €', '20 €'] })).toMatch(/uguali/);
    expect(errore({ risposte: ['10 €', 'una risposta davvero troppo lunga'] })).toMatch(/troppo lunga/);
    expect(errore({ giusta: '99 €' })).toMatch(/giusta/);
    expect(errore({ giusta: 5 })).toMatch(/giusta/);
    expect(errore({ spiegazione: 'x'.repeat(201) })).toMatch(/spiegazione/);
  });

  it('il file JSON: lista, oggetto con "domande", segni ``` intorno, errori numerati', () => {
    expect(leggiFileDomande(JSON.stringify([buona])).buone).toHaveLength(1);
    expect(leggiFileDomande(JSON.stringify({ domande: [buona, buona] })).buone).toHaveLength(2);
    expect(leggiFileDomande('```json\n' + JSON.stringify([buona]) + '\n```').buone).toHaveLength(1);
    const misto = leggiFileDomande(JSON.stringify([buona, { ...buona, tipo: 'bonus' }]));
    expect(misto.buone).toHaveLength(1);
    expect(misto.errori).toEqual(['Domanda 2: il tipo deve essere imprevisto, fornitore o raffica.']);
    expect(leggiFileDomande('[{"tipo": ').errori[0]).toMatch(/JSON valido/);
    expect(leggiFileDomande('{"a": 1}').errori[0]).toMatch(/lista/);
  });

  it("l'esempio JSON e le istruzioni per l'LLM sono corretti, e la copia in docs è uguale", () => {
    const { buone, errori } = leggiFileDomande(ESEMPIO_JSON);
    expect(errori).toEqual([]);
    expect(buone).toHaveLength(ESEMPIO_DOMANDE.length);
    expect(new Set(buone.map((d) => d.tipo))).toEqual(new Set(['imprevisto', 'fornitore', 'raffica']));
    expect(new Set(buone.map((d) => d.difficolta))).toEqual(new Set(['facile', 'normale', 'difficile']));
    expect(istruzioniLlm()).toContain(ESEMPIO_JSON);
    expect(JSON.parse(readFileSync(new URL('../../docs/domande-esempio.json', import.meta.url), 'utf8'))).toEqual(ESEMPIO_DOMANDE);
  });
});

describe('domande di una partita', () => {
  it('senza domande proprie si usano quelle già pronte, filtrate per livello', () => {
    const tutte = domandePartita([], ['facile', 'normale', 'difficile']);
    expect(tutte.imprevisto).toHaveLength(MAZZO_GENERICO.chanceQuestions.length);
    expect(tutte.raffica).toHaveLength(MAZZO_GENERICO.rapidQuestions.length);
    expect(tutte.fornitore.map((q) => q.discountPct)).toEqual(MAZZO_GENERICO.supplierQuestions.map((q) => q.discountPct));
    const facili = domandePartita([], ['facile']);
    expect(facili.fornitore.every((q) => q.discountPct === SCONTO_FORNITORE.facile)).toBe(true);
    expect(facili.raffica.length).toBeLessThan(tutte.raffica.length);
    // Imprevisti facili non ce ne sono: si prendono tutti i livelli.
    expect(facili.imprevisto).toHaveLength(MAZZO_GENERICO.chanceQuestions.length);
  });

  it('con abbastanza domande proprie si usano solo quelle', () => {
    const mie = [...archivio(MIN_DOMANDE.imprevisto, 'imprevisto', 'facile'), ...archivio(2, 'fornitore', 'difficile')];
    const d = domandePartita(mie, ['facile']);
    expect(d.imprevisto.map((q) => q.id)).toEqual(mie.slice(0, MIN_DOMANDE.imprevisto).map((x) => x.id));
    expect(d.imprevisto[0].explanation).toBe('Risposta giusta: 2 €.');
    // Due sole domande del fornitore: si aggiungono quelle già pronte (del livello scelto).
    const proprie = <T extends { id: string }>(x: T[]) => x.filter((q) => q.id.startsWith('fornitore-'));
    expect(proprie(d.fornitore)).toHaveLength(0);
    const conDifficili = domandePartita(mie, ['facile', 'difficile']);
    expect(conDifficili.fornitore.length).toBeGreaterThan(2);
    expect(proprie(conDifficili.fornitore)).toHaveLength(2);
    expect(proprie(conDifficili.fornitore)[0].discountPct).toBe(SCONTO_FORNITORE.difficile);
  });

  it('il motore usa le domande della partita', () => {
    const mie = archivio(MIN_DOMANDE.imprevisto, 'imprevisto', 'normale');
    const domande = domandePartita(mie, ['normale']);
    const content = contenutoPartita('generico', domande);
    expect(contenutoPartita('generico', domande)).toBe(content);
    expect(contenutoPartita('generico', null)).toBe(MAZZO_GENERICO);
    expect(content.chanceQuestions.map((q) => q.id)).toEqual(mie.map((d) => d.id));
    // In una partita, chi arriva sull'imprevisto riceve una delle nostre domande.
    const conTabellone = { ...C, chanceQuestions: content.chanceQuestions };
    const s = run(rollTo(newGame('squadre', 2, {}, conTabellone), { p1: tile('imprevisto') }, 100, conTabellone), [{ type: 'ARRIVE', at: 200 }], conTabellone);
    const p = s.turns.p1.pending;
    expect(p).toMatchObject({ kind: 'domanda', source: 'imprevisto' });
    expect(mie.map((d) => d.id)).toContain(p && 'question' in p ? p.question?.id : '');
  });
});
