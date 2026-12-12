import type { Business, Question } from '../game/types';
import { euro, numero } from '../lib/formato';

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
  const incasso = b.customers * b.servicePrice;
  const variabili = b.customers * b.variableCost;
  const utile = incasso - variabili - b.fixedCosts;
  const domande: Question[] = [];

  domande.push({
    id: `acq-incasso/${b.id}`,
    topic: 'ricavi-costi-utile',
    text: `${b.name}: ${numero(b.customers)} clienti per giro, ognuno spende in media ${euro(b.servicePrice)}. Qual è l'incasso per giro?`,
    options: opzioni(
      incasso,
      [variabili, incasso - variabili, incasso * 10, incasso / 10, b.customers + b.servicePrice].filter(Number.isInteger),
      euro,
    ),
    correct: 0,
    explanation: `Incasso = clienti × prezzo. ${numero(b.customers)} × ${euro(b.servicePrice)} = ${euro(incasso)}.`,
  });

  domande.push({
    id: `acq-utile/${b.id}`,
    topic: 'ricavi-costi-utile',
    text: `${b.name}: incasso ${euro(incasso)}, costi variabili ${euro(variabili)} e costi fissi ${euro(b.fixedCosts)} per giro. Qual è l'utile per giro?`,
    // Errori tipici: dimenticare i costi variabili, dimenticare i costi fissi, sommare solo i costi.
    options: opzioni(utile, [incasso - b.fixedCosts, incasso - variabili, variabili + b.fixedCosts, utile + 500], euro),
    correct: 0,
    explanation: `Utile = incasso - costi variabili - costi fissi. ${euro(incasso)} - ${euro(variabili)} - ${euro(b.fixedCosts)} = ${euro(utile)}.`,
  });

  if (utile > 0 && b.price % utile === 0) {
    const n = b.price / utile;
    domande.push({
      id: `acq-rientro/${b.id}`,
      topic: 'investimento',
      text: `${b.name} costa ${euro(b.price)} e dà un utile di ${euro(utile)} per giro. In quanti giri l'utile ripaga il prezzo?`,
      options: opzioni(n, [Math.round(b.price / incasso), n + 1, n - 1, n + 2], giri),
      correct: 0,
      explanation: `Prezzo ÷ utile per giro: ${euro(b.price)} ÷ ${euro(utile)} = ${giri(n)}.`,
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

  const incidenza = (b.variableCost * 100) / b.servicePrice;
  if (Number.isInteger(incidenza)) {
    domande.push({
      id: `acq-incidenza/${b.id}`,
      topic: 'percentuali',
      text: `${b.name}: ogni cliente paga ${euro(b.servicePrice)} e costa ${euro(b.variableCost)} di materiali. Il costo è che percentuale del prezzo?`,
      options: opzioni(incidenza, [100 - incidenza, incidenza + 10, incidenza - 10, incidenza + 25, incidenza - 15], percento),
      correct: 0,
      explanation: `${euro(b.variableCost)} ÷ ${euro(b.servicePrice)} = ${String(incidenza / 100).replace('.', ',')}, cioè il ${incidenza}%.`,
    });
  }

  return domande;
}
