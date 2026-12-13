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

/**
 * Raffica difficile (dicembre 2026): sempre a mente, ma con un passaggio in più.
 * L'archivio del docente le riconosce dall'id "raf-dif-".
 */
function dif(n: number, topic: Topic, text: string, options: string[], correct: number, explanation: string): Question {
  return { id: `raf-dif-${String(n).padStart(2, '0')}`, topic, text, options, correct, explanation };
}

const RAFFICA_DIFFICILI: Question[] = [
  dif(1, 'percentuali', 'Quanto è il 15% di 80 €?', ['8 €', '12 €', '15 €', '20 €'], 1, 'Il 10% di 80 € è 8 €, il 5% è 4 €: 8 + 4 = 12 €.'),
  dif(2, 'sconti', 'Sconto del 30% su 70 €: quanto paghi?', ['21 €', '40 €', '49 €', '63 €'], 2, 'Il 30% di 70 € è 21 €: 70 - 21 = 49 €.'),
  dif(3, 'percentuali', 'Il prezzo passa da 50 € a 60 €. Di che percentuale aumenta?', ['10%', '17%', '20%', '60%'], 2, 'Aumento: 10 €. 10 ÷ 50 = 0,20, cioè il 20%.'),
  dif(4, 'percentuali', 'Il prezzo scende da 80 € a 60 €. Di che percentuale cala?', ['20%', '25%', '33%', '75%'], 1, 'Calo: 20 €. 20 ÷ 80 = 0,25, cioè il 25%.'),
  dif(5, 'sconti', 'Sconto del 20% e poi del 10% su 100 €: quanto paghi?', ['70 €', '72 €', '80 €', '90 €'], 1, '100 - 20% = 80 €. Il 10% di 80 € è 8 €: 80 - 8 = 72 €.'),
  dif(6, 'ricavi-costi-utile', 'Un prodotto ti costa 4 €. Lo rivendi al 50% in più: a quanto?', ['4,50 €', '6 €', '8 €', '54 €'], 1, 'Il 50% di 4 € è 2 €: 4 + 2 = 6 €.'),
  dif(7, 'tasse', 'Utile di 600 €, tasse al 25%: quanto ti resta?', ['150 €', '450 €', '575 €', '750 €'], 1, 'Il 25% di 600 € è 150 €: 600 - 150 = 450 €.'),
  dif(8, 'prestiti', 'Prestito di 2.000 € al 6% per un anno: quanti interessi?', ['12 €', '60 €', '120 €', '1.200 €'], 2, "L'1% di 2.000 € è 20 €. Il 6% è 6 × 20 = 120 €."),
  dif(9, 'proporzioni', '8 tagli in 2 ore. Allo stesso ritmo, quanti in 5 ore?', ['16', '18', '20', '40'], 2, '8 ÷ 2 = 4 tagli all\'ora. 4 × 5 = 20.'),
  dif(10, 'ricavi-costi-utile', "Incasso 800 €, utile 200 €. Che percentuale dell'incasso è utile?", ['20%', '25%', '40%', '75%'], 1, '200 ÷ 800 = 0,25, cioè il 25%.'),
  dif(11, 'ricavi-costi-utile', '3 caffè a 1,40 € e 2 brioche a 1,20 €: quanto in tutto?', ['2,60 €', '5,20 €', '6,60 €', '7 €'], 2, '3 × 1,40 = 4,20 €. 2 × 1,20 = 2,40 €. 4,20 + 2,40 = 6,60 €.'),
  dif(12, 'proporzioni', 'Con 1 litro di shampoo fai 40 lavaggi. Quanti ml a lavaggio?', ['4 ml', '25 ml', '40 ml', '250 ml'], 1, '1 litro = 1.000 ml. 1.000 ÷ 40 = 25 ml.'),
  dif(13, "percentuali", "Quanto è il 35% di 60 €?", ["18 €", "21 €", "24 €", "35 €"], 1, "Il 30% di 60 € è 18 €, il 5% è 3 €: 18 + 3 = 21 €."),
  dif(14, "sconti", "Con lo sconto del 20% paghi 40 €. Quanto costava prima?", ["32 €", "48 €", "50 €", "60 €"], 2, "Prova: 50 € - 20% = 50 - 10 = 40 €. Il prezzo pieno era 50 €."),
  dif(15, "percentuali", "I clienti passano da 200 a 250. Di che percentuale aumentano?", ["20%", "25%", "50%", "125%"], 1, "Aumento: 50. 50 ÷ 200 = 0,25, cioè il 25%."),
  dif(16, "ricavi-costi-utile", "Prezzo 15 €, costo 9 €. Che percentuale del prezzo guadagni?", ["6%", "40%", "60%", "66%"], 1, "Guadagno: 15 - 9 = 6 €. 6 ÷ 15 = 0,40, cioè il 40%."),
  dif(17, "prestiti", "Prestito di 3.000 € al 5% l'anno, per 2 anni: quanti interessi?", ["150 €", "300 €", "600 €", "3.300 €"], 1, "Ogni anno il 5% di 3.000 € è 150 €. In 2 anni: 150 × 2 = 300 €."),
  dif(18, "proporzioni", "4 operai fanno un lavoro in 6 giorni. In quanti giorni lo fanno in 8?", ["3", "4", "10", "12"], 0, "Il doppio degli operai, la metà del tempo: 6 ÷ 2 = 3 giorni."),
  dif(19, "tasse", "Utile di 1.200 €, tasse al 15%: quanto ti resta?", ["180 €", "1.020 €", "1.050 €", "1.185 €"], 1, "Il 10% di 1.200 € è 120 €, il 5% è 60 €: tasse 180 €. 1.200 - 180 = 1.020 €."),
  dif(20, "sconti", "Sconto del 10% e poi di un altro 10% su 200 €: quanto paghi?", ["160 €", "162 €", "170 €", "180 €"], 1, "200 - 10% = 180 €. Il 10% di 180 € è 18 €: 180 - 18 = 162 €."),
  dif(21, "ricavi-costi-utile", "Costi fissi 300 €, ogni cliente lascia 15 €. Clienti per pareggiare?", ["15", "20", "25", "45"], 1, "300 ÷ 15 = 20 clienti per coprire i costi fissi."),
  dif(22, "percentuali", "Su 30 clienti, il 40% paga con la carta. Quanti pagano in contanti?", ["12", "18", "20", "26"], 1, "Con la carta: 40% di 30 = 12. In contanti: 30 - 12 = 18."),
  dif(23, "proporzioni", "500 g di caffè costano 6 €. Quanto costano 750 g?", ["7,50 €", "8 €", "9 €", "12 €"], 2, "250 g costano 3 €. 750 g sono 3 volte 250 g: 3 × 3 = 9 €."),
  dif(24, "ricavi-costi-utile", "Vendi 40 pezzi a 2,50 € e hai 60 € di costi. Quanto è l'utile?", ["40 €", "60 €", "100 €", "160 €"], 0, "Incasso: 40 × 2,50 = 100 €. Utile: 100 - 60 = 40 €."),
  dif(25, "percentuali", "Un prezzo aumenta del 20% e diventa 60 €. Quanto era prima?", ["40 €", "48 €", "50 €", "72 €"], 2, "Prova: 50 € + 20% = 50 + 10 = 60 €. Prima era 50 €."),
  dif(26, "prestiti", "Per un prestito di 1.000 € restituisci 1.040 €. Che tasso è?", ["0,4%", "4%", "10,4%", "40%"], 1, "Interessi: 1.040 - 1.000 = 40 €. 40 ÷ 1.000 = 0,04, cioè il 4%."),
];

