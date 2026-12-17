import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { businessById, ownerOf } from '../game';
import type { Content, GameState, SeatId, TileKind } from '../game';
import { Forma, identita, Personaggio, type Umore } from './identita';
import { Illustrazione, haIllustrazione } from './Illustrazione';
import { useEffetti } from '../lib/grafica';
import { PedineTabellone } from './PedineTabellone';

// Il tabellone 2D: le 24 caselle formano un anello di 9 × 5 attorno al pannello centrale.
// Su ogni casella c'è il minimo: disegno e nome. Prezzi e scontrini si leggono nel pannello
// centrale quando una pedina ci arriva sopra.

const COLONNE = 9;
const RIGHE = 5;

/**
 * Il Via è disegnato nell'angolo in alto a sinistra: la casella 0 del percorso occupa il posto 0
 * dell'anello (i posti si contano in senso orario dall'angolo in alto a sinistra).
 * Gli altri 3 angoli toccano agli Imprevisti.
 */
const POSTO_DEL_VIA = 0;

/** Posizione nella griglia del posto numero i dell'anello (senso orario, partendo in alto a sinistra). */
function cella(i: number): { col: number; riga: number } {
  if (i < COLONNE) return { col: i + 1, riga: 1 };
  if (i < COLONNE + RIGHE - 2) return { col: COLONNE, riga: i - COLONNE + 2 };
  if (i < 2 * COLONNE + RIGHE - 2) return { col: COLONNE - (i - (COLONNE + RIGHE - 2)), riga: RIGHE };
  return { col: 1, riga: RIGHE - 1 - (i - (2 * COLONNE + RIGHE - 2)) };
}

const GLIFO: Record<Exclude<TileKind, 'attivita'>, string> = {
  via: '▶',
  imprevisto: '!',
  fornitore: '%',
  sosta: '❚❚',
};

const NOME_BREVE: Record<Exclude<TileKind, 'attivita'>, string> = {
  via: 'Via',
  imprevisto: 'Imprevisto',
  fornitore: 'Fornitore',
  sosta: 'Sosta libera',
};

/** Le categorie che hanno un colore sul tabellone (la striscia in cima alla casella). */
const CATEGORIE = ['ristorazione', 'benessere', 'servizi'];

export function Tabellone({
  state,
  content,
  posizioni,
  evidenzia,
  umori,
  diTurno,
  semplice = false,
  children,
}: {
  state: GameState;
  content: Content;
  /** Dove disegnare ogni pedina (può differire dallo stato durante l'animazione). */
  posizioni: Record<SeatId, number>;
  /** L'espressione dei personaggi che non sono sereni (solo decorazione). */
  umori?: Record<SeatId, Umore>;
  /** Casella da evidenziare (quella della pedina di turno). */
  evidenzia: number | null;
  /** Le pedine di turno: in 3D hanno un anello giallo attorno alla base. */
  diTurno?: SeatId[];
  /** Sul dispositivo dell'alunno: niente 3D e caselle ferme (il 3D è solo sulla lavagna). */
  semplice?: boolean;
  children: ReactNode;
}) {
  // Con gli effetti accesi le caselle si muovono un po' (vedi "Caselle vive" in stile.css).
  const vivo = useEffetti() && !semplice;
  const radice = useRef<HTMLDivElement>(null);
  // Quando le pedine 3D sono disegnate, quelle 2D sulle caselle si nascondono.
  const [treD, setTreD] = useState(false);
  const classi = ['tabellone'];
  if (vivo) classi.push('tabellone-vivo');
  if (treD) classi.push('con-pedine-3d');
  return (
    <div ref={radice} className={classi.join(' ')}>
      {content.board.map((t, i) => {
        const { col, riga } = cella((i + POSTO_DEL_VIA) % content.board.length);
        const qui = state.seats.filter((s) => posizioni[s.id] === i);
        const classi = ['casella', `casella-${t.kind}`];
        if (evidenzia === i) classi.push('casella-attiva');
        // "--ordine" sfasa le animazioni delle caselle: non si muovono mai tutte insieme.
        const stile: CSSProperties & Record<string, string | number> = { gridColumn: col, gridRow: riga, '--ordine': i };

        let corpo: ReactNode;
        if (t.kind === 'attivita' && t.businessId) {
          const b = businessById(content, t.businessId);
          const owner = ownerOf(state, b.id);
          const categoria = CATEGORIE.find((c) => b.tags.includes(c));
          if (categoria) classi.push(`casella-${categoria}`);
          if (owner) {
            classi.push('casella-venduta');
            stile['--proprietario'] = identita(owner.color).colore;
          }
          corpo = (
            <>
              <div className="casella-categoria" />
              <div className="casella-disegno">
                <Illustrazione id={b.id} size={76} />
              </div>
              <div className="casella-nome">{b.name}</div>
              {owner && (
                // Comprata: bordo del colore di chi l'ha comprata, e la sua forma nell'angolo
                <span className="casella-proprietario" role="img" aria-label={`Di ${owner.name}`}>
                  <Forma indice={owner.color} size={26} />
                </span>
              )}
            </>
          );
        } else {
          const kind = t.kind as Exclude<TileKind, 'attivita'>;
          corpo = (
            <>
              {/* Con il disegno la casella è una piccola carta; senza, resta il segno di prima */}
              <div className={haIllustrazione(kind) ? 'casella-glifo casella-glifo-disegno' : 'casella-glifo'} aria-hidden="true">
                {haIllustrazione(kind) ? <Illustrazione id={kind} size={50} /> : GLIFO[kind]}
              </div>
              <div className="casella-nome">{NOME_BREVE[kind]}</div>
            </>
          );
        }

        return (
          <div key={i} className={classi.join(' ')} style={stile}>
            {corpo}
            {qui.length > 0 && (
              <div className="casella-pedine">
                {qui.map((s) => (
                  <span key={s.id} className="pedina" title={s.name}>
                    <Personaggio indice={s.color} size={30} umore={umori?.[s.id]} />
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="tabellone-centro">{children}</div>
      {!semplice && (
      <PedineTabellone
        tabellone={radice}
        onPronta={setTreD}
        pedine={state.seats.map((s) => ({
          id: s.id,
          indice: s.color,
          casella: posizioni[s.id] ?? s.position,
          ride: umori?.[s.id] === 'felice',
          diTurno: diTurno?.includes(s.id) ?? false,
        }))}
      />
      )}
    </div>
  );
}
