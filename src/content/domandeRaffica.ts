import type { Question, Topic } from '../game/types';
import { euro } from '../lib/formato';
import { DOMANDE_BONUS } from './domandeBonus';

// QUIZ A RAFFICA: domande di calcolo veloce, da risolvere a mente in pochi secondi.
// Chi vince un'asta risponde a più domande possibili: ogni risposta giusta abbassa il prezzo,
// ogni risposta sbagliata lo alza.
//
// Le domande nascono da tabelle di numeri "comodi" (qui sotto): per aggiungerne basta
// allungare le tabelle. Le risposte sbagliate sono gli errori tipici (per esempio togliere
// 10 € invece del 10%). L'ordine delle opzioni viene comunque mescolato dal motore.

const lista: Question[] = [];

/** Mette insieme la risposta giusta e 3 risposte sbagliate tutte diverse, in ordine crescente. */
function scelte(corretta: number, sbagliate: number[]): number[] {
  const out: number[] = [];
  for (const n of sbagliate) {
    if (Number.isInteger(n) && n > 0 && n !== corretta && !out.includes(n)) out.push(n);
    if (out.length === 3) break;
  }
  // Rete di sicurezza: se gli errori tipici coincidono, aggiungo valori vicini.
  const passo = Math.max(1, Math.round(corretta / 10));
  for (let k = 1; out.length < 3; k++) {
    for (const n of [corretta + k * passo, corretta - k * passo]) {
      if (out.length < 3 && n > 0 && n !== corretta && !out.includes(n)) out.push(n);
    }
  }
  return [corretta, ...out].sort((a, b) => a - b);
}

function aggiungi(
  id: string,
  topic: Topic,
  text: string,
  corretta: number,
  sbagliate: number[],
  explanation: string,
  formato: (n: number) => string = euro,
): void {
  const numeri = scelte(corretta, sbagliate);
  lista.push({ id: `raf-${id}`, topic, text, options: numeri.map(formato), correct: numeri.indexOf(corretta), explanation });
}

// ───────── Quanto è il P% di N? ─────────

const PERCENTUALE_DI: Record<number, number[]> = {
  10: [50, 80, 120, 250, 300, 450, 700, 900],
  20: [50, 60, 150, 200, 400, 800],
  25: [40, 80, 120, 200, 400, 600],
  50: [30, 70, 90, 150, 360, 500, 1200],
};

const COME_SI_FA: Record<number, (n: number) => string> = {
  10: (n) => `Il 10% si trova dividendo per 10: ${n} ÷ 10 = ${n / 10}.`,
  20: (n) => `Il 10% è ${n / 10}. Il 20% è il doppio: ${n / 5}.`,
  25: (n) => `Il 25% è un quarto: ${n} ÷ 4 = ${n / 4}.`,
  50: (n) => `Il 50% è la metà: ${n} ÷ 2 = ${n / 2}.`,
};

for (const [chiave, numeri] of Object.entries(PERCENTUALE_DI)) {
  const p = Number(chiave);
  for (const n of numeri) {
    const altre = [10, 20, 25, 50, 5].filter((x) => x !== p).map((x) => (n * x) / 100);
    aggiungi(`pct-${p}-${n}`, 'percentuali', `Quanto è il ${p}% di ${euro(n)}?`, (n * p) / 100, altre, COME_SI_FA[p](n));
  }
}

// ───────── Sconto del P% su N: quanto paghi? ─────────

const SCONTO_SU: Record<number, number[]> = {
  10: [20, 30, 50, 80, 200],
  20: [10, 40, 50, 60, 150],
  50: [18, 30, 44, 70, 120],
};

for (const [chiave, numeri] of Object.entries(SCONTO_SU)) {
  const p = Number(chiave);
  for (const n of numeri) {
    const sconto = (n * p) / 100;
    aggiungi(
      `sconto-${p}-${n}`,
      'sconti',
      `${euro(n)} con lo sconto del ${p}%: quanto paghi?`,
      n - sconto,
      [sconto, n - p, n + sconto],
      `Lo sconto è ${euro(sconto)}. ${n} - ${sconto} = ${n - sconto}.`,
    );
  }
}

// ───────── Un prezzo aumenta del P% ─────────

const AUMENTO_SU: Record<number, number[]> = {
  10: [20, 30, 50, 80, 150],
  20: [10, 25, 40, 50, 200],
  50: [8, 20, 30, 60, 100],
};

for (const [chiave, numeri] of Object.entries(AUMENTO_SU)) {
  const p = Number(chiave);
  for (const n of numeri) {
    const aumento = (n * p) / 100;
    aggiungi(
      `aumento-${p}-${n}`,
      'percentuali',
      `Un prezzo di ${euro(n)} aumenta del ${p}%. Quanto diventa?`,
      n + aumento,
      [n + p, aumento, n - aumento],
      `L'aumento è ${euro(aumento)}. ${n} + ${aumento} = ${n + aumento}.`,
    );
  }
}

