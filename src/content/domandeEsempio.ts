import { ARGOMENTI_DOMANDE, LIMITI_DOMANDA } from './domande';

// Esempio di file JSON per caricare domande a gruppi, e il testo da dare a un LLM (ChatGPT,
// Claude, Gemini…) per farsene scrivere altre nello stesso formato. La pagina "Domande"
// dell'area docente li fa copiare o scaricare. Una copia dell'esempio è in docs/domande-esempio.json
// (un test controlla che siano uguali).

export const ESEMPIO_DOMANDE = [
  {
    tipo: 'raffica',
    difficolta: 'facile',
    argomento: 'percentuali',
    testo: 'Quanto è il 20% di 60 €?',
    risposte: ['12 €', '20 €', '30 €', '40 €'],
    giusta: '12 €',
    spiegazione: 'Il 10% di 60 € è 6 €. Il 20% è il doppio: 12 €.',
  },
  {
    tipo: 'raffica',
    difficolta: 'normale',
    argomento: 'sconti',
    testo: 'Un taglio costa 25 €. Con lo sconto del 20%, quanto paghi?',
    risposte: ['5 €', '20 €', '23 €', '30 €'],
    giusta: '20 €',
    spiegazione: 'Il 20% di 25 € è 5 €. 25 - 5 = 20 €.',
  },
  {
    tipo: 'fornitore',
    difficolta: 'facile',
    argomento: 'sconti',
    testo: 'Il fornitore ti fa lo sconto del 10% su un ordine da 300 €. Quanto paghi?',
    risposte: ['30 €', '270 €', '290 €', '330 €'],
    giusta: '270 €',
    spiegazione: 'Il 10% di 300 € è 30 €. 300 - 30 = 270 €.',
  },
  {
    tipo: 'fornitore',
    difficolta: 'difficile',
    argomento: 'proporzioni',
    testo: 'Fornitore A: 6 confezioni a 21 €. Fornitore B: 8 confezioni a 26 €. Chi costa meno a confezione?',
    risposte: ['Il fornitore A', 'Il fornitore B', 'Costano uguale', 'Non si può sapere'],
    giusta: 'Il fornitore B',
    spiegazione: 'A: 21 ÷ 6 = 3,50 € a confezione. B: 26 ÷ 8 = 3,25 €. Conviene B.',
  },
  {
    tipo: 'imprevisto',
    difficolta: 'normale',
    argomento: 'ricavi-costi-utile',
    testo: 'Il frigorifero si rompe: per 2 giorni non vendi gelati. Ogni giorno ne vendi 50 a 2 € l\'uno; ogni gelato ti costa 0,80 €. Quanto utile perdi?',
    risposte: ['60 €', '80 €', '120 €', '200 €'],
    giusta: '120 €',
    spiegazione: 'Ogni gelato lascia 2 - 0,80 = 1,20 €. In 2 giorni sono 100 gelati: 1,20 × 100 = 120 €.',
  },
  {
    tipo: 'imprevisto',
    difficolta: 'difficile',
    argomento: 'tasse',
    testo: 'Il tuo utile è 12.000 €. Paghi il 20% sui primi 10.000 € e il 30% sulla parte che li supera. Quante tasse paghi?',
    risposte: ['2.400 €', '2.600 €', '3.000 €', '3.600 €'],
    giusta: '2.600 €',
    spiegazione: '20% di 10.000 € = 2.000 €. 30% dei 2.000 € in più = 600 €. Totale 2.600 €.',
  },
];

export const ESEMPIO_JSON = JSON.stringify(ESEMPIO_DOMANDE, null, 2);

/** Il testo da incollare in un LLM. Il docente cambia solo la prima riga (quante e quali domande). */
export function istruzioniLlm(): string {
  return `Scrivi 20 domande di tipo "raffica", difficoltà "facile", argomento "percentuali".
(Cambia questa prima riga come ti serve: numero, tipo, difficoltà e argomento.)

Le domande servono per "Città in Affari", un gioco da tavolo digitale in stile Monopoli usato in classe in un centro di formazione professionale (studenti di 14-18 anni, indirizzi come acconciatura, estetica, bar e ristorazione). Ogni giocatore gestisce negozi e attività: le domande allenano percentuali, sconti, proporzioni ed economia di base (ricavi, costi, utile, tasse, prestiti).

TIPI DI DOMANDA
- "imprevisto": una situazione che capita a chi ha un negozio e un calcolo in due o tre passaggi. Testo al massimo ${LIMITI_DOMANDA.testo.imprevisto} caratteri.
- "fornitore": confronto di offerte, sconti, prezzi a confezione. Testo al massimo ${LIMITI_DOMANDA.testo.fornitore} caratteri.
- "raffica": un calcolo veloce da fare a mente in pochi secondi. Testo al massimo ${LIMITI_DOMANDA.testo.raffica} caratteri.

DIFFICOLTÀ: "facile" (un passaggio, numeri tondi), "normale" (due passaggi), "difficile" (tre passaggi o un tranello tipico, come due sconti di fila).

ARGOMENTI (scrivi esattamente uno di questi): ${ARGOMENTI_DOMANDE.map((a) => `"${a}"`).join(', ')}.

REGOLE
- Italiano semplice, frasi brevi: alcuni studenti hanno DSA. Esempi presi da negozi, saloni, bar.
- Esattamente 4 risposte, ognuna al massimo ${LIMITI_DOMANDA.risposta} caratteri, tutte diverse. Una sola è giusta.
- Le risposte sbagliate sono errori tipici (fermarsi al primo passaggio, sommare le percentuali, togliere 10 € invece del 10%), non numeri a caso.
- Importi in formato italiano: "1.200 €", "3,50 €". Nessun nome di persone reali o di marche.
- "giusta" contiene il testo identico di una delle risposte.
- "spiegazione": il calcolo in una o due frasi, al massimo ${LIMITI_DOMANDA.spiegazione} caratteri.
- Controlla due volte ogni calcolo: la risposta giusta deve essere davvero giusta.

FORMATO
Rispondi SOLO con una lista JSON valida, senza testo prima o dopo, con questi campi per ogni domanda: tipo, difficolta, argomento, testo, risposte, giusta, spiegazione. Esempio:

${ESEMPIO_JSON}
`;
}
