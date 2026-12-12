import type { ReactNode } from 'react';

/** Selettore numerico a prova di tocco: [ − ] valore [ + ]. Niente tastiera. */
export function Passo({
  valore,
  min,
  max,
  passo = 1,
  onCambia,
  mostra,
  etichetta,
}: {
  valore: number;
  min: number;
  max: number;
  passo?: number;
  onCambia: (n: number) => void;
  mostra?: (n: number) => ReactNode;
  etichetta: string;
}) {
  return (
    <div className="passo" role="group" aria-label={etichetta}>
      <button
        type="button"
        className="pulsante tondo"
        onClick={() => onCambia(Math.max(min, valore - passo))}
        disabled={valore <= min}
        aria-label={`Diminuisci: ${etichetta}`}
      >
        −
      </button>
      <output className="passo-valore">{mostra ? mostra(valore) : valore}</output>
      <button
        type="button"
        className="pulsante tondo"
        onClick={() => onCambia(Math.min(max, valore + passo))}
        disabled={valore >= max}
        aria-label={`Aumenta: ${etichetta}`}
      >
        +
      </button>
    </div>
  );
}
