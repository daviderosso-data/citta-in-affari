import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { C, newGame, rollTo, run, tile } from '../game/testkit';
import {
  componi,
  controllaDomanda,
  contenutoPartita,
  DIFFICOLTA,
  DOMANDE_DI_PARTENZA,
  domandePartita,
  leggiFileDomande,
  MAZZO_GENERICO,
  MIN_DOMANDE,
  MIX_LIVELLO,
  SCONTO_FORNITORE,
  type Difficolta,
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
  /** Un caso ripetibile, per i test. */
  function seme(n: number): () => number {
    let x = n;
    return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  }
  const conta = (lista: { difficolta: Difficolta }[]) =>
    Object.fromEntries(DIFFICOLTA.map((d) => [d, lista.filter((x) => x.difficolta === d).length])) as Record<Difficolta, number>;
  const tutte = (n: number) => [...archivio(n, 'raffica', 'facile'), ...archivio(n, 'raffica', 'normale'), ...archivio(n, 'raffica', 'difficile')];

  it('con domande in abbondanza, il miscuglio rispetta le percentuali del livello', () => {
    for (const livello of ['normale', 'difficile'] as const) {
      const scelte = componi(tutte(100), MIX_LIVELLO[livello], 10, seme(1));
      const c = conta(scelte);
      // Il gruppo più grande con le proporzioni giuste: 100 domande del livello principale.
      expect(scelte).toHaveLength(Math.floor(100 / 0.7));
      for (const d of DIFFICOLTA) expect(Math.abs(c[d] / scelte.length - MIX_LIVELLO[livello][d] / 100)).toBeLessThan(0.01);
    }
    // Normale: soprattutto normali, qualche facile, poche difficili. Difficile: il contrario.
    const n = conta(componi(tutte(100), MIX_LIVELLO.normale, 10, seme(2)));
    expect(n.normale).toBeGreaterThan(n.facile);
    expect(n.facile).toBeGreaterThan(n.difficile);
    expect(n.difficile).toBeGreaterThan(0);
    const d = conta(componi(tutte(100), MIX_LIVELLO.difficile, 10, seme(3)));
    expect(d.difficile).toBeGreaterThan(d.normale);
    expect(d.normale).toBeGreaterThan(d.facile);
    expect(d.facile).toBeGreaterThan(0);
  });

  it('con poche domande di una difficoltà si rispettano le proporzioni, e mai meno del minimo', () => {
    // Solo 3 difficili: il miscuglio difficile si ferma a 4 domande (3 difficili e 1 normale).
    const poche = [...archivio(50, 'raffica', 'facile'), ...archivio(50, 'raffica', 'normale'), ...archivio(3, 'raffica', 'difficile')];
    expect(conta(componi(poche, MIX_LIVELLO.difficile, 4, seme(4)))).toEqual({ facile: 0, normale: 1, difficile: 3 });
    // Con un minimo più alto si completa soprattutto con le normali.
    expect(conta(componi(poche, MIX_LIVELLO.difficile, 10, seme(4)))).toEqual({ facile: 1, normale: 6, difficile: 3 });
    // Nessuna difficile: le percentuali vanno a normali e facili.
    const senza = conta(componi(archivio(40, 'raffica', 'facile').concat(archivio(40, 'raffica', 'normale')), MIX_LIVELLO.difficile, 4, seme(5)));
    expect(senza.difficile).toBe(0);
    expect(senza.normale).toBeGreaterThan(senza.facile * 4);
    // Ogni domanda al massimo una volta, e il caso cambia quali escono.
    const a = componi(tutte(100), MIX_LIVELLO.normale, 10, seme(6)).map((q) => q.id);
    expect(new Set(a).size).toBe(a.length);
    expect(componi(tutte(100), MIX_LIVELLO.normale, 10, seme(7)).map((q) => q.id)).not.toEqual(a);
  });

  it('senza domande proprie si usano quelle già pronte, con il miscuglio del livello', () => {
    const livelloDi = (id: string) => DOMANDE_DI_PARTENZA.find((d) => d.id === id)!.difficolta;
    for (const livello of ['normale', 'difficile'] as const) {
      const p = domandePartita([], livello, seme(8));
      for (const tipo of ['imprevisto', 'fornitore', 'raffica'] as const) {
        expect(p[tipo].length).toBeGreaterThanOrEqual(MIN_DOMANDE[tipo]);
        const c = conta(p[tipo].map((q) => ({ difficolta: livelloDi(q.id) })));
        const principale = livello;
        // La difficoltà del livello è la più numerosa, se il tipo ne ha (la raffica non ha difficili).
        if (DOMANDE_DI_PARTENZA.some((d) => d.tipo === tipo && d.difficolta === principale)) {
          expect(c[principale]).toBe(Math.max(...Object.values(c)));
        }
      }
      expect(p.fornitore.every((q) => q.discountPct === SCONTO_FORNITORE[livelloDi(q.id)])).toBe(true);
    }
  });

  it('con abbastanza domande proprie si usano solo quelle', () => {
    const mie = [...archivio(MIN_DOMANDE.imprevisto, 'imprevisto', 'normale'), ...archivio(2, 'fornitore', 'difficile')];
    const d = domandePartita(mie, 'normale', seme(9));
    expect(d.imprevisto.map((q) => q.id).sort()).toEqual(mie.slice(0, MIN_DOMANDE.imprevisto).map((x) => x.id).sort());
    expect(d.imprevisto[0].explanation).toBe('Risposta giusta: 2 €.');
    // Due sole domande del fornitore: si aggiungono quelle già pronte.
    const proprie = <T extends { id: string }>(x: T[]) => x.filter((q) => q.id.startsWith('fornitore-'));
    const difficile = domandePartita(mie, 'difficile', seme(10));
    expect(difficile.fornitore.length).toBeGreaterThan(2);
    expect(proprie(difficile.fornitore)).toHaveLength(2);
    expect(proprie(difficile.fornitore)[0].discountPct).toBe(SCONTO_FORNITORE.difficile);
  });

  it('il motore usa le domande della partita', () => {
    const mie = archivio(MIN_DOMANDE.imprevisto, 'imprevisto', 'normale');
    const domande = domandePartita(mie, 'normale');
    const content = contenutoPartita('generico', domande);
    expect(contenutoPartita('generico', domande)).toBe(content);
    expect(contenutoPartita('generico', null)).toBe(MAZZO_GENERICO);
    expect(content.chanceQuestions.map((q) => q.id).sort()).toEqual(mie.map((d) => d.id).sort());
    // In una partita, chi arriva sull'imprevisto riceve una delle nostre domande.
    const conTabellone = { ...C, chanceQuestions: content.chanceQuestions };
    const s = run(rollTo(newGame('squadre', 2, {}, conTabellone), { p1: tile('imprevisto') }, 100, conTabellone), [{ type: 'ARRIVE', at: 200 }], conTabellone);
    const p = s.turns.p1.pending;
    expect(p).toMatchObject({ kind: 'domanda', source: 'imprevisto' });
    expect(mie.map((d) => d.id)).toContain(p && 'question' in p ? p.question?.id : '');
  });
});
