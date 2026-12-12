// Dadi in 3D per la lavagna: rotolano finché "rotola" è vero, poi si girano sulla faccia giusta.
// Il numero uscito lo decide il motore: qui si disegna soltanto.

import { Canvas, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Euler, Quaternion, type Mesh } from 'three';
import { facciaDado } from './disegni';

// Ordine delle facce di un cubo in three: +x, -x, +y, -y, +z, -z. Le facce opposte sommano 7.
const FACCE = [3, 4, 2, 5, 1, 6];

/** Rotazione che porta la faccia con quel numero verso chi guarda (+z). */
const VERSO: Record<number, [number, number, number]> = {
  1: [0, 0, 0],
  6: [0, Math.PI, 0],
  2: [Math.PI / 2, 0, 0],
  5: [-Math.PI / 2, 0, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0],
};

/** Il dado fermo è appena girato, per far vedere che è un cubo: la faccia uscita resta di fronte. */
const INCLINAZIONE = new Quaternion().setFromEuler(new Euler(0.2, -0.24, 0));

/** Spazio attorno al dado, in lati del dado: mentre rotola gli spigoli escono dal quadrato. */
const SPAZIO = 1.75;
const LATO = 0.8;

function Dado3D({ valore, rotola, x, indice }: { valore: number; rotola: boolean; x: number; indice: number }) {
  const cubo = useRef<Mesh>(null);
  const arrivo = useMemo(
    () => INCLINAZIONE.clone().multiply(new Quaternion().setFromEuler(new Euler(...VERSO[valore]))),
    [valore],
  );

  // Un dado che compare già fermo non deve "arrivare": si mostra subito sulla faccia giusta.
  useLayoutEffect(() => {
    if (!rotola) cubo.current?.quaternion.copy(arrivo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((scena, dt) => {
    const m = cubo.current;
    if (!m) return;
    if (rotola) {
      m.rotation.x += dt * (9 + indice);
      m.rotation.y += dt * (7.3 - indice);
      m.rotation.z += dt * 4.1;
      m.position.y = Math.abs(Math.sin(scena.clock.elapsedTime * 8 + indice * 1.3)) * 0.12;
    } else {
      const k = 1 - Math.exp(-dt * 16);
      m.quaternion.slerp(arrivo, k);
      m.position.y -= m.position.y * k;
    }
  });

  return (
    <mesh ref={cubo} position={[x, 0, 0]}>
      <boxGeometry args={[1, 1, 1]} />
      {FACCE.map((n, i) => (
        <meshLambertMaterial key={n} attach={`material-${i}`} map={facciaDado(n)} />
      ))}
    </mesh>
  );
}

export default function Dadi3D({ valori, rotola, size }: { valori: number[]; rotola: boolean; size: number }) {
  const lato = size * LATO;
  const altezza = lato * SPAZIO;
  return (
    <div
      className="dadi-3d"
      style={{ width: altezza * valori.length, height: altezza }}
      role="img"
      aria-label={rotola ? 'Dadi che rotolano' : `Dadi: ${valori.join(' e ')}`}
    >
      <Canvas
        orthographic
        flat
        dpr={[1, 2]}
        camera={{ zoom: lato, position: [0, 0, 10], near: 0.1, far: 50 }}
        resize={{ offsetSize: true }}
        gl={{ antialias: true, alpha: true }}
      >
        {/* luce di fronte: la faccia uscita è bianca piena, i lati restano in ombra e non confondono */}
        <ambientLight intensity={1.5} />
        <directionalLight position={[0.5, 1, 6]} intensity={2.6} />
        {valori.map((d, i) => (
          <Dado3D key={i} valore={d} rotola={rotola} indice={i} x={(i - (valori.length - 1) / 2) * SPAZIO} />
        ))}
      </Canvas>
    </div>
  );
}
