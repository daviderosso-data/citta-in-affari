import type { Business, Investment, Question } from '../game/types';
import { euro, euroPreciso, numero } from '../lib/formato';

// Gli investimenti che il proprietario può fare in una sua attività (uno per turno, ognuno una
// volta sola per attività). Prima di sapere l'effetto arriva una domanda di calcolo:
// risposta giusta, effetto pieno; sbagliata, effetto dimezzato.
//
// Due famiglie:
//   qualità  -> punti qualità positivi: alzando il prezzo si perdono meno clienti
//   quantità -> più clienti, ma punti qualità negativi: i clienti guardano di più al prezzo
//
// Tutti gli effetti sono numeri pari, così la metà è sempre un numero intero.
// Il costo è una percentuale del prezzo di listino dell'attività, arrotondata ai 100 €.

export const INVESTIMENTI: Investment[] = [
  {
    id: 'esperto',
    name: 'Dipendente esperto',
    family: 'qualita',
    text: 'Un professionista molto bravo. I clienti accettano prezzi più alti, ma lo stipendio alza i costi fissi.',
    costPct: 6,
    customersPct: 0,
    variableCostPct: 0,
    fixedCostsPct: 10,
    quality: 12,
  },
  {
    id: 'social',
    name: 'Campagna social',
    family: 'qualita',
    text: 'Foto e video curati: l\'attività si fa un nome e arriva qualche cliente in più.',
    costPct: 6,
    customersPct: 10,
    variableCostPct: 0,
    fixedCostsPct: 0,
    quality: 4,
  },
  {
    id: 'locale',
    name: 'Locale rinnovato',
    family: 'qualita',
    text: 'Arredi nuovi e ambiente curato: chi entra è disposto a spendere di più.',
    costPct: 7,
    customersPct: 0,
    variableCostPct: 0,
    fixedCostsPct: 0,
    quality: 10,
  },
  {
    id: 'insegna',
    name: 'Nuova insegna',
    family: 'quantita',
    text: 'Si vede da lontano: entra molta più gente, anche di passaggio, che però guarda al prezzo.',
    costPct: 8,
    customersPct: 20,
    variableCostPct: 0,
    fixedCostsPct: 0,
    quality: -4,
  },
  {
    id: 'volantini',
    name: 'Volantini e offerte',
    family: 'quantita',
    text: 'Pubblicità nel quartiere: qualche cliente in più, attirato dalle offerte.',
    costPct: 4,
    customersPct: 10,
    variableCostPct: 0,
    fixedCostsPct: 0,
    quality: -2,
  },
  {
    id: 'macchinari',
    name: 'Macchinari più veloci',
    family: 'quantita',
    text: 'Si servono più clienti e si spreca meno materiale. Il servizio diventa più di serie.',
    costPct: 10,
    customersPct: 10,
    variableCostPct: -20,
    fixedCostsPct: 0,
    quality: -2,
  },
];

/** Mette la risposta giusta per prima e aggiunge 3 risposte sbagliate tutte diverse. */
function opzioni(corretta: number, sbagliate: number[], formato: (n: number) => string): string[] {
  const testi = [formato(corretta)];
  for (const n of sbagliate) {
    const t = formato(n);
    if (!testi.includes(t)) testi.push(t);
    if (testi.length === 4) break;
  }
  // Rete di sicurezza: se gli errori tipici coincidono, aggiungo valori vicini.
  let passo = 1;
  while (testi.length < 4) {
    const t = formato(corretta + passo * Math.max(1, Math.round(Math.abs(corretta) / 10)));
    if (!testi.includes(t)) testi.push(t);
    passo = passo > 0 ? -passo : -passo + 1;
  }
  return testi;
}

const conSegno = (n: number) => (n > 0 ? '+' : '') + euro(n);

/**
 * Domande su un investimento in una certa attività. Usano i numeri di listino dell'attività:
 * la risposta non compare mai nella scheda dell'investimento.
 */
