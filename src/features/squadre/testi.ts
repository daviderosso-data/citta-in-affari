// Trasforma quello che è successo nel turno in frasi brevi da mostrare nel riepilogo.

import { businessById, seatById } from '../../game';
import type { Content, GameState, Outcome } from '../../game';
import { euro } from '../../lib/formato';

export interface RigaEsito {
  testo: string;
  /** Variazione dei contanti, se c'è. */
  importo?: number;
  nota?: string;
}

export function rigaEsito(o: Outcome, state: GameState, content: Content): RigaEsito | null {
  switch (o.type) {
    case 'via':
      return { testo: 'Conto del Via', importo: o.breakdown.net };
    case 'prestitoForzato':
      return {
        testo: 'Prestito obbligatorio dalla banca',
        importo: o.amount,
        nota: 'I contanti non bastavano. Su questo prestito pagherete gli interessi a ogni giro.',
      };
    case 'scontrino': {
      const owner = seatById(state, o.ownerId);
      return {
        testo: `Scontrino pagato a ${owner?.name ?? 'un\'altra squadra'}`,
        importo: -o.amount,
        nota: businessById(content, o.businessId).name,
      };
    }
    case 'proprio':
      return { testo: `${businessById(content, o.businessId).name} è vostra: nessuno scontrino da pagare` };
    case 'senzaContanti': {
      const b = businessById(content, o.businessId);
      return { testo: `${b.name} è libera, ma costa ${euro(b.price)}`, nota: 'Non avete abbastanza contanti per comprarla.' };
    }
    case 'acquisto': {
      const b = businessById(content, o.businessId);
      return {
        testo: `Avete comprato: ${b.name}`,
        importo: -o.price,
        nota: o.discount > 0 ? `Sconto ottenuto: ${euro(o.discount)}` : 'Prezzo pieno, senza sconto',
      };
    }
    case 'rinuncia':
      return { testo: `${businessById(content, o.businessId).name} non è stata comprata` };
    case 'contesaPersa': {
      const vincitore = o.winnerId ? seatById(state, o.winnerId)?.name : null;
      return {
        testo: `${businessById(content, o.businessId).name}: acquisto non riuscito`,
        nota: vincitore ? `L'ha ottenuta ${vincitore}.` : 'Nessuno ha risposto correttamente: resta libera.',
      };
    }
    case 'carta': {
      const card = content.cards.find((c) => c.id === o.cardId);
      return { testo: card?.text ?? 'Imprevisto', importo: o.amount };
    }
    case 'risposta':
      // Le risposte hanno un riquadro dedicato, con la spiegazione.
      return null;
    case 'banca':
      if (o.amount > 0) return { testo: `Prestito di ${euro(o.amount)}`, importo: o.amount };
      if (o.amount < 0) return { testo: `Rimborso di ${euro(-o.amount)}`, importo: o.amount };
      return { testo: 'Nessuna operazione in banca' };
    case 'sosta':
      return { testo: 'Sosta libera: un turno tranquillo' };
  }
}
