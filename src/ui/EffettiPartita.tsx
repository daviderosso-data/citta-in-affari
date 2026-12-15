// Suoni e feste della lavagna. Invece di sparpagliare i suoni nei pannelli, si confronta lo stato
// della partita prima e dopo ogni mossa: dadi lanciati, pedina che fa un passo, contanti che salgono
// o scendono, attività comprata, rilancio, asta vinta, risposta giusta o sbagliata, fine partita.
// Così vale per entrambe le modalità (Squadre e la lavagna della partita individuale).
// Tutto è decorazione: niente qui cambia lo stato o i tempi di gioco.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { TEMPI_UI } from '../content';
import type { GameState, SeatId } from '../game';
import { useEffetti } from '../lib/grafica';
import { suona } from '../lib/suoni';
import { Coriandoli } from './Effetti';

interface Fotografia {
  fase: GameState['phase'];
  turno: string;
  posizioni: Record<SeatId, number>;
  contanti: Record<SeatId, number>;
  attivita: Record<SeatId, number>;
  domande: Record<SeatId, number>;
  giuste: Record<SeatId, number>;
  offerte: number;
  vinte: number;
}

function fotografa(state: GameState, posizioni: Record<SeatId, number>): Fotografia {
  const perPedina = (f: (s: GameState['seats'][number]) => number) => Object.fromEntries(state.seats.map((s) => [s.id, f(s)]));
  const lotti = state.auction?.lots ?? [];
  return {
    fase: state.phase,
    turno: `${state.round}/${state.turnIndex}`,
    posizioni: { ...posizioni },
    contanti: perPedina((s) => s.cash),
    attivita: perPedina((s) => s.businesses.length),
    domande: perPedina((s) => s.asked + s.rapidAsked + s.investAsked),
    giuste: perPedina((s) => s.correct + s.rapidCorrect + s.investCorrect),
    offerte: lotti.reduce((n, l) => n + l.bids.length, 0),
    vinte: lotti.filter((l) => l.result?.winner).length,
  };
}

const cresce = (prima: Record<string, number>, dopo: Record<string, number>) =>
  Object.keys(dopo).some((id) => id in prima && dopo[id] > prima[id]);
const cala = (prima: Record<string, number>, dopo: Record<string, number>) =>
  Object.keys(dopo).some((id) => id in prima && dopo[id] < prima[id]);

/**
 * Suona gli effetti della lavagna e dice quando fare festa (asta vinta, fine partita):
 * restituisce un numero che cambia a ogni festa, da usare come `key` di `<Festa>`.
 */
export function useEffettiPartita(state: GameState, posizioni: Record<SeatId, number>): number | null {
  const prima = useRef<Fotografia | null>(null);
  const [festa, setFesta] = useState<number | null>(null);
  const firma = JSON.stringify(fotografa(state, posizioni));

  useEffect(() => {
    const ora = fotografa(state, posizioni);
    const p = prima.current;
    prima.current = ora;
    // Al primo disegno (pagina appena aperta o ricaricata) non suona niente.
    if (!p) return;

    if (ora.fase === 'finita' && p.fase !== 'finita') {
      suona('fine');
      setFesta(performance.now());
      return;
    }
    if (ora.fase === 'movimento' && (p.fase !== 'movimento' || p.turno !== ora.turno)) {
      suona('dadi');
      return;
    }
    if (ora.fase === 'movimento' && cresce(p.posizioni, ora.posizioni)) suona('passo');
    else if (ora.fase === 'movimento' && cala(p.posizioni, ora.posizioni)) suona('passo');

    if (ora.vinte > p.vinte) {
      suona('asta');
      setFesta(performance.now());
      return;
    }
    if (ora.offerte > p.offerte) suona('rilancio');

    // Prima l'esito della risposta, poi (un attimo dopo) i soldi.
    let ritardo = 0;
    if (cresce(p.domande, ora.domande)) {
      suona(cresce(p.giuste, ora.giuste) ? 'giusta' : 'sbagliata');
      ritardo = 320;
    }
    if (cresce(p.attivita, ora.attivita)) suona('acquisto', ritardo);
    else if (cresce(p.contanti, ora.contanti)) suona('entrata', ritardo);
    else if (cala(p.contanti, ora.contanti)) suona('uscita', ritardo);
    // "firma" cambia solo quando cambia qualcosa che fa rumore: lo stato è un oggetto nuovo a ogni mossa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma]);

  return festa;
}

/** Le bandierine dei festoni: colori della città, in fila. */
const BANDIERINE = ['var(--segnale)', 'var(--ristorazione)', 'var(--benessere)', 'var(--servizi)', 'var(--imprevisto)', '#ffffff'];

/** Una fila di bandierine appesa a un filo che scende dall'alto e ondeggia. */
function Festone({ lato }: { lato: 'sinistra' | 'destra' }) {
  const n = 9;
  return (
    <svg className={`festone festone-${lato}`} viewBox="0 0 800 140" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 8 Q400 120 800 8" fill="none" stroke="var(--inchiostro)" strokeWidth="4" />
      {Array.from({ length: n }, (_, i) => {
        // Il filo è una curva: ogni bandierina sta sul punto giusto della curva.
        const t = (i + 0.5) / n;
        const x = 800 * t;
        const y = 8 + 224 * t * (1 - t);
        return (
          <polygon
            key={i}
            className="bandierina"
            style={{ '--ritardo': `${i * 45}ms` } as CSSProperties}
            points={`${x - 30},${y} ${x + 30},${y} ${x},${y + 58}`}
            fill={BANDIERINE[(i + (lato === 'destra' ? 3 : 0)) % BANDIERINE.length]}
            stroke="var(--inchiostro)"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}

const SCINTILLE = 18;

/**
 * La festa sulla lavagna: due festoni che scendono dall'alto, coriandoli e scintille dorate.
 * Si appoggia sul riquadro che la contiene (con `position: relative`), non si tocca e sparisce da sola.
 */
export function Festa() {
  const attivi = useEffetti();
  const [finita, setFinita] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setFinita(true), TEMPI_UI.festa);
    return () => window.clearTimeout(t);
  }, []);
  if (!attivi || finita) return null;
  return (
    <div className="festa" style={{ '--durata': `${TEMPI_UI.festa}ms` } as CSSProperties} aria-hidden="true">
      <Festone lato="sinistra" />
      <Festone lato="destra" />
      <Coriandoli />
      {Array.from({ length: SCINTILLE }, (_, i) => (
        <span
          key={i}
          className="scintilla"
          style={
            {
              left: `${8 + ((i * 41) % 84)}%`,
              top: `${18 + ((i * 23) % 60)}%`,
              '--ritardo': `${(i % 9) * 110}ms`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Suoni e feste della lavagna in un componente solo. Va messo come PRIMO figlio della schermata,
 * nella stessa posizione sia durante la partita sia nella schermata finale: così resta montato
 * quando la partita finisce e può suonare la fanfara.
 */
export function EffettiLavagna({ state, posizioni }: { state: GameState; posizioni: Record<SeatId, number> }) {
  const festa = useEffettiPartita(state, posizioni);
  return festa === null ? null : <Festa key={festa} />;
}