/** Seconda serie (dicembre 2026): facili ("raf-fac-") e normali ("raf-nor-"). */
function serie(prefisso: string) {
  return (n: number, topic: Topic, text: string, options: string[], correct: number, explanation: string): Question => ({
    id: `${prefisso}${String(n).padStart(2, '0')}`,
    topic,
    text,
    options,
    correct,
    explanation,
  });
}
const fac = serie('raf-fac-');
const nor = serie('raf-nor-');

const RAFFICA_SECONDA_SERIE: Question[] = [
  fac(1, "percentuali", "Quanto è il 10% di 90 €?", ["0,90 €", "9 €", "10 €", "19 €"], 1, "Il 10% si trova dividendo per 10: 90 ÷ 10 = 9 €."),
  fac(2, "sconti", "Sconto del 50% su 36 €: quanto paghi?", ["6 €", "18 €", "26 €", "30 €"], 1, "Il 50% è la metà: 36 ÷ 2 = 18 €."),
  fac(3, "ricavi-costi-utile", "5 clienti pagano 7 € l'uno. Quanto incassi?", ["12 €", "30 €", "35 €", "57 €"], 2, "5 × 7 = 35 €."),
  fac(4, "ricavi-costi-utile", "Incasso 80 €, costi 50 €. Quanto è l'utile?", ["30 €", "50 €", "80 €", "130 €"], 0, "Utile = incasso - costi: 80 - 50 = 30 €."),
  nor(1, "percentuali", "Quanto è il 20% di 45 €?", ["4,50 €", "9 €", "20 €", "25 €"], 1, "Il 10% di 45 € è 4,50 €. Il 20% è il doppio: 9 €."),
  nor(2, "sconti", "Sconto del 25% su 60 €: quanto paghi?", ["15 €", "35 €", "45 €", "50 €"], 2, "Il 25% è un quarto: 60 ÷ 4 = 15 €. 60 - 15 = 45 €."),
  nor(3, "proporzioni", "3 cornetti costano 3,60 €. Quanto costano 5 cornetti?", ["5 €", "6 €", "6,60 €", "7,20 €"], 1, "3,60 ÷ 3 = 1,20 € l'uno. 5 × 1,20 = 6 €."),
  nor(4, "tasse", "Utile di 400 €, tasse al 20%: quanto paghi di tasse?", ["20 €", "40 €", "80 €", "320 €"], 2, "Il 10% di 400 € è 40 €. Il 20% è il doppio: 80 €."),
];

export const DOMANDE_RAFFICA: Question[] = [...lista, ...BONUS_VELOCI, ...RAFFICA_DIFFICILI, ...RAFFICA_SECONDA_SERIE];
