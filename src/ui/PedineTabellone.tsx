// Le pedine 3D sopra il tabellone 2D. Misura dove stanno le caselle (in px del palco) e passa le
// misure alla scena, che si scarica solo quando serve. Finché la scena non ha disegnato niente
// (si sta scaricando, il 3D è spento, WebGL manca o la scena si rompe) restano le pedine 2D.

import { lazy, Suspense, useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { PedinaInScena, Rettangolo } from '../three/Pedine3D';
import { useGrafica3D } from '../lib/grafica';
import { Ripiego } from './Ripiego';

const Pedine3D = lazy(() => import('../three/Pedine3D'));

export type { PedinaInScena };

interface Misure {
  celle: Rettangolo[];
  /** Dove sta il tabellone dentro il palco: la tela si stende esattamente lì sopra. */
  x: number;
  y: number;
  larghezza: number;
  altezza: number;
}

/**
 * Le caselle sono i figli `.casella` del tabellone, nell'ordine del percorso.
 * Il tabellone NON è "position: relative" (lo usano come riferimento il conto del Via e gli altri
 * riquadri che lo coprono): tabellone, caselle e tela si misurano tutti dallo stesso antenato.
 */
function misura(tabellone: HTMLElement): Misure {
  const x = tabellone.offsetLeft;
  const y = tabellone.offsetTop;
  const celle = Array.from(tabellone.querySelectorAll<HTMLElement>(':scope > .casella')).map((c) => ({
    x: c.offsetLeft - x,
    y: c.offsetTop - y,
    l: c.offsetWidth,
    a: c.offsetHeight,
  }));
  return { celle, x, y, larghezza: tabellone.offsetWidth, altezza: tabellone.offsetHeight };
}

export function PedineTabellone({
  tabellone,
  pedine,
  onPronta,
}: {
  tabellone: RefObject<HTMLDivElement | null>;
  pedine: PedinaInScena[];
  /** Chiamata quando la scena ha disegnato: da lì in poi le pedine 2D si nascondono. */
  onPronta: (pronta: boolean) => void;
}) {
  const treD = useGrafica3D();
  const [misure, setMisure] = useState<Misure | null>(null);

  // useEffect e non useLayoutEffect: il "ref" del tabellone (che contiene questo componente)
  // è pronto solo dopo gli effetti di layout dei figli.
  useEffect(() => {
    const el = tabellone.current;
    if (!el || !treD) return;
    const aggiorna = () => setMisure(misura(el));
    aggiorna();
    // Il palco ha misure fisse, ma i caratteri possono arrivare dopo e cambiare di poco le righe.
    const osserva = new ResizeObserver(aggiorna);
    osserva.observe(el);
    return () => osserva.disconnect();
  }, [tabellone, treD]);

  useLayoutEffect(() => {
    if (!treD) onPronta(false);
  }, [treD, onPronta]);

  if (!treD || !misure || misure.celle.length === 0) return null;
  return (
    <Ripiego alternativa={<Spenta onPronta={onPronta} />}>
      <div
        className="pedine-3d"
        aria-hidden="true"
        style={{ left: misure.x, top: misure.y, width: misure.larghezza, height: misure.altezza }}
      >
        <Suspense fallback={null}>
          <Pedine3D
            pedine={pedine}
            celle={misure.celle}
            larghezza={misure.larghezza}
            altezza={misure.altezza}
            onPronta={() => onPronta(true)}
          />
        </Suspense>
      </div>
    </Ripiego>
  );
}

/** Se la scena si rompe tornano le pedine 2D. */
function Spenta({ onPronta }: { onPronta: (pronta: boolean) => void }) {
  useLayoutEffect(() => onPronta(false), [onPronta]);
  return null;
}
