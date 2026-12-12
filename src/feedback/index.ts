// Risultati e commento finale di una partita: il punto d'ingresso per schermate e database.

import { ARGOMENTI, FRASI_COMMENTO, SOGLIE_COMMENTO } from '../content/commenti';
import type { Content, GameState } from '../game';
import { euro, numero } from '../lib/formato';
import { commentoFinale } from './commento';
import { risultatiDellaPartita } from './risultati';
import type { RisultatiPartita, RisultatoPedina } from './risultati';

export { commentoFinale, argomentoDebole, argomentoForte } from './commento';
export { risultatiDellaPartita, perArgomento } from './risultati';
export type { ArgomentoRisultato, DettagliRisultato, RisultatiPartita, RisultatoPedina } from './risultati';

export interface RisultatoCommentato extends RisultatoPedina {
  comment: string[];
}

export interface PartitaCommentata extends Omit<RisultatiPartita, 'pedine'> {
  pedine: RisultatoCommentato[];
}

/**
 * Risultati con il commento di ogni pedina. "voi" per squadre e coppie, "tu" per chi gioca da
 * solo: lo decide chi chiama, pedina per pedina.
 */
export function risultatiCommentati(
  state: GameState,
  content: Content,
  voce: (seatId: string) => 'tu' | 'voi',
): PartitaCommentata {
  const base = risultatiDellaPartita(state, content);
  return {
    ...base,
    pedine: base.pedine.map((r) => ({
      ...r,
      comment: commentoFinale(r, {
        pedine: base.pedine.length,
        capitaleIniziale: base.capitaleIniziale,
        soglie: SOGLIE_COMMENTO,
        frasi: FRASI_COMMENTO[voce(r.seatId)],
        argomenti: ARGOMENTI,
        euro,
        numero,
      }),
    })),
  };
}
