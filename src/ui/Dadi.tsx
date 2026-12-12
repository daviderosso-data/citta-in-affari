import { lazy, Suspense } from 'react';
import { useGrafica3D } from '../lib/grafica';
import { Dado } from './Dado';
import { Ripiego } from './Ripiego';

// Il 3D si scarica solo quando serve: la partita non lo aspetta mai (intanto si vedono i dadi 2D).
const Dadi3D = lazy(() => import('../three/Dadi3D'));

/** I dadi della lavagna: in 3D se si può, altrimenti quelli disegnati in 2D. */
export function Dadi({ valori, rotola, size = 150 }: { valori: number[]; rotola: boolean; size?: number }) {
  const treD = useGrafica3D();
  const piani = (
    <div className="dadi">
      {valori.map((d, i) => (
        <Dado key={i} valore={d} rotola={rotola} size={size} />
      ))}
    </div>
  );
  if (!treD) return piani;
  return (
    <Ripiego alternativa={piani}>
      <Suspense fallback={piani}>
        <Dadi3D valori={valori} rotola={rotola} size={size} />
      </Suspense>
    </Ripiego>
  );
}
