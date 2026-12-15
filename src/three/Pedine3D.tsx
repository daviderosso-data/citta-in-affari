// Le pedine 3D sul tabellone, come in un gioco da tavolo: ogni personaggio è un gettone spesso
// con la faccia, in piedi su una base rotonda, e salta di casella in casella.
// La scena è una tela trasparente stesa sopra il tabellone 2D: le caselle restano quelle di sempre
// (si leggono, si toccano), la tela non prende i tocchi. Le misure sono px del palco:
// la camera ortografica guarda dritta, con 1 unità = 1 px, così la pedina sta esattamente sulla casella.
// È solo un abbellimento: dove sta ogni pedina lo decide lo stato; senza 3D si vedono le pedine 2D.

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';
import { movimentoRidotto } from '../lib/grafica';
import { identita } from '../ui/identita';
import { COLORI } from './disegni';
import { PedinaSolida } from './pedina';

/** Un rettangolo di casella, in px del palco dentro il tabellone. */
export interface Rettangolo {
  x: number;
  y: number;
  l: number;
  a: number;
}

export interface PedinaInScena {
  id: string;
  indice: number;
  casella: number;
  ride: boolean;
  /** La pedina di turno ha un anello giallo attorno alla base. */
  diTurno: boolean;
}

/** Larghezza della pedina in px del palco. */
const LARGHEZZA = 42;
/** Durata di un salto da una casella alla vicina, e di uno più lungo (in secondi). */
const SALTO = 0.17;
const SALTO_LUNGO = 0.45;
/** Altezza del salto in px. */
const ALTEZZA_SALTO = 34;

/**
 * Dove mettere le pedine che stanno sulla stessa casella: in fila se sono poche, poi su due file.
 * Sono spostamenti dal punto in cui stanno le pedine nella casella, in px.
 */
function sparpaglia(n: number, i: number): [number, number] {
  if (n <= 1) return [0, 0];
  const perFila = n <= 3 ? n : Math.ceil(n / 2);
  const fila = Math.floor(i / perFila);
  const nellaFila = Math.min(perFila, n - fila * perFila);
  const passo = Math.min(34, 110 / perFila);
  const colonna = i % perFila;
  return [(colonna - (nellaFila - 1) / 2) * passo, fila * 30 - (n > 3 ? 15 : 0)];
}

/** Il punto della casella dove stanno le pedine: sopra il disegno, così il nome in basso resta leggibile. */
function punto(r: Rettangolo, larghezza: number, altezza: number): [number, number] {
  return [r.x + r.l / 2 - larghezza / 2, altezza / 2 - (r.y + r.a * 0.38)];
}

