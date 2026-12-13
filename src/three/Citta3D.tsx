// La città in 3D: una strada con un lotto per ogni attività del tabellone. Un lotto libero è un
// prato con il disegno dell'attività spento; quando qualcuno la compra spunta il negozio, con il
// disegno in vetrina, la tenda a righe del colore del proprietario e il suo personaggio sul tetto
// (colore + forma).
// È solo un abbellimento: chi possiede cosa si legge sempre anche sulle caselle del tabellone.

import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState } from 'react';
import { SRGBColorSpace, TextureLoader, type Group } from 'three';
import { movimentoRidotto } from '../lib/grafica';
import { identita } from '../ui/identita';
import { COLORI, righeTenda } from './disegni';
import { PedinaSolida } from './pedina';

export interface Lotto {
  /** Id dell'attività: è anche il nome del suo disegno in public/illustrazioni. */
  id: string;
  /** Indice dell'identità (colore + forma) di chi la possiede, oppure null se è libera. */
  indice: number | null;
}

/** Misure della scena, in "metri" di fantasia. */
const PER_FILA = 8;
const PASSO = 1.4;
const DISTANZA_FILE = 2.2;
const NEGOZIO = { l: 1.2, a: 0.98, p: 0.8 };
const INSEGNA = 0.8;
/** Quanta scena deve entrare nel riquadro: da qui si ricava lo zoom. */
const LARGHEZZA_SCENA = PER_FILA * PASSO + 0.3;
const ALTEZZA_SCENA = 3.12;
/** Dove guarda la camera (il centro di quello che si vede) e da dove. */
const CENTRO: [number, number, number] = [0, 0.47, -DISTANZA_FILE / 2];
const CAMERA: [number, number, number] = [0, CENTRO[1] + 6, CENTRO[2] + 10];

const PRATO = '#bfe3c0';
const SPENTO = '#9fb0c2';

/** Durata della comparsa di un negozio e distanza fra uno e il successivo, in secondi. */
const COMPARSA = 0.45;
const SCARTO = 0.12;

// I negozi già visti aperti in questa pagina: spunta solo chi è stato comprato dall'ultima volta
// (la scena si rimonta a ogni turno, e non deve ricostruire la città ogni volta).
const giaAperti = new Set<string>();
const chiave = (l: Lotto) => `${l.id}/${l.indice}`;

function Disegno({ id, spento }: { id: string; spento: boolean }) {
  const disegno = useLoader(TextureLoader, `/illustrazioni/${id}.webp`);
  disegno.colorSpace = SRGBColorSpace;
  return (
    <mesh>
      <planeGeometry args={[INSEGNA, INSEGNA]} />
      <meshBasicMaterial map={disegno} color={spento ? SPENTO : '#ffffff'} transparent alphaTest={0.4} />
    </mesh>
  );
}

function Negozio({ lotto, ritardo, fermo }: { lotto: Lotto & { indice: number }; ritardo: number | null; fermo: boolean }) {
  const gruppo = useRef<Group>(null);
  const colore = identita(lotto.indice).colore;

  useFrame((scena) => {
    const g = gruppo.current;
    if (!g) return;
    if (fermo || ritardo === null) {
      g.scale.setScalar(1);
      return;
    }
    // Spunta da terra e supera di poco la sua misura prima di fermarsi.
    const k = Math.min(1, Math.max(0, (scena.clock.elapsedTime - ritardo) / COMPARSA));
    g.scale.setScalar(k === 0 ? 0.001 : 1 + 0.18 * Math.sin(k * Math.PI) - (1 - k) * (1 - k));
  });

  const { l, a, p } = NEGOZIO;
  return (
    <group ref={gruppo} scale={fermo || ritardo === null ? 1 : 0.001}>
      <mesh position={[0, a / 2, 0]}>
        <boxGeometry args={[l, a, p]} />
        <meshLambertMaterial color={COLORI.carta} />
      </mesh>
      {/* il tetto chiaro: il personaggio colorato che ci sta sopra deve staccarsi bene */}
      <mesh position={[0, a + 0.05, 0]}>
        <boxGeometry args={[l + 0.1, 0.1, p + 0.1]} />
        <meshLambertMaterial color={COLORI.vetro} />
      </mesh>
      {/* il disegno dell'attività in vetrina, sotto la tenda a righe */}
      <group position={[0, INSEGNA / 2 + 0.02, p / 2 + 0.01]}>
        <Disegno id={lotto.id} spento={false} />
      </group>
      <mesh position={[0, a - 0.09, p / 2 + 0.13]} rotation={[0.75, 0, 0]}>
        <boxGeometry args={[l, 0.04, 0.34]} />
        <meshLambertMaterial map={righeTenda(colore)} />
      </mesh>
      {/* il personaggio del proprietario, sul tetto */}
      <group position={[0, a + 0.1 + 0.27, 0.12]} scale={0.54}>
        <PedinaSolida indice={lotto.indice} />
      </group>
    </group>
  );
}

