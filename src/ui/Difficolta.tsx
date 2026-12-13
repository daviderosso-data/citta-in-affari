import { NOME_DIFFICOLTA } from '../content';
import type { Difficulty } from '../game';

/** Quanti pallini pieni: la difficoltà si legge anche senza distinguere i colori. */
const PALLINI: Record<Difficulty, string> = { facile: '●○○', normale: '●●○', difficile: '●●●' };

/** Classi per il bordo colorato attorno a una domanda (verde, giallo, rosso). */
export function cornice(d: Difficulty | undefined): string {
  return d ? ` cornice-difficolta difficolta-${d}` : '';
}

/** Etichetta "●●○ Normale" nel colore della difficoltà. */
export function EtichettaDifficolta({ d }: { d: Difficulty | undefined }) {
  if (!d) return null;
  return (
    <span className={`etichetta-difficolta difficolta-${d}`}>
      <span aria-hidden="true">{PALLINI[d]}</span> {NOME_DIFFICOLTA[d]}
    </span>
  );
}
