// Trasforma quello che è successo nel turno in frasi brevi da mostrare nel riepilogo.

import { businessById, seatById, servicePriceAt } from '../../game';
import type { Content, GameState, Investment, Outcome } from '../../game';
import { euro, euroPreciso } from '../../lib/formato';

export interface RigaEsito {
  testo: string;
  /** Variazione dei contanti, se c'è. */
  importo?: number;
  nota?: string;
  /** Id dell'attività appena comprata: il riepilogo ci mette il disegno e il timbro "Venduto". */
  venduta?: string;
}

/** L'esito delle aste del turno: chi ha comprato, a quanto, e com'è andato il quiz a raffica. */
export function righeAsta(state: GameState, content: Content): RigaEsito[] {
  const righe: RigaEsito[] = [];
  for (const lot of state.auction?.lots ?? []) {
    const r = lot.result;
    if (!r) continue;
    const b = businessById(content, lot.businessId);
    const vincitore = r.winner ? seatById(state, r.winner) : undefined;
    if (!vincitore) {
      righe.push({ testo: `Asta: nessuna offerta per ${b.name}`, nota: 'Resta libera: tornerà all\'asta quando qualcuno ci capiterà sopra.' });
      continue;
    }
    const quiz =
      r.correct + r.wrong === 0
        ? 'Nessuna risposta al quiz: prezzo uguale all\'offerta.'
        : `Quiz: ${r.correct} ${r.correct === 1 ? 'giusta' : 'giuste'}, ${r.wrong} ${r.wrong === 1 ? 'sbagliata' : 'sbagliate'}, prezzo ${r.pct > 0 ? '+' : ''}${r.pct}%.`;
    righe.push({
      testo: `${vincitore.name} compra: ${b.name}`,
      nota: state.rules.features.rapidQuiz ? `Offerta ${euro(r.bid)}. ${quiz}` : `Offerta vincente: ${euro(r.bid)}.`,
      importo: -r.price,
      venduta: b.id,
    });
    if (r.loan > 0) {
      righe.push({
        testo: `Prestito della banca a ${vincitore.name}`,
        nota: 'I contanti non bastavano per pagare. Sul prestito si pagano gli interessi a ogni giro.',
        importo: r.loan,
      });
    }
  }
  return righe;
}

/**
 * Gli effetti di un investimento, uno per voce: "Clienti +20%", "Qualità -4".
 * "quota" è la parte che resta (100 = effetto pieno, 50 = dimezzato).
 */
export function effettiInvestimento(inv: Investment, quota = 100): string[] {
  const parte = (n: number) => Math.trunc((n * quota) / 100);
  const conSegno = (n: number, unita = '') => `${n > 0 ? '+' : ''}${n}${unita}`;
  const voci: Array<[string, number, string]> = [
    ['Clienti', parte(inv.customersPct), '%'],
    ['Costi variabili', parte(inv.variableCostPct), '%'],
    ['Costi fissi', parte(inv.fixedCostsPct), '%'],
    ['Qualità', parte(inv.quality), ''],
  ];
  return voci.filter(([, n]) => n !== 0).map(([nome, n, unita]) => `${nome} ${conSegno(n, unita)}`);
}

/** "listino", "+10%", "-20%": lo scalino di prezzo detto a parole. */
export function etichettaPrezzo(pct: number): string {
  return pct === 0 ? 'listino' : `${pct > 0 ? '+' : ''}${pct}%`;
}

/** "tu" = il testo si legge sul telefono di un giocatore (al singolare) e non sulla lavagna. */
export function rigaEsito(o: Outcome, state: GameState, content: Content, tu = false): RigaEsito | null {
  const v = (voi: string, singolare: string) => (tu ? singolare : voi);
  switch (o.type) {
    case 'via':
      return { testo: 'Conto del Via', importo: o.breakdown.net };
    case 'prestitoForzato':
      return {
        testo: 'Prestito obbligatorio dalla banca',
        importo: o.amount,
        nota: `I contanti non bastavano. Su questo prestito ${v('pagherete', 'pagherai')} gli interessi a ogni giro.`,
      };
    case 'scontrino': {
      const owner = seatById(state, o.ownerId);
      return {
        testo: `Scontrino pagato a ${owner?.name ?? v('un\'altra squadra', 'un altro giocatore')}`,
        importo: -o.amount,
        nota: businessById(content, o.businessId).name,
      };
    }
    case 'proprio':
      return { testo: `${businessById(content, o.businessId).name} è ${v('vostra', 'tua')}: nessuno scontrino da pagare` };
    case 'senzaContanti': {
      const b = businessById(content, o.businessId);
      return { testo: `${b.name} è libera, ma costa ${euro(b.price)}`, nota: `Non ${v('avete', 'hai')} abbastanza contanti per comprarla.` };
    }
    case 'acquisto': {
      const b = businessById(content, o.businessId);
      return {
        testo: `${v('Avete comprato', 'Hai comprato')}: ${b.name}`,
        importo: -o.price,
        nota: o.discount > 0 ? `Sconto ottenuto: ${euro(o.discount)}` : 'Prezzo pieno, senza sconto',
      };
    }
    case 'asta':
      // L'esito dell'asta ha un riquadro dedicato nel riepilogo.
      return null;
    case 'rinuncia':
      return { testo: `${businessById(content, o.businessId).name} non è stata comprata` };
    case 'contesaPersa': {
      const vincitore = o.winnerId ? seatById(state, o.winnerId)?.name : null;
      return {
        testo: `${businessById(content, o.businessId).name}: acquisto non riuscito`,
        nota: vincitore ? `L'ha ottenuta ${vincitore}.` : 'Nessuno ha risposto correttamente: resta libera.',
      };
    }
    case 'risposta':
      // La spiegazione ha un riquadro dedicato; qui va solo l'effetto della risposta.
      if (o.source === 'imprevisto') {
        return { testo: o.correct ? 'Imprevisto superato: premio' : 'Imprevisto: penale', importo: o.prize };
      }
      if (o.source === 'fornitore') {
        return o.supplierPct > 0
          ? {
              testo: `Sconto del fornitore: costi variabili -${o.supplierPct}%`,
              nota: `Vale per tutte le ${v('vostre', 'tue')} attività, fino al prossimo passaggio dal Via.`,
            }
          : { testo: 'Nessuno sconto dal fornitore' };
      }
      return null;
    case 'banca':
      return o.amount > 0
        ? { testo: `Banca: prestito di ${euro(o.amount)}`, importo: o.amount }
        : { testo: `Banca: rimborso di ${euro(-o.amount)}`, importo: o.amount };
    case 'prezzo': {
      const b = businessById(content, o.businessId);
      const pct = o.level * state.rules.priceStepPct;
      return {
        testo: `Nuovo prezzo per ${b.name}: ${etichettaPrezzo(pct)}`,
        nota: `Ogni cliente paga ${euroPreciso(servicePriceAt(state.rules, b, o.level))}. Vale dal prossimo passaggio dal Via.`,
      };
    }
    case 'investimento': {
      const b = businessById(content, o.businessId);
      const inv = content.investments.find((x) => x.id === o.investmentId);
      return {
        testo: `Investimento su ${b.name}: ${inv?.name ?? o.investmentId}`,
        nota: o.correct
          ? 'Risposta giusta: effetto pieno.'
          : `${o.answered ? 'Risposta sbagliata' : 'Tempo scaduto'}: effetto dimezzato.`,
        importo: -o.cost,
      };
    }
    case 'sosta':
      return { testo: 'Sosta libera: un turno tranquillo' };
  }
}
