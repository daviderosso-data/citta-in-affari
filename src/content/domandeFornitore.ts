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

  // ───────── Difficili (dicembre 2026): due o tre passaggi, numeri tondi ─────────
  {
    id: 'for-19', discountPct: 30, topic: 'sconti',
    text: 'Offerta A: 20% di sconto su un ordine da 250 €. Offerta B: 45 € di sconto sullo stesso ordine. Quale conviene, e di quanto?',
    options: ['A, di 5 €', 'B, di 5 €', 'A, di 50 €', 'Sono uguali'], correct: 0,
    explanation: 'A: il 20% di 250 € è 50 €. B: 45 €. Con A risparmi 5 € in più.',
  },
  {
    id: 'for-20', discountPct: 30, topic: 'proporzioni',
    text: 'Lacca: 6 bombolette a 27 € oppure 10 bombolette a 42 €. Quanto costa una bomboletta nell\'offerta più conveniente?',
    options: ['2,70 €', '4 €', '4,20 €', '4,50 €'], correct: 2,
    explanation: '27 ÷ 6 = 4,50 €. 42 ÷ 10 = 4,20 €. Conviene la confezione da 10.',
  },
  {
    id: 'for-21', discountPct: 30, topic: 'sconti',
    text: 'Il fornitore fa il 3x2 sui detergenti da 9 € l\'uno. Ne prendi 6. Quanto paghi, e che sconto è?',
    options: ['36 €, circa 33%', '36 €, 30%', '45 €, circa 17%', '54 €, nessuno'], correct: 0,
    explanation: 'Con il 3x2 su 6 pezzi ne paghi 4: 4 × 9 = 36 €. Non paghi 1 pezzo su 3: circa il 33%.',
  },
  {
    id: 'for-22', discountPct: 30, topic: 'ricavi-costi-utile',
    text: 'Ordine da 185 €. Spedizione: 15 € sotto i 200 €, gratis da 200 € in su. Se aggiungi un prodotto da 20 €, quanto paghi in tutto?',
    options: ['185 €', '200 €', '205 €', '220 €'], correct: 2,
    explanation: '185 + 20 = 205 €: sopra i 200 € la spedizione è gratis. Paghi 205 €, solo 5 € più di prima, con un prodotto in più.',
  },
  {
    id: 'for-23', discountPct: 30, topic: 'sconti',
    text: 'Listino 400 €. Il fornitore fa il 10% di sconto, e un altro 5% sul prezzo già scontato se paghi subito. Quanto paghi pagando subito?',
    options: ['340 €', '342 €', '360 €', '380 €'], correct: 1,
    explanation: '400 - 10% = 360 €. Il 5% di 360 € è 18 €: 360 - 18 = 342 €. Due sconti di fila non fanno il 15%.',
  },
  {
    id: 'for-24', discountPct: 30, topic: 'proporzioni',
    text: 'Il fornitore A vende il caffè a 18 € al kg. Il fornitore B a 4,80 € ogni 250 g. Quanto risparmi al kg con il più conveniente?',
    options: ['0,80 €', '1,20 €', '13,20 €', 'Costano uguale'], correct: 1,
    explanation: 'B: 4,80 × 4 = 19,20 € al kg. A: 18 €. Con A risparmi 19,20 - 18 = 1,20 € al kg.',
  },
  {
    id: 'for-25', discountPct: 30, topic: 'percentuali',
    text: 'Il fornitore aumenta i prezzi del 20%, ma ti dà il 10% di sconto fedeltà sul nuovo prezzo. Un ordine costava 500 €: quanto costa adesso?',
    options: ['500 €', '540 €', '550 €', '600 €'], correct: 1,
    explanation: '500 + 20% = 600 €. Il 10% di 600 € è 60 €: 600 - 60 = 540 €.',
  },
  {
    id: 'for-26', discountPct: 30, topic: 'ricavi-costi-utile',
    text: 'Lo shampoo che usi costa 2,50 € a lavaggio; un altro fornitore lo vende a 2 €. Fai 300 lavaggi al mese. Quanto risparmi in un anno?',
    options: ['150 €', '600 €', '1.800 €', '3.000 €'], correct: 2,
    explanation: 'Risparmi 0,50 € a lavaggio: 0,50 × 300 = 150 € al mese. In 12 mesi: 150 × 12 = 1.800 €.',
  },
  {
    id: 'for-27', discountPct: 30, topic: 'sconti',
    text: 'Ordine da 640 €: il fornitore ti fa il 25% di sconto, ma aggiunge 30 € di trasporto. Quanto paghi?',
    options: ['450 €', '502,50 €', '510 €', '610 €'], correct: 2,
    explanation: 'Il 25% di 640 € è 160 €: 640 - 160 = 480 €. Più il trasporto: 480 + 30 = 510 €.',
  },
  {
    id: 'for-28', discountPct: 30, topic: 'proporzioni',
    text: 'Con 4 litri di detergente pulisci il salone per 10 giorni. Una tanica da 5 litri costa 15 €. Quanto spendi per 25 giorni, comprando taniche intere?',
    options: ['15 €', '30 €', '37,50 €', '45 €'], correct: 1,
    explanation: '25 giorni sono 2 volte e mezza 10: servono 4 × 2,5 = 10 litri. Sono 2 taniche: 2 × 15 = 30 €.',
  },
  // ───────── Seconda serie (dicembre 2026): 6 facili, 8 normali, 2 difficili ─────────
  {
    id: "for-29", discountPct: 10, topic: "sconti",
    text: "Il fornitore ti fa il 10% di sconto su un ordine da 300 €. Quanto paghi?",
    options: ["30 €", "270 €", "290 €", "310 €"], correct: 1,
    explanation: "Il 10% di 300 € è 30 €: 300 - 30 = 270 €.",
  },
  {
    id: "for-30", discountPct: 10, topic: "proporzioni",
    text: "Una scatola da 10 cialde di caffè costa 3 €. Quanto costano 50 cialde?",
    options: ["5 €", "13 €", "15 €", "30 €"], correct: 2,
    explanation: "50 cialde sono 5 scatole: 5 × 3 = 15 €.",
  },
  {
    id: "for-31", discountPct: 10, topic: "ricavi-costi-utile",
    text: "Ordini 8 confezioni di tovaglioli a 4 € l'una. Quanto spendi?",
    options: ["12 €", "28 €", "32 €", "36 €"], correct: 2,
    explanation: "8 × 4 = 32 €.",
  },
  {
    id: "for-32", discountPct: 10, topic: "sconti",
    text: "Il fornitore A vende il detersivo a 6 € la confezione, il B a 5 €. Ne compri 10. Quanto risparmi con B?",
    options: ["1 €", "5 €", "10 €", "50 €"], correct: 2,
    explanation: "Risparmi 1 € a confezione: 10 × 1 = 10 €.",
  },
  {
    id: "for-33", discountPct: 10, topic: "percentuali",
    text: "Le bottiglie d'acqua costavano 0,50 € l'una. Il fornitore le aumenta del 10%. Quanto costano adesso?",
    options: ["0,51 €", "0,55 €", "0,60 €", "1 €"], correct: 1,
    explanation: "Il 10% di 0,50 € è 0,05 €: 0,50 + 0,05 = 0,55 €.",
  },
  {
    id: "for-34", discountPct: 10, topic: "proporzioni",
    text: "Un cartone da 24 lattine costa 12 €. Quanto costa una lattina?",
    options: ["0,20 €", "0,50 €", "2 €", "12 €"], correct: 1,
    explanation: "12 ÷ 24 = 0,50 € a lattina.",
  },
  {
    id: "for-35", discountPct: 20, topic: "sconti",
    text: "Ordine da 250 €: il fornitore ti fa il 20% di sconto. Quanto paghi?",
    options: ["50 €", "200 €", "220 €", "230 €"], correct: 1,
    explanation: "Il 20% di 250 € è 50 €: 250 - 50 = 200 €.",
  },
  {
    id: "for-36", discountPct: 20, topic: "proporzioni",
    text: "Zucchero: confezione da 4 kg a 6 € oppure da 10 kg a 14 €. Quanto costa al kg la più conveniente?",
    options: ["1,40 €", "1,50 €", "2,40 €", "14 €"], correct: 0,
    explanation: "6 ÷ 4 = 1,50 € al kg. 14 ÷ 10 = 1,40 € al kg. Conviene quella da 10 kg.",
  },
  {
    id: "for-37", discountPct: 20, topic: "sconti",
    text: "Sull'acqua c'è il 3x2: prendi 3 casse e ne paghi 2. Ogni cassa costa 4,50 €. Quanto paghi 6 casse?",
    options: ["13,50 €", "18 €", "22,50 €", "27 €"], correct: 1,
    explanation: "Con il 3x2, su 6 casse ne paghi 4: 4 × 4,50 = 18 €.",
  },
  {
    id: "for-38", discountPct: 20, topic: "ricavi-costi-utile",
    text: "Ordini 20 confezioni di guanti a 3,50 € l'una, più 10 € di spedizione. Quanto paghi in tutto?",
    options: ["60 €", "70 €", "80 €", "90 €"], correct: 2,
    explanation: "20 × 3,50 = 70 €. Più la spedizione: 70 + 10 = 80 €.",
  },
  {
    id: "for-39", discountPct: 20, topic: "percentuali",
    text: "Il fornitore ti fa il 5% di sconto se paghi subito una fattura da 600 €. Quanto risparmi pagando subito?",
    options: ["5 €", "30 €", "60 €", "570 €"], correct: 1,
    explanation: "Il 10% di 600 € è 60 €. Il 5% è la metà: 30 €.",
  },
  {
    id: "for-40", discountPct: 20, topic: "proporzioni",
    text: "Con una tanica di sapone riempi 20 dispenser. Nel tuo locale e nei bagni ci sono 60 dispenser. Quante taniche servono?",
    options: ["3", "4", "6", "12"], correct: 0,
    explanation: "Una tanica riempie 20 dispenser: 60 ÷ 20 = 3 taniche.",
  },
  {
    id: "for-41", discountPct: 20, topic: "sconti",
    text: "Spesa da 120 €. Offerta A: 15 € di sconto. Offerta B: il 10% di sconto. Quale conviene, e di quanto?",
    options: ["A, di 3 €", "B, di 3 €", "Sono uguali", "B, di 12 €"], correct: 0,
    explanation: "B: il 10% di 120 € è 12 €. A: 15 €. Con A risparmi 3 € in più.",
  },
  {
    id: "for-42", discountPct: 20, topic: "ricavi-costi-utile",
    text: "Compri 50 brioche dal fornitore a 0,60 € e le vendi a 1,20 €. Quanto guadagni se le vendi tutte?",
    options: ["0,60 €", "30 €", "60 €", "90 €"], correct: 1,
    explanation: "Ogni brioche lascia 1,20 - 0,60 = 0,60 €. 50 × 0,60 = 30 €.",
  },
  {
    id: "for-43", discountPct: 30, topic: "percentuali",
    text: "Il fornitore aumenta i prezzi del 10% ogni anno. Una cassa oggi costa 200 €. Quanto costerà fra due anni?",
    options: ["220 €", "240 €", "242 €", "400 €"], correct: 2,
    explanation: "Primo anno: 200 + 20 = 220 €. Secondo anno: il 10% di 220 € è 22 €: 220 + 22 = 242 €.",
  },
  {
    id: "for-44", discountPct: 30, topic: "proporzioni",
    text: "Detersivo: A costa 12 € ogni 3 kg. B costa 20 € ogni 4 kg, ma con il 10% di sconto. Quale costa meno al kg, e quanto?",
    options: ["A, 4 € al kg", "B, 4,50 € al kg", "B, 5 € al kg", "Costano uguale"], correct: 0,
    explanation: "A: 12 ÷ 3 = 4 € al kg. B: 20 ÷ 4 = 5 €, meno il 10% = 4,50 € al kg. Conviene A.",
  },
];