function Gettone({
  pedina,
  meta,
  celle,
  scala,
}: {
  pedina: PedinaInScena;
  meta: [number, number];
  celle: Rettangolo[];
  /** Più piccola quando la casella è affollata. */
  scala: number;
}) {
  const gruppo = useRef<Group>(null);
  const ombra = useRef<Group>(null);
  // Il salto in corso: da dove parte, quando, quanto dura.
  const salto = useRef<{ da: [number, number]; a: [number, number]; inizio: number; durata: number } | null>(null);
  const dove = useRef<[number, number] | null>(null);
  const casellaPrima = useRef(pedina.casella);
  const { invalidate, clock } = useThree();

  useEffect(() => {
    const quante = celle.length;
    const distanza = Math.min(
      (pedina.casella - casellaPrima.current + quante) % quante,
      (casellaPrima.current - pedina.casella + quante) % quante,
    );
    casellaPrima.current = pedina.casella;
    if (!dove.current || movimentoRidotto()) {
      dove.current = meta;
      salto.current = null;
    } else if (dove.current[0] !== meta[0] || dove.current[1] !== meta[1]) {
      salto.current = { da: dove.current, a: meta, inizio: clock.elapsedTime, durata: distanza > 1 ? SALTO_LUNGO : SALTO };
    }
    invalidate();
    // "meta" cambia quando cambia la casella o il numero di pedine sulla casella.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta[0], meta[1]]);

  useFrame(({ clock: orologio }) => {
    const g = gruppo.current;
    const o = ombra.current;
    if (!g || !o || !dove.current) return;
    let [x, y] = dove.current;
    let su = 0;
    const s = salto.current;
    if (s) {
      const k = Math.min(1, (orologio.elapsedTime - s.inizio) / s.durata);
      // Parte svelto e rallenta arrivando; in mezzo è più in alto.
      const morbida = 1 - (1 - k) * (1 - k);
      x = s.da[0] + (s.a[0] - s.da[0]) * morbida;
      y = s.da[1] + (s.a[1] - s.da[1]) * morbida;
      su = Math.sin(k * Math.PI) * (s.durata > SALTO ? ALTEZZA_SALTO * 1.6 : ALTEZZA_SALTO);
      dove.current = [x, y];
      if (k >= 1) {
        dove.current = s.a;
        salto.current = null;
      } else invalidate();
    }
    g.position.set(x, y + su, 10);
    // Mentre è in aria l'ombra resta a terra e si stringe.
    o.position.set(x, y - LARGHEZZA * 0.52 * scala, 1);
    o.scale.setScalar(scala * (1 - Math.min(0.45, su / 120)));
  });

  const colore = identita(pedina.indice).colore;
  return (
    <>
      <group ref={ombra}>
        <mesh scale={[1, 0.34, 1]}>
          <circleGeometry args={[LARGHEZZA * 0.5, 28]} />
          <meshBasicMaterial color={COLORI.inchiostro} transparent opacity={0.28} />
        </mesh>
      </group>
      <group ref={gruppo}>
        <group scale={scala}>
        {/* Inclinata verso chi guarda: si vedono lo spessore del gettone e il piano della base */}
        <group rotation={[0.42, -0.28, 0]}>
          {/* La base rotonda del colore della pedina, con il bordo d'inchiostro */}
          <mesh position={[0, -LARGHEZZA * 0.5, 0]}>
            <cylinderGeometry args={[LARGHEZZA * 0.42, LARGHEZZA * 0.46, LARGHEZZA * 0.16, 32]} />
            <meshLambertMaterial color={colore} />
          </mesh>
          <mesh position={[0, -LARGHEZZA * 0.6, 0]}>
            <cylinderGeometry args={[LARGHEZZA * 0.47, LARGHEZZA * 0.47, LARGHEZZA * 0.05, 32]} />
            <meshLambertMaterial color={COLORI.inchiostro} />
          </mesh>
          {pedina.diTurno && (
            <mesh position={[0, -LARGHEZZA * 0.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[LARGHEZZA * 0.5, LARGHEZZA * 0.62, 36]} />
              <meshBasicMaterial color={COLORI.segnale} />
            </mesh>
          )}
          {/* Il personaggio in piedi sulla base */}
          <group position={[0, LARGHEZZA * 0.06, 0]} scale={LARGHEZZA}>
            <PedinaSolida indice={pedina.indice} ride={pedina.ride} />
          </group>
        </group>
        </group>
      </group>
    </>
  );
}

export default function Pedine3D({
  pedine,
  celle,
  larghezza,
  altezza,
  onPronta,
}: {
  pedine: PedinaInScena[];
  celle: Rettangolo[];
  larghezza: number;
  altezza: number;
  onPronta: () => void;
}) {
  // Le pedine sulla stessa casella si fanno spazio.
  const affollate = useMemo(() => {
    const quante = new Map<number, number>();
    for (const p of pedine) quante.set(p.casella, (quante.get(p.casella) ?? 0) + 1);
    return quante;
  }, [pedine]);
  const mete = useMemo(() => {
    const perCasella = new Map<number, string[]>();
    for (const p of pedine) perCasella.set(p.casella, [...(perCasella.get(p.casella) ?? []), p.id]);
    const risultato: Record<string, [number, number]> = {};
    for (const p of pedine) {
      const r = celle[p.casella];
      if (!r) continue;
      const insieme = perCasella.get(p.casella)!;
      const [dx, dy] = sparpaglia(insieme.length, insieme.indexOf(p.id));
      const [x, y] = punto(r, larghezza, altezza);
      risultato[p.id] = [x + dx, y - dy];
    }
    return risultato;
  }, [pedine, celle, larghezza, altezza]);

  // Chi sta più in basso sullo schermo va disegnato davanti.
  const ordinate = [...pedine].sort((a, b) => (mete[b.id]?.[1] ?? 0) - (mete[a.id]?.[1] ?? 0));

  return (
    <Canvas
      orthographic
      flat
      dpr={[1, 2]}
      frameloop="demand"
      camera={{ zoom: 1, position: [0, 0, 500], near: 1, far: 1000 }}
      resize={{ offsetSize: true }}
      gl={{ antialias: true, alpha: true }}
      // La tela sta sopra le caselle e il pannello: non deve mai prendere un tocco.
      style={{ pointerEvents: 'none' }}
      onCreated={() => requestAnimationFrame(onPronta)}
      aria-hidden="true"
    >
      <ambientLight intensity={1.7} />
      <directionalLight position={[-200, 400, 600]} intensity={2.1} />
      {ordinate.map((p, i) =>
        mete[p.id] ? (
          <group key={p.id} position={[0, 0, i * 3]}>
            <Gettone pedina={p} meta={mete[p.id]} celle={celle} scala={(affollate.get(p.casella) ?? 1) > 3 ? 0.78 : 1} />
          </group>
        ) : null,
      )}
    </Canvas>
  );
}
