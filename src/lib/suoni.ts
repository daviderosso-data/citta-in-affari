// Gli effetti sonori della lavagna: dadi, passi della pedina, soldi che entrano ed escono, rilanci,
// asta vinta, risposta giusta o sbagliata, fine della partita.
// Nessun file audio: ogni suono è costruito al momento con la Web Audio API del browser
// (oscillatori e un po' di rumore), così non c'è niente da scaricare né da chiedere in licenza.
// Si sentono solo sulla lavagna (scelta del docente, dicembre 2026) e si spengono dal menu del docente.

import { useSyncExternalStore } from 'react';
import { carica, salva } from './salvataggio';

const CHIAVE = 'citta-in-affari/suoni';
const ascoltatori = new Set<() => void>();

/** Suoni accesi? Senza una scelta salvata sì. */
function accesi(): boolean {
  return carica<boolean>(CHIAVE) !== false;
}

export function scegliSuoni(si: boolean): void {
  salva(CHIAVE, si);
  ascoltatori.forEach((avvisa) => avvisa());
}

function ascolta(avvisa: () => void): () => void {
  ascoltatori.add(avvisa);
  return () => ascoltatori.delete(avvisa);
}

export function useSuoniAccesi(): boolean {
  return useSyncExternalStore(ascolta, accesi);
}

// ───────────────────────── Il "sintetizzatore" ─────────────────────────

let contesto: AudioContext | null = null;
let uscita: GainNode | null = null;
let rumoreBianco: AudioBuffer | null = null;

/**
 * Il browser lascia suonare una pagina solo dopo un tocco o un tasto: al primo gesto si prepara
 * l'audio. Prima di allora i suoni vengono semplicemente saltati.
 */
function prepara(): void {
  if (typeof window === 'undefined') return;
  const sveglia = () => {
    try {
      if (!contesto) {
        const Classe = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Classe) return;
        contesto = new Classe();
        uscita = contesto.createGain();
        uscita.gain.value = 0.55;
        uscita.connect(contesto.destination);
        rumoreBianco = contesto.createBuffer(1, contesto.sampleRate, contesto.sampleRate);
        const dati = rumoreBianco.getChannelData(0);
        for (let i = 0; i < dati.length; i++) dati[i] = Math.random() * 2 - 1;
      }
      if (contesto.state === 'suspended') void contesto.resume();
    } catch {
      contesto = null;
    }
  };
  window.addEventListener('pointerdown', sveglia, { capture: true });
  window.addEventListener('keydown', sveglia, { capture: true });
}
prepara();

interface Nota {
  /** Frequenza in Hz. */
  f: number;
  /** Partenza, in secondi da adesso. */
  t: number;
  /** Durata in secondi. */
  d: number;
  tipo?: OscillatorType;
  volume?: number;
  /** Frequenza d'arrivo: la nota scivola fin lì. */
  a?: number;
}

function nota(c: AudioContext, out: AudioNode, { f, t, d, tipo = 'sine', volume = 0.3, a }: Nota): void {
  const inizio = c.currentTime + t;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = tipo;
  osc.frequency.setValueAtTime(f, inizio);
  if (a) osc.frequency.exponentialRampToValueAtTime(a, inizio + d);
  // Attacco rapido, coda che si spegne: suona come una cosa colpita, non come un fischio.
  g.gain.setValueAtTime(0.0001, inizio);
  g.gain.exponentialRampToValueAtTime(volume, inizio + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, inizio + d);
  osc.connect(g).connect(out);
  osc.start(inizio);
  osc.stop(inizio + d + 0.05);
}

function rumore(c: AudioContext, out: AudioNode, t: number, d: number, frequenza: number, volume = 0.25): void {
  if (!rumoreBianco) return;
  const inizio = c.currentTime + t;
  const sorgente = c.createBufferSource();
  sorgente.buffer = rumoreBianco;
  const filtro = c.createBiquadFilter();
  filtro.type = 'bandpass';
  filtro.frequency.value = frequenza;
  filtro.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(volume, inizio);
  g.gain.exponentialRampToValueAtTime(0.0001, inizio + d);
  sorgente.connect(filtro).connect(g).connect(out);
  sorgente.start(inizio, Math.random() * 0.5);
  sorgente.stop(inizio + d + 0.02);
}

/** Note in Hz, per scrivere le melodie in modo leggibile. */
const DO5 = 523.25;
const MI5 = 659.25;
const SOL5 = 783.99;
const LA5 = 880;
const DO6 = 1046.5;
const MI6 = 1318.5;
const SOL6 = 1568;

export type Suono =
  | 'dadi'
  | 'passo'
  | 'entrata'
  | 'uscita'
  | 'acquisto'
  | 'rilancio'
  | 'asta'
  | 'giusta'
  | 'sbagliata'
  | 'fine';

