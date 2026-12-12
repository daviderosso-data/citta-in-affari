import type { SupplierQuestion } from '../game/types';

// Quesiti del Fornitore: confronto di offerte e sconti.
// Chi risponde bene paga meno le forniture: i costi variabili di tutte le sue attività
// scendono di "discountPct" fino al prossimo passaggio dal Via.
// Più la domanda è difficile, più lo sconto è alto: 10% facile, 20% media, 30% difficile.
export const DOMANDE_FORNITORE: SupplierQuestion[] = [
  {
    id: 'for-01', discountPct: 10, topic: 'sconti',
    text: 'Offerta del fornitore: "compri 10, paghi 9". Che sconto è?',
    options: ['1%', '9%', '10%', '19%'], correct: 2,
    explanation: 'Non paghi 1 pezzo su 10: 1 ÷ 10 = 0,10, cioè il 10%.',
  },
  {
    id: 'for-02', discountPct: 20, topic: 'sconti',
    text: 'Ti servono 3 confezioni. Conviene di più lo sconto del 20% o il "3x2"?',
    options: ['Lo sconto del 20%', 'Il 3x2', 'Sono uguali', 'Dipende dal prezzo'], correct: 1,
    explanation: 'Con il 3x2 non paghi 1 pezzo su 3: è uno sconto del 33% circa, più del 20%.',
  },
  {
    id: 'for-03', discountPct: 20, topic: 'proporzioni',
    text: 'Il fornitore A vende 12 bottiglie a 18 €. Il fornitore B ne vende 10 a 16 €. Chi costa meno a bottiglia?',
    options: ['Il fornitore A', 'Il fornitore B', 'Costano uguale', 'Non si può sapere'], correct: 0,
    explanation: 'A: 18 ÷ 12 = 1,50 € a bottiglia. B: 16 ÷ 10 = 1,60 €. Conviene A.',
  },
  {
    id: 'for-04', discountPct: 20, topic: 'proporzioni',
    text: 'Shampoo professionale: flacone da 1 litro a 8 € oppure da 250 ml a 2,50 €. Quale costa meno al litro?',
    options: ['Il flacone da 1 litro', 'Il flacone da 250 ml', 'Costano uguale', 'Non si può sapere'], correct: 0,
    explanation: 'Servono 4 flaconi da 250 ml per fare 1 litro: 2,50 × 4 = 10 €. Il litro intero costa 8 €.',
  },
  {
    id: 'for-05', discountPct: 10, topic: 'sconti',
    text: 'Ordine da 500 €. Se paghi subito hai lo sconto del 5%. Quanto risparmi?',
    options: ['5 €', '25 €', '50 €', '100 €'], correct: 1,
    explanation: 'Il 10% di 500 € è 50 €. Il 5% è la metà: 25 €.',
  },
  {
    id: 'for-06', discountPct: 10, topic: 'sconti',
    text: 'Offerta: "compri 5, paghi 4". Che sconto è?',
    options: ['5%', '20%', '25%', '40%'], correct: 1,
    explanation: 'Non paghi 1 pezzo su 5: 1 ÷ 5 = 0,20, cioè il 20%.',
  },
  {
    id: 'for-07', discountPct: 20, topic: 'sconti',
    text: 'Listino 200 €. Offerta A: sconto del 15%. Offerta B: 25 € di sconto. Quale conviene?',
    options: ['L\'offerta A', 'L\'offerta B', 'Sono uguali', 'Dipende dal fornitore'], correct: 0,
    explanation: 'Il 15% di 200 € è 30 €. Con A risparmi 30 €, con B solo 25 €.',
  },
  {
    id: 'for-08', discountPct: 10, topic: 'proporzioni',
    text: 'Un fusto di birra costa 90 € e ci escono 60 birre. Quanto costa al bar ogni birra?',
    options: ['0,60 €', '1,50 €', '1,80 €', '3 €'], correct: 1,
    explanation: '90 ÷ 60 = 1,50 € a birra.',
  },
  {
    id: 'for-09', discountPct: 10, topic: 'percentuali',
    text: 'Il fornitore aumenta i prezzi del 10%. Un ordine che costava 300 € adesso costa...',
    options: ['303 €', '310 €', '330 €', '400 €'], correct: 2,
    explanation: 'Il 10% di 300 € è 30 €. 300 + 30 = 330 €.',
  },
  {
    id: 'for-10', discountPct: 20, topic: 'ricavi-costi-utile',
    text: 'Spedizione gratis sopra i 150 €, altrimenti costa 12 €. Hai un ordine da 140 €. Se aggiungi un prodotto da 10 € che ti serve, quanto spendi in tutto?',
    options: ['140 €', '150 €', '152 €', '162 €'], correct: 1,
    explanation: 'Con 140 € pagheresti 140 + 12 = 152 €. Arrivando a 150 € la spedizione è gratis: spendi 150 € e hai un prodotto in più.',
  },
  {
    id: 'for-11', discountPct: 10, topic: 'sconti',
    text: 'Offerta "2 + 1 gratis" su tinte da 6 € l\'una. Quanto paghi 3 tinte?',
    options: ['6 €', '12 €', '15 €', '18 €'], correct: 1,
    explanation: 'Ne paghi 2 e la terza è gratis: 6 × 2 = 12 €.',
  },
  {
    id: 'for-12', discountPct: 20, topic: 'sconti',
    text: 'Offerta: "la seconda confezione a metà prezzo". Che sconto è sul totale di due confezioni?',
    options: ['15%', '25%', '50%', '75%'], correct: 1,
    explanation: 'Paghi 1 confezione e mezza invece di 2. Risparmi mezza confezione su 2: 0,5 ÷ 2 = 0,25, cioè il 25%.',
  },
  {
    id: 'for-13', discountPct: 30, topic: 'proporzioni',
    text: 'Ti servono 48 bottiglie, in una sola consegna. Fornitore A: 24 bottiglie a 36 €, consegna gratis. Fornitore B: 24 bottiglie a 30 €, più 9 € di consegna. Chi conviene?',
    options: ['A: risparmi 3 €', 'B: risparmi 3 €', 'B: risparmi 12 €', 'Costano uguale'], correct: 1,
    explanation: 'A: 36 × 2 = 72 €. B: 30 × 2 = 60 €, più 9 € di consegna = 69 €. Con B risparmi 3 €.',
  },
  {
    id: 'for-14', discountPct: 30, topic: 'sconti',
    text: 'Listino 400 €. Il fornitore fa lo sconto del 20% e poi un altro 5% sul prezzo già scontato. Qual è lo sconto totale sul listino?',
    options: ['15%', '24%', '25%', '30%'], correct: 1,
    explanation: '400 - 20% = 320 €. Il 5% di 320 € è 16 €: paghi 304 €. Sconto totale: 96 € su 400 €, cioè il 24% (non il 25%).',
  },
  {
    id: 'for-15', discountPct: 30, topic: 'proporzioni',
    text: 'Crema in vasetti da 250 g. Offerta: confezione da 6 vasetti a 30 €. Quanto costa al chilo la crema comprata in confezione?',
    options: ['5 €', '20 €', '24 €', '30 €'], correct: 1,
    explanation: '6 vasetti da 250 g sono 1.500 g, cioè 1,5 kg. 30 ÷ 1,5 = 20 € al chilo.',
  },
  {
    id: 'for-16', discountPct: 30, topic: 'sconti',
    text: 'Ti servono 100 asciugamani a 3 € l\'uno. Chi ne ordina almeno 120 ha lo sconto del 10% su tutto. Quanto spendi in più ordinandone 120?',
    options: ['Niente: spendi uguale', '24 €', '36 €', '60 €'], correct: 1,
    explanation: '100 asciugamani: 300 €. 120 asciugamani: 360 € - 10% = 324 €. Spendi 24 € in più, ma hai 20 asciugamani in più.',
  },
  {
    id: 'for-17', discountPct: 30, topic: 'sconti',
    text: 'Offerta: "ogni 10 confezioni, 2 in omaggio". Ordini 10 confezioni da 15 € l\'una. Quanto ti costa davvero ogni confezione ricevuta?',
    options: ['12 €', '12,50 €', '13 €', '15 €'], correct: 1,
    explanation: 'Paghi 10 × 15 = 150 € e ricevi 12 confezioni. 150 ÷ 12 = 12,50 € a confezione.',
  },
  {
    id: 'for-18', discountPct: 10, topic: 'proporzioni',
    text: 'Un cartone da 12 bottiglie costa 24 €. Quanto costa una bottiglia?',
    options: ['1,20 €', '2 €', '2,40 €', '12 €'], correct: 1,
    explanation: '24 ÷ 12 = 2 € a bottiglia.',
  },
];
