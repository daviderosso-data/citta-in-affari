// Il podio in 3D: tre gradini in una piazzetta, le pedine (stessa forma e colore di sempre) che
// ci cadono sopra, i negozi con la tenda a righe sullo sfondo. Nomi e punti restano scritti in HTML,
// sotto la scena: qui dentro non c'è nessun testo da leggere oltre alla posizione.

import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Path, Shape, type Group } from 'three';
import { movimentoRidotto } from '../lib/grafica';
import { contornoForma, identita, misureFaccia, type FormaTipo } from '../ui/identita';
import { CARATTERE_GRADINO, COLORI, righeTenda, scrittaGradino } from './disegni';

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

const LATO_GRADINO = 1.5;
const ALTEZZE: Record<number, number> = { 1: 1.3, 2: 0.95, 3: 0.65 };
const SPESSORE_PEDINA = 0.26;

/** I negozi sullo sfondo: posizione, larghezza, altezza. Al centro è basso: dietro al primo c'è cielo. */
const NEGOZI = [
  { x: -5.0, l: 1.5, a: 1.6 },
  { x: -3.3, l: 1.4, a: 2.15 },
  { x: -1.65, l: 1.5, a: 1.45 },
  { x: 0, l: 1.4, a: 1.2 },
  { x: 1.65, l: 1.5, a: 1.7 },
  { x: 3.3, l: 1.4, a: 2.2 },
  { x: 5.0, l: 1.5, a: 1.5 },
];
const Z_NEGOZI = -2.6;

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

function Pedina({ indice, cima, ritardo, fermo, ride }: { indice: number; cima: number; ritardo: number; fermo: boolean; ride: boolean }) {
  const gruppo = useRef<Group>(null);
  const { colore, forma } = identita(indice);
  const figura = useMemo(() => sagoma(forma), [forma]);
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
      <mesh position={[0, 0, -SPESSORE_PEDINA / 2]}>
        <extrudeGeometry args={[figura, { depth: SPESSORE_PEDINA, bevelEnabled: false, curveSegments: 28 }]} />
        <meshLambertMaterial color={colore} />
      </mesh>
      <Faccia forma={forma} ride={ride} />
    </group>
  );
}

function Gradino({ posto, x, ritardo, fermo, scritte }: { posto: PostoPodio; x: number; ritardo: number; fermo: boolean; scritte: boolean }) {
  const a = ALTEZZE[posto.posizione] ?? ALTEZZE[3];
  const primo = posto.posizione === 1;
  // "scritte" cambia quando il carattere è pronto: la scritta si ridisegna con quello giusto.
  const numero = useMemo(
    () => scrittaGradino(`${posto.posizione}°`, primo ? COLORI.inchiostro : COLORI.carta),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [posto.posizione, primo, scritte],
  );
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, a / 2, 0]}>
        <boxGeometry args={[LATO_GRADINO, a, LATO_GRADINO]} />
        <meshLambertMaterial color={primo ? COLORI.segnale : COLORI.inchiostro} />
      </mesh>
      <mesh position={[0, a / 2, LATO_GRADINO / 2 + 0.01]}>
        <planeGeometry args={[Math.min(0.82, a), Math.min(0.82, a)]} />
        <meshBasicMaterial map={numero} transparent />
      </mesh>
      <Pedina indice={posto.indice} cima={a} ritardo={ritardo} fermo={fermo} ride={primo} />
    </group>
  );
}

function Negozio({ x, l, a, colore }: { x: number; l: number; a: number; colore: string }) {
  const finestre = Math.max(0, Math.floor((a - 1.0) / 0.5));
  return (
    <group position={[x, 0, Z_NEGOZI]}>
      <mesh position={[0, a / 2, 0]}>
        <boxGeometry args={[l, a, 1.2]} />
        <meshLambertMaterial color={COLORI.carta} />
      </mesh>
      <mesh position={[0, a + 0.07, 0]}>
        <boxGeometry args={[l + 0.14, 0.14, 1.34]} />
        <meshLambertMaterial color={COLORI.inchiostro} />
      </mesh>
      {/* la porta e la tenda a righe, come sulle caselle del tabellone */}
      <mesh position={[0, 0.3, 0.61]}>
        <planeGeometry args={[0.36, 0.6]} />
        <meshBasicMaterial color={COLORI.inchiostro} />
      </mesh>
      <mesh position={[0, 0.82, 0.82]} rotation={[0.5, 0, 0]}>
        <boxGeometry args={[l * 0.92, 0.06, 0.5]} />
        <meshLambertMaterial map={righeTenda(colore)} />
      </mesh>
      {Array.from({ length: finestre }, (_, riga) =>
        [-1, 1].map((lato) => (
          <mesh key={`${riga}${lato}`} position={[lato * l * 0.22, 1.28 + riga * 0.5, 0.61]}>
            <planeGeometry args={[0.3, 0.32]} />
            <meshBasicMaterial color={COLORI.vetro} />
          </mesh>
        )),
      )}
    </group>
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

  const colori = posti.map((p) => identita(p.indice).colore);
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
      {NEGOZI.map((n, i) => (
        <Negozio key={n.x} {...n} colore={colori.length ? colori[i % colori.length] : COLORI.tenda} />
      ))}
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