const SUONI: Record<Suono, (c: AudioContext, o: AudioNode) => void> = {
  // Dadi che rotolano in un bicchiere e poi si fermano sul tavolo.
  dadi: (c, o) => {
    const colpi = [0, 0.07, 0.13, 0.22, 0.29, 0.4, 0.48, 0.62, 0.78, 0.95];
    colpi.forEach((t, i) => {
      rumore(c, o, t, 0.05, 1800 + (i % 3) * 700, 0.35 - i * 0.02);
      nota(c, o, { f: 320 + (i % 4) * 60, t, d: 0.05, tipo: 'triangle', volume: 0.12 });
    });
  },
  // La pedina che tocca la casella: un "toc" di legno.
  passo: (c, o) => {
    nota(c, o, { f: 620, a: 300, t: 0, d: 0.08, tipo: 'sine', volume: 0.22 });
    rumore(c, o, 0, 0.03, 2500, 0.08);
  },
  // Monete che arrivano: due tintinnii.
  entrata: (c, o) => {
    nota(c, o, { f: SOL6, t: 0, d: 0.35, tipo: 'triangle', volume: 0.18 });
    nota(c, o, { f: DO6 * 2, t: 0.08, d: 0.5, tipo: 'triangle', volume: 0.16 });
    nota(c, o, { f: MI6 * 2, t: 0.16, d: 0.4, tipo: 'sine', volume: 0.08 });
  },
  // Soldi che escono: monete che cadono una dopo l'altra, sempre più in basso.
  uscita: (c, o) => {
    [0, 0.09, 0.18].forEach((t, i) => nota(c, o, { f: 1400 - i * 260, a: 900 - i * 200, t, d: 0.16, tipo: 'triangle', volume: 0.13 }));
  },
  // Un acquisto: il registratore di cassa ("ka-ching").
  acquisto: (c, o) => {
    rumore(c, o, 0, 0.09, 3200, 0.3);
    nota(c, o, { f: 220, t: 0, d: 0.08, tipo: 'square', volume: 0.06 });
    nota(c, o, { f: MI6, t: 0.1, d: 0.6, tipo: 'triangle', volume: 0.2 });
    nota(c, o, { f: SOL6, t: 0.1, d: 0.6, tipo: 'sine', volume: 0.12 });
  },
  // Un rilancio all'asta: un colpo leggero sul banco.
  rilancio: (c, o) => {
    nota(c, o, { f: 180, a: 90, t: 0, d: 0.14, tipo: 'sine', volume: 0.4 });
    rumore(c, o, 0, 0.05, 1200, 0.18);
  },
  // Asta vinta: martelletto e una piccola fanfara.
  asta: (c, o) => {
    nota(c, o, { f: 160, a: 80, t: 0, d: 0.2, tipo: 'sine', volume: 0.5 });
    rumore(c, o, 0, 0.07, 900, 0.3);
    [DO5, MI5, SOL5].forEach((f, i) => {
      nota(c, o, { f, t: 0.25 + i * 0.12, d: 0.22, tipo: 'square', volume: 0.07 });
      nota(c, o, { f, t: 0.25 + i * 0.12, d: 0.25, tipo: 'triangle', volume: 0.14 });
    });
    nota(c, o, { f: DO6, t: 0.61, d: 0.7, tipo: 'square', volume: 0.07 });
    nota(c, o, { f: DO6, t: 0.61, d: 0.75, tipo: 'triangle', volume: 0.16 });
  },
  giusta: (c, o) => {
    nota(c, o, { f: MI5, t: 0, d: 0.18, tipo: 'triangle', volume: 0.2 });
    nota(c, o, { f: LA5, t: 0.12, d: 0.4, tipo: 'triangle', volume: 0.22 });
  },
  // Sbagliata: due note basse e morbide, senza ronzii fastidiosi.
  sbagliata: (c, o) => {
    nota(c, o, { f: 330, t: 0, d: 0.22, tipo: 'sine', volume: 0.22 });
    nota(c, o, { f: 247, t: 0.18, d: 0.4, tipo: 'sine', volume: 0.22 });
  },
  fine: (c, o) => {
    const melodia: Array<[number, number, number]> = [
      [DO5, 0, 0.18],
      [MI5, 0.16, 0.18],
      [SOL5, 0.32, 0.18],
      [DO6, 0.48, 0.32],
      [SOL5, 0.82, 0.16],
      [DO6, 0.98, 0.9],
    ];
    for (const [f, t, d] of melodia) {
      nota(c, o, { f, t, d, tipo: 'square', volume: 0.06 });
      nota(c, o, { f, t, d: d + 0.1, tipo: 'triangle', volume: 0.16 });
    }
    nota(c, o, { f: MI6, t: 0.98, d: 0.9, tipo: 'sine', volume: 0.06 });
  },
};

/** Suona un effetto, se i suoni sono accesi e il browser è pronto. Non dà mai errori. */
export function suona(suono: Suono, ritardoMs = 0): void {
  if (!accesi() || !contesto || !uscita || contesto.state !== 'running') return;
  const c = contesto;
  const o = uscita;
  const via = () => {
    try {
      SUONI[suono](c, o);
    } catch {
      // Un suono che non parte non deve mai fermare la partita.
    }
  };
  if (ritardoMs > 0) window.setTimeout(via, ritardoMs);
  else via();
}
