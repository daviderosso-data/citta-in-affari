import type { Business, Question } from '../game/types';
import { euro } from '../lib/formato';

// Domande di calcolo sulla scheda di un'attività, poste prima dell'acquisto.
// Le risposte sbagliate sono gli ERRORI TIPICI (es. dimenticare i costi fissi):
// così il commento finale può dire allo studente dove sbaglia.

/** Mette la risposta giusta per prima e aggiunge 3 risposte sbagliate tutte diverse. */
function opzioni(corretta: number, sbagliate: number[], formato: (n: number) => string): string[] {
  const scelte: number[] = [];
  for (const n of sbagliate) {
    if (n > 0 && n !== corretta && !scelte.includes(n)) scelte.push(n);
    if (scelte.length === 3) break;
  }
  // Rete di sicurezza: se gli errori tipici coincidono, aggiungo valori vicini.
  let passo = 1;
  while (scelte.length < 3) {
    const n = corretta + passo * Math.max(1, Math.round(corretta / 10));
    if (n > 0 && n !== corretta && !scelte.includes(n)) scelte.push(n);
    passo = passo > 0 ? -passo : -passo + 1;
  }
  return [corretta, ...scelte].map(formato);
}

const giri = (n: number) => (n === 1 ? '1 giro' : `${n} giri`);
const percento = (n: number) => `${n}%`;

export function domandeAcquisto(b: Business, scontoPct: number): Question[] {
  const utile = b.revenue - b.fixedCosts;
  const domande: Question[] = [];

  domande.push({
    id: `acq-utile/${b.id}`,
    topic: 'ricavi-costi-utile',
    text: `${b.name}: incasso ${euro(b.revenue)} e costi fissi ${euro(b.fixedCosts)} per giro. Qual è l'utile per giro?`,
    options: opzioni(utile, [b.revenue, b.revenue + b.fixedCosts, b.fixedCosts, utile + 500], euro),
    correct: 0,
    explanation: `Utile = incasso - costi fissi. ${euro(b.revenue)} - ${euro(b.fixedCosts)} = ${euro(utile)}.`,
  });

  if (utile > 0 && b.price % utile === 0) {
    const n = b.price / utile;
    domande.push({
      id: `acq-rientro/${b.id}`,
      topic: 'investimento',
      text: `${b.name}: prezzo ${euro(b.price)}, incasso ${euro(b.revenue)} e costi fissi ${euro(b.fixedCosts)} per giro. In quanti giri l'utile ripaga il prezzo?`,
      options: opzioni(n, [Math.round(b.price / b.revenue), n + 1, n - 1, n + 2], giri),
      correct: 0,
      explanation: `Utile per giro: ${euro(b.revenue)} - ${euro(b.fixedCosts)} = ${euro(utile)}. Prezzo ÷ utile: ${euro(b.price)} ÷ ${euro(utile)} = ${giri(n)}.`,
    });
  }

  const sconto = Math.round((b.price * scontoPct) / 100);
  domande.push({
    id: `acq-sconto/${b.id}`,
    topic: 'sconti',
    text: `${b.name} costa ${euro(b.price)}. Con lo sconto del ${scontoPct}% quanto la paghi?`,
    options: opzioni(b.price - sconto, [sconto, b.price - 100, b.price - 2 * sconto, b.price - scontoPct], euro),
    correct: 0,
    explanation: `Il ${scontoPct}% di ${euro(b.price)} è ${euro(sconto)}. ${euro(b.price)} - ${euro(sconto)} = ${euro(b.price - sconto)}.`,
  });

  const incidenza = (b.fixedCosts * 100) / b.revenue;
  if (Number.isInteger(incidenza)) {
    domande.push({
      id: `acq-incidenza/${b.id}`,
      topic: 'percentuali',
      text: `${b.name}: incasso ${euro(b.revenue)} e costi fissi ${euro(b.fixedCosts)} per giro. I costi fissi sono che percentuale dell'incasso?`,
      options: opzioni(incidenza, [100 - incidenza, incidenza + 10, incidenza - 10, incidenza + 25, incidenza - 20], percento),
      correct: 0,
      explanation: `${euro(b.fixedCosts)} ÷ ${euro(b.revenue)} = ${String(incidenza / 100).replace('.', ',')}, cioè il ${incidenza}%.`,
    });
  }

  return domande;
}
