// Le "texture" delle scene 3D, disegnate al volo su una tela 2D: così non servono file di immagini
// e i colori restano quelli del resto dell'app.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';
import { PUNTI } from '../ui/Dado';

export const COLORI = {
  inchiostro: '#14213d',
  carta: '#ffffff',
  segnale: '#ffc400',
  selciato: '#d3dde6',
  vetro: '#bcc8d6',
  tenda: '#9aa8b8',
};

const CARATTERE = '"Atkinson Hyperlegible", system-ui, sans-serif';

function tela(lato: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = lato;
  c.height = lato;
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}

function pronta(c: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const facce = new Map<number, CanvasTexture>();

/** Una faccia del dado: uguale al dado 2D (bianca, bordo e punti blu scuro). */
export function facciaDado(valore: number): CanvasTexture {
  let t = facce.get(valore);
  if (!t) {
    const [c, g] = tela(256);
    g.fillStyle = COLORI.inchiostro;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = COLORI.carta;
    g.beginPath();
    g.roundRect(12, 12, 232, 232, 34);
    g.fill();
    g.fillStyle = COLORI.inchiostro;
    for (const [x, y] of PUNTI[valore]) {
      g.beginPath();
      g.arc(x * 2.56, y * 2.56, 23, 0, Math.PI * 2);
      g.fill();
    }
    t = pronta(c);
    facce.set(valore, t);
  }
  return t;
}

const tende = new Map<string, CanvasTexture>();

/** La tenda a righe dei negozi, nel colore dato. */
export function righeTenda(colore: string): CanvasTexture {
  let t = tende.get(colore);
  if (!t) {
    const [c, g] = tela(64);
    g.fillStyle = COLORI.carta;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = colore;
    g.fillRect(0, 0, 32, 64);
    t = pronta(c);
    t.wrapS = RepeatWrapping;
    t.repeat.set(3, 1);
    tende.set(colore, t);
  }
  return t;
}

/** La scritta "1°" sul gradino del podio. Si ridisegna quando il carattere è stato caricato. */
export function scrittaGradino(testo: string, colore: string): CanvasTexture {
  const [c, g] = tela(256);
  g.fillStyle = colore;
  g.font = `700 150px ${CARATTERE}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(testo, 128, 138);
  return pronta(c);
}

export const CARATTERE_GRADINO = `700 150px ${CARATTERE}`;