// ───────── Incasso = clienti × prezzo ─────────

const CLIENTI_E_PREZZO: Array<[number, number]> = [
  [10, 15], [20, 8], [30, 5], [12, 10], [5, 25], [40, 5], [8, 20], [15, 4],
  [6, 30], [50, 6], [25, 4], [9, 11], [7, 20], [20, 12], [100, 3],
];

for (const [clienti, prezzo] of CLIENTI_E_PREZZO) {
  const incasso = clienti * prezzo;
  aggiungi(
    `incasso-${clienti}-${prezzo}`,
    'ricavi-costi-utile',
    `${clienti} clienti pagano ${euro(prezzo)} a testa. Quanto incassi?`,
    incasso,
    [incasso + prezzo, incasso - clienti, clienti + prezzo],
    `${clienti} × ${prezzo} = ${incasso}.`,
  );
}

// ───────── Utile = incasso - costi ─────────

const INCASSO_E_COSTI: Array<[number, number]> = [
  [500, 320], [800, 550], [1000, 640], [300, 180], [750, 500], [1200, 900],
  [650, 400], [900, 720], [400, 150], [2000, 1400], [600, 480], [1500, 1100],
];

for (const [incasso, costi] of INCASSO_E_COSTI) {
  const utile = incasso - costi;
  aggiungi(
    `utile-${incasso}-${costi}`,
    'ricavi-costi-utile',
    `Incassi ${euro(incasso)} e spendi ${euro(costi)}. Quanto è l'utile?`,
    utile,
    [incasso + costi, utile + 100, utile - 100],
    `Utile = incasso - costi: ${incasso} - ${costi} = ${utile}.`,
  );
}

// ───────── Costo di un pezzo ─────────

const TOTALE_E_PEZZI: Array<[number, number]> = [
  [60, 4], [90, 3], [120, 6], [45, 5], [80, 4], [150, 10], [72, 8], [200, 5], [36, 3], [100, 4],
];

for (const [totale, pezzi] of TOTALE_E_PEZZI) {
  const uno = totale / pezzi;
  aggiungi(
    `pezzo-${totale}-${pezzi}`,
    'proporzioni',
    `${pezzi} flaconi costano ${euro(totale)} in tutto. Quanto costa un flacone?`,
    uno,
    [uno + 5, uno - 5, totale - pezzi],
    `${totale} ÷ ${pezzi} = ${uno}.`,
  );
}

// ───────── Che percentuale è? ─────────

const PARTE_E_TOTALE: Array<[number, number]> = [
  [5, 10], [10, 50], [25, 100], [20, 200], [3, 30], [15, 60],
  [30, 60], [40, 200], [8, 80], [50, 200], [6, 12], [9, 90],
];

const FRAZIONE: Record<number, string> = { 10: 'un decimo', 20: 'un quinto', 25: 'un quarto', 50: 'la metà' };

for (const [parte, totale] of PARTE_E_TOTALE) {
  const p = (parte * 100) / totale;
  lista.push({
    id: `raf-quota-${parte}-${totale}`,
    topic: 'percentuali',
    text: `${parte} clienti su ${totale} tornano. Che percentuale è?`,
    options: ['10%', '20%', '25%', '50%'],
    correct: [10, 20, 25, 50].indexOf(p),
    explanation: `${parte} è ${FRAZIONE[p]} di ${totale}: ${p}%.`,
  });
}

// ───────── Metà, doppio, un quarto ─────────

for (const n of [48, 90, 150, 360, 1500]) {
  aggiungi(`meta-${n}`, 'proporzioni', `Quanto è la metà di ${euro(n)}?`, n / 2, [n * 2, n / 2 + 10, n / 2 - 10], `${n} ÷ 2 = ${n / 2}.`);
}
for (const n of [35, 45, 120, 250, 750]) {
  aggiungi(`doppio-${n}`, 'proporzioni', `Quanto è il doppio di ${euro(n)}?`, n * 2, [n * 3, n * 2 + 10, n * 2 - 10], `${n} × 2 = ${n * 2}.`);
}
for (const n of [40, 100, 240, 600]) {
  aggiungi(`quarto-${n}`, 'proporzioni', `Quanto è un quarto di ${euro(n)}?`, n / 4, [n / 2, n / 4 + 5, n * 4], `${n} ÷ 4 = ${n / 4}.`);
}

/**
 * Dal vecchio mazzo "Domanda bonus" entrano nel quiz solo le domande che si leggono in fretta:
 * testo breve e risposte corte.
 */
const BONUS_VELOCI = DOMANDE_BONUS.filter((q) => q.text.length <= 72 && q.options.every((o) => o.length <= 20));

export const DOMANDE_RAFFICA: Question[] = [...lista, ...BONUS_VELOCI];
