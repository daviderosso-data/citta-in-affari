import type { MarketEvent } from '../game/types';

// Eventi di mercato: valgono per tutti durante un giro.
// "pct" è una variazione percentuale, "points" sono punti percentuali (es. tasse dal 20% al 15% = -5).
export const EVENTI: MarketEvent[] = [
  {
    id: 'ev-inflazione',
    title: 'Inflazione',
    text: 'I prezzi salgono: costi fissi +5% per tutti.',
    effects: [{ kind: 'costiFissi', pct: 5 }],
  },
  {
    id: 'ev-turisti',
    title: 'Arrivano i turisti',
    text: 'La città è piena: scontrini +20%.',
    effects: [{ kind: 'scontrini', pct: 20 }],
  },
  {
    id: 'ev-nuova-catena',
    title: 'Nuova catena in città',
    text: 'Apre una grande catena di caffetterie: i bar perdono il 10% dei clienti.',
    effects: [{ kind: 'clienti', pct: -10, tag: 'bar' }],
  },
  {
    id: 'ev-festa-patronale',
    title: 'Festa patronale',
    text: 'Tutti in giro a spendere: clienti +10% per tutte le attività.',
    effects: [{ kind: 'clienti', pct: 10 }],
  },
  {
    id: 'ev-caro-energia',
    title: 'Caro energia',
    text: 'Bollette alle stelle: costi fissi +10% per tutti.',
    effects: [{ kind: 'costiFissi', pct: 10 }],
  },
  {
    id: 'ev-tassi-in-salita',
    title: 'Tassi in salita',
    text: 'Le banche alzano i tassi: interessi sui prestiti +5 punti.',
    effects: [{ kind: 'interessi', points: 5 }],
  },
  {
    id: 'ev-sgravio-fiscale',
    title: 'Sgravio fiscale',
    text: 'Lo Stato aiuta le imprese: tutte le aliquote delle tasse scendono di 5 punti.',
    effects: [{ kind: 'tasse', points: -5 }],
  },
  {
    id: 'ev-sciopero-trasporti',
    title: 'Sciopero dei trasporti',
    text: 'Meno gente in centro: scontrini -20%.',
    effects: [{ kind: 'scontrini', pct: -20 }],
  },
  {
    id: 'ev-moda-benessere',
    title: 'Moda del benessere',
    text: 'Tutti vogliono prendersi cura di sé: clienti +20% per saloni, barbieri, centri estetici e palestre.',
    effects: [{ kind: 'clienti', pct: 20, tag: 'benessere' }],
  },
  {
    id: 'ev-materie-prime',
    title: 'Rincaro delle materie prime',
    text: 'Prodotti e materiali costano di più: costi variabili +10% per tutti.',
    effects: [{ kind: 'costiVariabili', pct: 10 }],
  },
  {
    id: 'ev-mese-tranquillo',
    title: 'Mese tranquillo',
    text: 'Nessuna novità: il mercato resta stabile.',
    effects: [],
  },
];
