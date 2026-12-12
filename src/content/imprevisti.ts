import type { Card } from '../game/types';

// Carte Imprevisto: importi fissi oppure in percentuale sui contanti.
export const IMPREVISTI: Card[] = [
  { id: 'imp-macchina-caffe', text: 'Si rompe la macchina del caffè. Riparazione: 300 €.', effect: { kind: 'fisso', amount: -300 } },
  { id: 'imp-multa-insegna', text: "Multa per l'insegna non in regola: 200 €.", effect: { kind: 'fisso', amount: -200 } },
  { id: 'imp-bolletta', text: 'Bolletta della luce più alta del previsto: 250 €.', effect: { kind: 'fisso', amount: -250 } },
  { id: 'imp-corso', text: 'Corso di aggiornamento obbligatorio: 150 €.', effect: { kind: 'fisso', amount: -150 } },
  { id: 'imp-perdita-acqua', text: "Perdita d'acqua nel locale. Idraulico: 400 €.", effect: { kind: 'fisso', amount: -400 } },
  { id: 'imp-furto', text: 'Furto in negozio: perdi il 10% dei tuoi contanti.', effect: { kind: 'percentuale', pct: -10 } },
  { id: 'imp-assicurazione', text: "Rinnovo dell'assicurazione: paghi il 5% dei tuoi contanti.", effect: { kind: 'percentuale', pct: -5 } },
  { id: 'imp-mancia', text: 'Un cliente soddisfatto lascia una grossa mancia: 100 €.', effect: { kind: 'fisso', amount: 100 } },
  { id: 'imp-recensione', text: 'Recensione a 5 stelle: arrivano nuovi clienti. Incassi 300 €.', effect: { kind: 'fisso', amount: 300 } },
  { id: 'imp-rimborso', text: 'Il fornitore ti rimborsa la merce difettosa: 200 €.', effect: { kind: 'fisso', amount: 200 } },
  { id: 'imp-bando', text: 'Vinci un bando del Comune per giovani imprenditori: 500 €.', effect: { kind: 'fisso', amount: 500 } },
  { id: 'imp-evento-piazza', text: 'Evento in piazza: incasso extra di 250 €.', effect: { kind: 'fisso', amount: 250 } },
  { id: 'imp-premio', text: "Premio dell'associazione commercianti: 150 €.", effect: { kind: 'fisso', amount: 150 } },
  { id: 'imp-investimento', text: 'Un piccolo investimento è andato bene: guadagni il 5% dei tuoi contanti.', effect: { kind: 'percentuale', pct: 5 } },
];
