import { lazy, Suspense } from 'react';
import type { Content, GameState } from '../game';
import { ownerOf } from '../game';
import { useGrafica3D } from '../lib/grafica';
import { Ripiego } from './Ripiego';

// Come le altre scene: three si scarica solo quando serve, e la partita non lo aspetta mai.
const Citta3D = lazy(() => import('../three/Citta3D'));

/**
 * La città della partita: un negozio per ogni attività comprata, nell'ordine del tabellone.
 * È solo un abbellimento della lavagna: senza 3D (grafica semplificata, niente WebGL, scena che
 * si rompe) non si vede niente, e non manca nessuna informazione.
 */
export function Citta({ state, content }: { state: GameState; content: Content }) {
  const treD = useGrafica3D();
  if (!treD) return null;
  const lotti = content.board
    .filter((t) => t.kind === 'attivita' && t.businessId)
    .map((t) => ({ id: t.businessId as string, indice: ownerOf(state, t.businessId as string)?.color ?? null }));
  // Finché nessuno ha comprato è solo una fila di prati vuoti: meglio lasciare il pannello pulito.
  if (lotti.every((l) => l.indice === null)) return null;
  return (
    <Ripiego alternativa={null}>
      <div className="citta" aria-hidden="true">
        <Suspense fallback={null}>
          <Citta3D lotti={lotti} />
        </Suspense>
      </div>
    </Ripiego>
  );
}
