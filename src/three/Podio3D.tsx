// Il podio in 3D: tre gradini oro, argento e bronzo uniti in un solo blocco, le pedine (stessa forma
// e colore di sempre) che ci cadono sopra, e dietro solo la sagoma chiara di una città.
// Prima c'erano negozi veri dello stesso blu dei gradini e il podio non si riconosceva (dicembre 2026).
// Nomi e punti restano scritti in HTML, sotto la scena: qui dentro c'è solo la posizione.

import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Group } from 'three';
import { movimentoRidotto } from '../lib/grafica';
import { CARATTERE_GRADINO, COLORI, scrittaGradino } from './disegni';
import { PedinaSolida } from './pedina';

export interface PostoPodio {
  seatId: string;
  posizione: number;
  /** Indice dell'identità (colore + forma) della pedina. */
  indice: number;
}

/** Misure della scena, in "metri" di fantasia. PASSO è la distanza fra due gradini. */
export const PASSO = 2.6;
/** Quanta scena deve entrare in altezza e in larghezza (serve a chi sceglie lo zoom). */
export const ALTEZZA_SCENA = 3.75;
export const LARGHEZZA_SCENA = 3 * PASSO + 0.9;

/** I gradini si toccano: larghi quasi quanto il passo, così si legge un podio solo. */
const LATO_GRADINO = PASSO - 0.04;
const PROFONDITA = 1.6;
/** Altezze ben diverse: si capisce al primo sguardo chi è primo, secondo e terzo. */
const ALTEZZE: Record<number, number> = { 1: 1.55, 2: 1.05, 3: 0.65 };
const COLORE_GRADINO: Record<number, string> = { 1: '#ffc400', 2: '#c9d3df', 3: '#d9955b' };

/** La città sullo sfondo: solo sagome piatte e chiare, lontane e basse, che non si confondono con il podio. */
const SAGOME = [
  { x: -5.2, l: 1.3, a: 1.7 },
  { x: -3.8, l: 1.1, a: 2.4 },
  { x: -2.5, l: 1.4, a: 1.5 },
  { x: -1.1, l: 1.0, a: 2.0 },
  { x: 0.2, l: 1.3, a: 1.4 },
  { x: 1.5, l: 1.1, a: 2.3 },
  { x: 2.8, l: 1.4, a: 1.6 },
  { x: 4.1, l: 1.0, a: 2.1 },
  { x: 5.3, l: 1.3, a: 1.5 },
];
const Z_SAGOME = -4.5;
const COLORE_SAGOME = '#cfe2f5';

function Pedina({ indice, cima, ritardo, fermo, ride }: { indice: number; cima: number; ritardo: number; fermo: boolean; ride: boolean }) {
  const gruppo = useRef<Group>(null);
  const riposo = cima + 0.5;

  useFrame((scena) => {
    const g = gruppo.current;
    if (!g) return;
    if (fermo) {
      g.visible = true;
      g.position.y = riposo;
      return;
    }
    const t = scena.clock.elapsedTime - ritardo;
    g.visible = t >= 0;
    const caduta = 0.42;
    const rimbalzo = 0.22;
    if (t < caduta) {
      const k = Math.max(0, t) / caduta;
      g.position.y = riposo + 3.6 * (1 - k * k);
    } else if (t < caduta + rimbalzo) {
      g.position.y = riposo + 0.16 * Math.sin(((t - caduta) / rimbalzo) * Math.PI);
    } else {
      g.position.y = riposo;
    }
  });

  return (
    <group ref={gruppo} position={[0, riposo, 0]} visible={fermo}>
      <PedinaSolida indice={indice} ride={ride} />
    </group>
  );
}

