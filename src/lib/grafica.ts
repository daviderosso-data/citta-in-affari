// Scelta della grafica: con le animazioni 3D oppure "semplificata" (tutto in 2D).
// Il 3D è un abbellimento: se il browser non ha WebGL, o se il docente lo spegne, il gioco è lo stesso.

import { useSyncExternalStore } from 'react';
import { carica, salva } from './salvataggio';

const CHIAVE = 'citta-in-affari/grafica';
type Scelta = 'piena' | 'semplice';

const ascoltatori = new Set<() => void>();
let webgl: boolean | null = null;

/** Il browser sa disegnare in 3D? La prova si fa una volta sola. */
export function webglDisponibile(): boolean {
  if (webgl === null) {
    try {
      const tela = document.createElement('canvas');
      webgl = Boolean(tela.getContext('webgl2') ?? tela.getContext('webgl'));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

function movimentoRidotto(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** Senza una scelta salvata: 3D, tranne per chi ha chiesto al sistema meno animazioni. */
function scelta(): Scelta {
  const salvata = carica<Scelta>(CHIAVE);
  if (salvata === 'piena' || salvata === 'semplice') return salvata;
  return movimentoRidotto() ? 'semplice' : 'piena';
}

export function scegliGraficaSemplice(semplice: boolean): void {
  salva(CHIAVE, semplice ? 'semplice' : 'piena');
  ascoltatori.forEach((avvisa) => avvisa());
}

function ascolta(avvisa: () => void): () => void {
  ascoltatori.add(avvisa);
  return () => ascoltatori.delete(avvisa);
}

/** Vero se il docente ha scelto la grafica semplificata (o il sistema chiede meno animazioni). */
export function useGraficaSemplice(): boolean {
  return useSyncExternalStore(ascolta, () => scelta() === 'semplice');
}

/** Vero se le scene 3D si possono mostrare: scelta del docente e WebGL presente. */
export function useGrafica3D(): boolean {
  const semplice = useGraficaSemplice();
  return !semplice && webglDisponibile();
}

/**
 * Vero se gli effetti animati (contanti che scorrono, coriandoli, timbri) si possono mostrare.
 * Li spegne la grafica semplificata e, in ogni caso, "riduci animazioni" del sistema.
 */
export function useEffetti(): boolean {
  const semplice = useGraficaSemplice();
  return !semplice && !movimentoRidotto();
}

/** Le cadute e i rimbalzi si saltano per chi ha chiesto meno animazioni. */
export { movimentoRidotto };