export function domandeInvestimento(inv: Investment, b: Business, cost: number): Question[] {
  const domande: Question[] = [];
  const margine = b.servicePrice - b.variableCost;

  if (inv.customersPct > 0) {
    const nuovi = Math.round((b.customers * inv.customersPct) / 100);
    if ((b.customers * inv.customersPct) % 100 === 0) {
      domande.push({
        id: `inv-clienti/${inv.id}/${b.id}`,
        topic: 'percentuali',
        text: `${inv.name}: i clienti di ${b.name} aumentano del ${inv.customersPct}%. Oggi sono ${numero(b.customers)} a giro. Quanti diventano?`,
        // Errori tipici: dare solo l'aumento, sommare la percentuale come numero, raddoppiare l'aumento.
        options: opzioni(b.customers + nuovi, [nuovi, b.customers + inv.customersPct, b.customers + 2 * nuovi, b.customers - nuovi], numero),
        correct: 0,
        explanation: `Il ${inv.customersPct}% di ${numero(b.customers)} è ${numero(nuovi)}. ${numero(b.customers)} + ${numero(nuovi)} = ${numero(b.customers + nuovi)} clienti.`,
      });
    }
    // Conviene? Guadagno in più dopo 2 giri, tolto il costo.
    const inPiu = nuovi * margine;
    const dopoDue = 2 * inPiu - cost;
    domande.push({
      id: `inv-rientro/${inv.id}/${b.id}`,
      topic: 'investimento',
      text: `${inv.name} costa ${euro(cost)} e porta ${numero(nuovi)} clienti in più a giro. Ogni cliente lascia ${euro(margine)} (prezzo meno costo). Dopo 2 giri, tolto il costo, quanto avete guadagnato?`,
      // Errori tipici: dimenticare il costo, contare un giro solo, sommare il costo invece di toglierlo.
      options: opzioni(dopoDue, [2 * inPiu, inPiu - cost, 2 * inPiu + cost, inPiu], conSegno),
      correct: 0,
      explanation: `Ogni giro: ${numero(nuovi)} × ${euro(margine)} = ${euro(inPiu)}. In 2 giri ${euro(2 * inPiu)}. Tolto il costo: ${euro(2 * inPiu)} - ${euro(cost)} = ${conSegno(dopoDue)}.`,
    });
  }

  if (inv.variableCostPct < 0) {
    const variabili = b.customers * b.variableCost;
    const risparmio = Math.round((variabili * -inv.variableCostPct) / 100);
    if ((variabili * inv.variableCostPct) % 100 === 0) {
      domande.push({
        id: `inv-variabili/${inv.id}/${b.id}`,
        topic: 'sconti',
        text: `${inv.name}: i costi variabili di ${b.name} scendono del ${-inv.variableCostPct}%. Oggi sono ${euro(variabili)} a giro. Quanto diventano?`,
        options: opzioni(variabili - risparmio, [risparmio, variabili + inv.variableCostPct, variabili - 2 * risparmio, variabili + risparmio], euro),
        correct: 0,
        explanation: `Il ${-inv.variableCostPct}% di ${euro(variabili)} è ${euro(risparmio)}. ${euro(variabili)} - ${euro(risparmio)} = ${euro(variabili - risparmio)}.`,
      });
    }
  }

  if (inv.fixedCostsPct > 0 && (b.fixedCosts * inv.fixedCostsPct) % 100 === 0) {
    const aumento = (b.fixedCosts * inv.fixedCostsPct) / 100;
    domande.push({
      id: `inv-fissi/${inv.id}/${b.id}`,
      topic: 'percentuali',
      text: `${inv.name}: i costi fissi di ${b.name} aumentano del ${inv.fixedCostsPct}%. Oggi sono ${euro(b.fixedCosts)} a giro. Quanto diventano?`,
      options: opzioni(b.fixedCosts + aumento, [aumento, b.fixedCosts + inv.fixedCostsPct, b.fixedCosts + 2 * aumento, b.fixedCosts - aumento], euro),
      correct: 0,
      explanation: `Il ${inv.fixedCostsPct}% di ${euro(b.fixedCosts)} è ${euro(aumento)}. ${euro(b.fixedCosts)} + ${euro(aumento)} = ${euro(b.fixedCosts + aumento)}.`,
    });
  }

  if (inv.quality > 0) {
    // Con più qualità si può alzare il prezzo: quanto paga un cliente con il prezzo a +20%?
    const aumento = b.servicePrice * 0.2;
    domande.push({
      id: `inv-prezzo/${inv.id}/${b.id}`,
      topic: 'percentuali',
      text: `${inv.name}: con più qualità potete alzare i prezzi. Oggi a ${b.name} un cliente paga ${euro(b.servicePrice)}. Con il prezzo aumentato del 20%, quanto paga?`,
      options: opzioni(
        b.servicePrice + aumento,
        [b.servicePrice + aumento / 2, b.servicePrice + 2 * aumento, b.servicePrice + 20, b.servicePrice - aumento],
        euroPreciso,
      ),
      correct: 0,
      explanation: `Il 20% di ${euro(b.servicePrice)} è ${euroPreciso(aumento)}. ${euro(b.servicePrice)} + ${euroPreciso(aumento)} = ${euroPreciso(b.servicePrice + aumento)}.`,
    });
  }

  return domande;
}
