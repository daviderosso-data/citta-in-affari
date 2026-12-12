import { lazy, Suspense, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useGrafica3D } from '../lib/grafica';
import { Ripiego } from './Ripiego';

const Podio3D = lazy(() => import('../three/Podio3D'));

// Devono restare uguali alle misure della scena in src/three/Podio3D.tsx: non si importano da lì
// per non scaricare il 3D quando non serve.
const PASSO = 2.6;
const ALTEZZA_SCENA = 3.75;
const LARGHEZZA_SCENA = 3 * PASSO + 0.9;
/** Spazio da lasciare sotto la scena per nome e punti, in px del palco. */
const ALTEZZA_CARTELLINI = 84;

export interface PostoSulPodio {
  seatId: string;
  posizione: number;
  indice: number;
  nome: string;
  punti: string;
}

/**
 * Il podio della schermata finale. In 3D se si può; "piano" è il podio 2D di sempre, usato quando
 * il 3D è spento, mentre si scarica o se si rompe.
 */
export function Podio({ posti, piano }: { posti: PostoSulPodio[]; piano: ReactNode }) {
  const treD = useGrafica3D();
  const spazio = useRef<HTMLElement>(null);
  const [zoom, setZoom] = useState(0);

  // Lo zoom si decide dallo spazio che la schermata lascia al podio (tolti i cartellini con i nomi):
  // la scena prende poi esattamente l'altezza che le serve, così i nomi restano attaccati ai gradini.
  useLayoutEffect(() => {
    const el = spazio.current;
    if (!el) return;
    const misura = () =>
      setZoom(Math.max(0, Math.floor(Math.min((el.clientHeight - ALTEZZA_CARTELLINI) / ALTEZZA_SCENA, el.clientWidth / LARGHEZZA_SCENA))));
    misura();
    const occhio = new ResizeObserver(misura);
    occhio.observe(el);
    return () => occhio.disconnect();
  }, [treD]);

  const classico = (
    <section className="podio" aria-label="Podio">
      {piano}
    </section>
  );
  if (!treD) return classico;

  return (
    <Ripiego alternativa={classico}>
      <section className="podio podio-3d" aria-label="Podio" ref={spazio}>
        <div className="podio-scena" style={{ height: ALTEZZA_SCENA * zoom }}>
          {zoom > 0 && (
            <Suspense fallback={null}>
              <Podio3D posti={posti} zoom={zoom} />
            </Suspense>
          )}
        </div>
        <div className="podio-nomi">
          {posti.map((p) => (
            <div key={p.seatId} className="podio-cartello" style={{ width: Math.max(120, PASSO * zoom) }}>
              <strong className="podio-nome">
                {p.posizione}° {p.nome}
              </strong>
              <span className="podio-punti">{p.punti}</span>
            </div>
          ))}
        </div>
      </section>
    </Ripiego>
  );
}