function LottoLibero({ id }: { id: string }) {
  return (
    <group position={[0, INSEGNA / 2 + 0.03, 0]}>
      <Disegno id={id} spento />
    </group>
  );
}

/** Tiene la camera puntata sul centro della scena e lo zoom adatto allo spazio che c'è. */
function Inquadra() {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    camera.position.set(...CAMERA);
    camera.lookAt(...CENTRO);
    camera.zoom = Math.max(1, Math.min(size.width / LARGHEZZA_SCENA, size.height / ALTEZZA_SCENA));
    camera.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);
  return null;
}

export default function Citta3D({ lotti }: { lotti: Lotto[] }) {
  // Chi è stato comprato dall'ultima volta che si è vista la città: spunta, uno dopo l'altro.
  const [nuovi] = useState(() => lotti.filter((l) => l.indice !== null && !giaAperti.has(chiave(l))).map(chiave));
  const [fermo, setFermo] = useState(() => movimentoRidotto() || nuovi.length === 0);

  useEffect(() => {
    for (const l of lotti) if (l.indice !== null) giaAperti.add(chiave(l));
  }, [lotti]);

  // Finita la comparsa la scena smette di ridisegnarsi: resta ferma finché non cambia qualcosa.
  useEffect(() => {
    if (fermo) return;
    const durata = (0.3 + Math.min(nuovi.length, 8) * SCARTO + COMPARSA) * 1000 + 600;
    const id = setTimeout(() => setFermo(true), durata);
    return () => clearTimeout(id);
  }, [fermo, nuovi.length]);

  const file = Math.ceil(lotti.length / PER_FILA);
  return (
    <Canvas
      orthographic
      flat
      dpr={[1, 2]}
      frameloop={fermo ? 'demand' : 'always'}
      camera={{ position: CAMERA, near: 0.1, far: 60 }}
      resize={{ offsetSize: true }}
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
    >
      <Inquadra />
      <ambientLight intensity={1.6} />
      <directionalLight position={[2, 8, 5]} intensity={2.2} />
      {Array.from({ length: file }, (_, fila) => {
        // La prima fila di attività del tabellone sta dietro, l'ultima davanti.
        const z = -(file - 1 - fila) * DISTANZA_FILE;
        const suaFila = lotti.slice(fila * PER_FILA, (fila + 1) * PER_FILA);
        return (
          <group key={fila} position={[0, 0, z]}>
            {/* il marciapiede della fila */}
            <mesh position={[0, -0.05, 0.1]}>
              <boxGeometry args={[PER_FILA * PASSO + 0.1, 0.1, 1.5]} />
              <meshLambertMaterial color={COLORI.selciato} />
            </mesh>
            {suaFila.map((lotto, i) => {
              const posto = nuovi.indexOf(chiave(lotto));
              return (
                <group key={lotto.id} position={[(i - (suaFila.length - 1) / 2) * PASSO, 0, 0]}>
                  <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <planeGeometry args={[PASSO - 0.12, 0.95]} />
                    <meshLambertMaterial color={lotto.indice === null ? PRATO : COLORI.carta} />
                  </mesh>
                  <Suspense fallback={null}>
                    {lotto.indice === null ? (
                      <LottoLibero id={lotto.id} />
                    ) : (
                      <Negozio
                        lotto={{ ...lotto, indice: lotto.indice }}
                        ritardo={posto < 0 ? null : 0.3 + Math.min(posto, 8) * SCARTO}
                        fermo={fermo}
                      />
                    )}
                  </Suspense>
                </group>
              );
            })}
          </group>
        );
      })}
    </Canvas>
  );
}