function Gradino({ posto, x, ritardo, fermo, scritte }: { posto: PostoPodio; x: number; ritardo: number; fermo: boolean; scritte: boolean }) {
  const a = ALTEZZE[posto.posizione] ?? ALTEZZE[3];
  const primo = posto.posizione === 1;
  // "scritte" cambia quando il carattere è pronto: la scritta si ridisegna con quello giusto.
  const numero = useMemo(
    () => scrittaGradino(`${posto.posizione}°`, COLORI.inchiostro),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posto.posizione, scritte],
  );
  const lato = Math.min(1.0, a * 0.8);
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, a / 2, 0]}>
        <boxGeometry args={[LATO_GRADINO, a, PROFONDITA]} />
        <meshLambertMaterial color={COLORE_GRADINO[posto.posizione] ?? COLORE_GRADINO[3]} />
      </mesh>
      {/* bordo bianco in cima: il piano del gradino si stacca dal fronte e dallo sfondo */}
      <mesh position={[0, a + 0.04, 0]}>
        <boxGeometry args={[LATO_GRADINO, 0.08, PROFONDITA]} />
        <meshLambertMaterial color={COLORI.carta} />
      </mesh>
      <mesh position={[0, a / 2, PROFONDITA / 2 + 0.01]}>
        <planeGeometry args={[lato, lato]} />
        <meshBasicMaterial map={numero} transparent />
      </mesh>
      <Pedina indice={posto.indice} cima={a} ritardo={ritardo} fermo={fermo} ride={primo} />
    </group>
  );
}

function Sagoma({ x, l, a }: { x: number; l: number; a: number }) {
  return (
    <mesh position={[x, a / 2, Z_SAGOME]}>
      <planeGeometry args={[l, a]} />
      <meshBasicMaterial color={COLORE_SAGOME} />
    </mesh>
  );
}

/** Durata dell'ingresso delle pedine: dopo, la scena smette di ridisegnarsi. */
const INGRESSO_MS = 2200;

export default function Podio3D({ posti, zoom }: { posti: PostoPodio[]; zoom: number }) {
  const [fermo, setFermo] = useState(movimentoRidotto);
  const [scritte, setScritte] = useState(() => document.fonts?.check(CARATTERE_GRADINO) ?? true);

  useEffect(() => {
    if (fermo) return;
    const id = setTimeout(() => setFermo(true), INGRESSO_MS);
    return () => clearTimeout(id);
  }, [fermo]);

  useEffect(() => {
    if (scritte) return;
    let vivo = true;
    document.fonts.load(CARATTERE_GRADINO).finally(() => vivo && setScritte(true));
    return () => {
      vivo = false;
    };
  }, [scritte]);

  // Entra per ultimo chi ha vinto.
  const ritardo = (posizione: number) => 0.25 + (3 - Math.min(3, posizione)) * 0.4;

  return (
    <Canvas
      orthographic
      flat
      dpr={[1, 2]}
      frameloop={fermo ? 'demand' : 'always'}
      camera={{ zoom, position: [0, 4.4, 10], near: 0.1, far: 60 }}
      onCreated={({ camera }) => camera.lookAt(0, 1.38, 0)}
      resize={{ offsetSize: true }}
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
    >
      <Inquadra zoom={zoom} />
      {/* luce dall'alto: il piano dei gradini è più chiaro del fronte, e si capisce che sono solidi */}
      <ambientLight intensity={1.6} />
      <directionalLight position={[2, 8, 5]} intensity={2.2} />
      {/* la piazza */}
      <mesh position={[0, -0.05, -1.05]}>
        <boxGeometry args={[12.4, 0.1, 4.7]} />
        <meshLambertMaterial color={COLORI.selciato} />
      </mesh>
      {SAGOME.map((n) => (
        <Sagoma key={n.x} {...n} />
      ))}
      {/* la base comune dei tre gradini */}
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[posti.length * PASSO + 0.3, 0.12, PROFONDITA + 0.3]} />
        <meshLambertMaterial color={COLORI.inchiostro} />
      </mesh>
      {posti.map((p, i) => (
        <Gradino
          key={p.seatId}
          posto={p}
          x={(i - (posti.length - 1) / 2) * PASSO}
          ritardo={ritardo(p.posizione)}
          fermo={fermo}
          scritte={scritte}
        />
      ))}
    </Canvas>
  );
}

/** Tiene lo zoom della camera uguale a quello deciso da fuori (cambia se cambia lo spazio). */
function Inquadra({ zoom }: { zoom: number }) {
  useFrame(({ camera, invalidate }) => {
    if (camera.zoom !== zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      invalidate();
    }
  });
  return null;
}
