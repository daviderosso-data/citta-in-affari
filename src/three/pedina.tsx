// La pedina in 3D: la stessa forma del simbolo 2D con un po' di spessore, e la faccia del personaggio
// sul davanti. La usano il podio e la città.

import { useMemo } from 'react';
import { Path, Shape } from 'three';
import { contornoForma, identita, misureFaccia, type FormaTipo } from '../ui/identita';
import { COLORI } from './disegni';

export const SPESSORE_PEDINA = 0.26;

/** La stessa forma del simbolo 2D, larga 1, da "estrudere" per darle spessore. */
function sagoma(forma: FormaTipo): Shape {
  const s = new Shape();
  const punti = contornoForma(forma);
  if (punti) {
    punti.forEach(([x, y], i) => {
      const px = (x - 12) / 24;
      const py = (12 - y) / 24;
      if (i === 0) s.moveTo(px, py);
      else s.lineTo(px, py);
    });
    s.closePath();
  } else if (forma === 'quadrato') {
    s.moveTo(-0.4, -0.4);
    s.lineTo(0.4, -0.4);
    s.lineTo(0.4, 0.4);
    s.lineTo(-0.4, 0.4);
    s.closePath();
  } else {
    s.absarc(0, 0, 0.42, 0, Math.PI * 2, false);
    if (forma === 'anello') {
      const buco = new Path();
      buco.absarc(0, 0, 0.175, 0, Math.PI * 2, true);
      s.holes.push(buco);
    }
  }
  return s;
}

/**
 * La faccia del personaggio, appoggiata sul davanti della pedina: le stesse misure del disegno 2D
 * (quadrato 24 × 24, qui largo 1). Chi è primo ride, gli altri sorridono.
 */
function Faccia({ forma, ride }: { forma: FormaTipo; ride: boolean }) {
  const { dx, y, r, bocca, larga } = misureFaccia(forma);
  const u = 1 / 24;
  const z = SPESSORE_PEDINA / 2 + 0.006;
  const altezza = (12 - y) * u;
  const tratto = 0.7 * u;
  return (
    <group position={[0, 0, z]}>
      {[-dx, dx].map((x) =>
        ride ? (
          // Occhi chiusi dal sorriso: due archi.
          <mesh key={x} position={[x * u, altezza - r * 0.5 * u, 0]}>
            <ringGeometry args={[r * u - tratto, r * u + tratto, 20, 1, Math.PI * 0.12, Math.PI * 0.76]} />
            <meshBasicMaterial color="#ffffff" />
          </mesh>
        ) : (
          <group key={x} position={[x * u, altezza, 0]}>
            <mesh>
              <circleGeometry args={[r * u, 24]} />
              <meshBasicMaterial color="#ffffff" />
            </mesh>
            <mesh position={[0.35 * u, -0.2 * u, 0.002]}>
              <circleGeometry args={[r * 0.5 * u, 16]} />
              <meshBasicMaterial color={COLORI.inchiostro} />
            </mesh>
          </group>
        ),
      )}
      {ride ? (
        <mesh position={[0, (12 - bocca + 0.6) * u, 0]}>
          <circleGeometry args={[(larga + 0.3) * u, 24, Math.PI, Math.PI]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ) : (
        <mesh position={[0, (12 - bocca + larga * 0.9) * u, 0]}>
          <ringGeometry args={[larga * 1.25 * u - tratto, larga * 1.25 * u + tratto, 20, 1, Math.PI * 1.22, Math.PI * 0.56]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )}
    </group>
  );
}

/** Una pedina larga 1, centrata sull'origine e rivolta verso chi guarda. */
export function PedinaSolida({ indice, ride = false }: { indice: number; ride?: boolean }) {
  const { colore, forma } = identita(indice);
  const figura = useMemo(() => sagoma(forma), [forma]);
  return (
    <>
      <mesh position={[0, 0, -SPESSORE_PEDINA / 2]}>
        <extrudeGeometry args={[figura, { depth: SPESSORE_PEDINA, bevelEnabled: false, curveSegments: 28 }]} />
        <meshLambertMaterial color={colore} />
      </mesh>
      <Faccia forma={forma} ride={ride} />
    </>
  );
}
