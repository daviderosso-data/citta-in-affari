// Identità visiva delle pedine. Il colore non è MAI l'unico indicatore:
// ogni pedina ha anche una forma diversa (utile per chi non distingue i colori).

export type FormaTipo =
  | 'cerchio'
  | 'triangolo'
  | 'quadrato'
  | 'rombo'
  | 'stella'
  | 'esagono'
  | 'croce'
  | 'pentagono'
  | 'anello';

export interface Identita {
  colore: string;
  forma: FormaTipo;
}

export const IDENTITA: Identita[] = [
  { colore: '#1d5fd1', forma: 'cerchio' },
  { colore: '#d9480f', forma: 'triangolo' },
  { colore: '#0b8a6a', forma: 'quadrato' },
  { colore: '#8a3fc7', forma: 'rombo' },
  { colore: '#c2185b', forma: 'stella' },
  { colore: '#00798c', forma: 'esagono' },
  { colore: '#8d6e00', forma: 'croce' },
  { colore: '#5d4037', forma: 'pentagono' },
  { colore: '#37474f', forma: 'anello' },
];

/**
 * Pedine a scelta (dicembre 2026): 9 personaggi × 4 colori. L'indice di una pedina va da 0 a 35:
 * personaggio = indice % 9, colore = indice ÷ 9 (0-3). Da 0 a 8 sono le pedine di sempre.
 * In una partita il personaggio è diverso per ogni pedina (lo garantisce il database): così due
 * giocatori non si distinguono mai solo per il colore. Il colore invece si può ripetere.
 * I 4 colori di ogni personaggio sono presi dai 9 colori di base, tutti scuri abbastanza per la
 * faccia bianca: il primo è il suo colore di sempre, gli altri sono spostati di 2, 4 e 6 posti.
 */
export const PERSONAGGI = IDENTITA.length;
export const COLORI_PER_PEDINA = 4;
const SPOSTAMENTO_COLORE = [0, 2, 4, 6];

/** Il nome del personaggio, per chi usa un lettore di schermo e per le etichette di scelta. */
export const NOMI_PERSONAGGIO: Record<FormaTipo, string> = {
  cerchio: 'Cerchio',
  triangolo: 'Triangolo',
  quadrato: 'Quadrato',
  rombo: 'Rombo',
  stella: 'Stella',
  esagono: 'Esagono',
  croce: 'Croce',
  pentagono: 'Pentagono',
  anello: 'Anello',
};

/** I nomi dei 9 colori di base, nello stesso ordine di IDENTITA. */
const NOMI_COLORE = ['blu', 'arancione', 'verde', 'viola', 'fucsia', 'turchese', 'ocra', 'marrone', 'grigio'];

export const personaggioDi = (indice: number) => ((indice % PERSONAGGI) + PERSONAGGI) % PERSONAGGI;
export const coloreDi = (indice: number) => Math.floor(indice / PERSONAGGI) % COLORI_PER_PEDINA;
export const pedinaDi = (personaggio: number, colore: number) => personaggio + PERSONAGGI * colore;

function baseColore(indice: number): number {
  return (personaggioDi(indice) + SPOSTAMENTO_COLORE[coloreDi(indice)]) % PERSONAGGI;
}

export function identita(indice: number): Identita {
  return { forma: IDENTITA[personaggioDi(indice)].forma, colore: IDENTITA[baseColore(indice)].colore };
}

/** "Stella fucsia": come si chiama una pedina a voce. */
export function descriviPedina(indice: number): string {
  const nome = NOMI_PERSONAGGIO[identita(indice).forma];
  const colore = NOMI_COLORE[baseColore(indice)];
  // "Stella grigia", "Croce grigia": l'unico colore che cambia con il genere.
  const femminile = nome.endsWith('a') || nome === 'Croce';
  return `${nome} ${femminile && colore === 'grigio' ? 'grigia' : colore}`;
}

function poligono(lati: number, raggio: number, rotazione = -90): string {
  return Array.from({ length: lati }, (_, i) => {
    const a = ((rotazione + (360 / lati) * i) * Math.PI) / 180;
    return `${(12 + raggio * Math.cos(a)).toFixed(2)},${(12 + raggio * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
}

function stella(): string {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? 11 : 4.8;
    const a = ((-90 + 36 * i) * Math.PI) / 180;
    return `${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
}

const TRIANGOLO = '12,2 22.5,20.5 1.5,20.5';
const ROMBO = '12,1 23,12 12,23 1,12';
const CROCE = '8,2 16,2 16,8 22,8 22,16 16,16 16,22 8,22 8,16 2,16 2,8 8,8';

/**
 * Il contorno delle forme fatte di lati dritti, su un quadrato 24 × 24 (y verso il basso).
 * Cerchio, quadrato e anello non hanno una lista di punti: restituisce null.
 * Serve alle pedine 3D, che devono avere la stessa identica forma di quelle disegnate.
 */
export function contornoForma(forma: FormaTipo): Array<[number, number]> | null {
  const punti: Partial<Record<FormaTipo, string>> = {
    triangolo: TRIANGOLO,
    rombo: ROMBO,
    stella: stella(),
    esagono: poligono(6, 11, 0),
    croce: CROCE,
    pentagono: poligono(5, 11),
  };
  const testo = punti[forma];
  if (!testo) return null;
  return testo.split(' ').map((coppia) => coppia.split(',').map(Number) as [number, number]);
}

function figuraDi(forma: FormaTipo, colore: string, bordo: boolean) {
  const comune = {
    fill: colore,
    stroke: bordo ? '#ffffff' : 'none',
    strokeWidth: bordo ? 1.6 : 0,
    strokeLinejoin: 'round' as const,
  };
  switch (forma) {
    case 'cerchio':
      return <circle cx="12" cy="12" r="10" {...comune} />;
    case 'triangolo':
      return <polygon points={TRIANGOLO} {...comune} />;
    case 'quadrato':
      return <rect x="2.5" y="2.5" width="19" height="19" rx="2" {...comune} />;
    case 'rombo':
      return <polygon points={ROMBO} {...comune} />;
    case 'stella':
      return <polygon points={stella()} {...comune} />;
    case 'esagono':
      return <polygon points={poligono(6, 11, 0)} {...comune} />;
    case 'croce':
      return <polygon points={CROCE} {...comune} />;
    case 'pentagono':
      return <polygon points={poligono(5, 11)} {...comune} />;
    case 'anello':
      return (
        <>
          <circle cx="12" cy="12" r="10" {...comune} />
          <circle cx="12" cy="12" r="4.2" fill="#ffffff" />
        </>
      );
  }
}

/** Il simbolo di una pedina: forma piena del suo colore, con bordo bianco per staccare dallo sfondo. */
export function Forma({ indice, size = 28, bordo = true }: { indice: number; size?: number; bordo?: boolean }) {
  const { colore, forma } = identita(indice);
  return (
    <svg className="forma" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {figuraDi(forma, colore, bordo)}
    </svg>
  );
}

/** Le tre espressioni di un personaggio. */
export type Umore = 'sereno' | 'felice' | 'triste';

/**
 * Dove sta la faccia dentro ogni forma: `dx` = distanza degli occhi dal centro, `y` = altezza degli occhi,
 * `r` = raggio dell'occhio, `bocca` = altezza della bocca, `larga` = metà della sua larghezza.
 * Misure sul quadrato 24 × 24 della forma, scelte perché la faccia resti tutta dentro il colore.
 */
const FACCIA: Record<FormaTipo, { dx: number; y: number; r: number; bocca: number; larga: number }> = {
  cerchio: { dx: 3.3, y: 10, r: 2.3, bocca: 14.7, larga: 2.8 },
  triangolo: { dx: 2.8, y: 13.3, r: 2, bocca: 17, larga: 2.3 },
  quadrato: { dx: 3.5, y: 9.8, r: 2.3, bocca: 14.9, larga: 3 },
  rombo: { dx: 2.9, y: 10.7, r: 2, bocca: 14.7, larga: 2.3 },
  stella: { dx: 2.1, y: 11.3, r: 1.6, bocca: 14.3, larga: 1.6 },
  esagono: { dx: 3.3, y: 10, r: 2.3, bocca: 14.7, larga: 2.8 },
  croce: { dx: 3.3, y: 10.7, r: 1.9, bocca: 14.1, larga: 2.3 },
  pentagono: { dx: 3, y: 10.9, r: 2.1, bocca: 15, larga: 2.5 },
  // L'anello ha il buco in mezzo: occhi sopra il buco, bocca sotto.
  anello: { dx: 4.7, y: 7.5, r: 1.7, bocca: 18.2, larga: 2.2 },
};

/** Le misure della faccia, per chi la ridisegna altrove (le pedine 3D del podio). */
export function misureFaccia(forma: FormaTipo) {
  return FACCIA[forma];
}

const INCHIOSTRO = '#1b1464';
const n = (x: number) => x.toFixed(2);

function faccia(forma: FormaTipo, umore: Umore) {
  const { dx, y, r, bocca, larga } = FACCIA[forma];
  const sx = 12 - dx;
  const destra = 12 + dx;
  const tratto = { fill: 'none', stroke: '#ffffff', strokeWidth: 1.4, strokeLinecap: 'round' as const };

  if (umore === 'felice') {
    // Occhi chiusi dal sorriso (due archi) e bocca aperta.
    const arco = (cx: number) => `M${n(cx - r)} ${n(y + r * 0.4)} q${n(r)} ${n(-r * 1.7)} ${n(2 * r)} 0`;
    const l = larga + 0.3;
    return (
      <>
        <path d={arco(sx)} {...tratto} />
        <path d={arco(destra)} {...tratto} />
        <path d={`M${n(12 - l)} ${n(bocca - 0.6)} h${n(2 * l)} a${n(l)} ${n(l)} 0 0 1 ${n(-2 * l)} 0 z`} fill="#ffffff" />
      </>
    );
  }

  const triste = umore === 'triste';
  const pupilla = r * 0.5;
  // Sereno: sguardo avanti e piccolo sorriso. Triste: sguardo in basso, sopracciglia all'insù e bocca in giù.
  const occhio = (cx: number) => (
    <>
      <circle cx={cx} cy={y} r={r} fill="#ffffff" />
      <circle cx={cx + (triste ? 0 : 0.35)} cy={y + (triste ? r * 0.4 : 0.2)} r={pupilla} fill={INCHIOSTRO} />
    </>
  );
  const sopracciglio = (cx: number, verso: 1 | -1) =>
    `M${n(cx - verso * r * 0.9)} ${n(y - r - 0.3)} L${n(cx + verso * r * 0.6)} ${n(y - r - 1.3)}`;
  return (
    <>
      {occhio(sx)}
      {occhio(destra)}
      {triste && forma !== 'anello' && (
        <>
          <path d={sopracciglio(sx, 1)} {...tratto} strokeWidth={1.2} />
          <path d={sopracciglio(destra, -1)} {...tratto} strokeWidth={1.2} />
        </>
      )}
      <path
        d={
          triste
            ? `M${n(12 - larga)} ${n(bocca + 1.2)} q${n(larga)} ${n(-larga * 0.9)} ${n(2 * larga)} 0`
            : `M${n(12 - larga)} ${n(bocca)} q${n(larga)} ${n(larga * 0.85)} ${n(2 * larga)} 0`
        }
        {...tratto}
      />
    </>
  );
}

/**
 * La pedina come personaggio: la stessa forma e lo stesso colore di `Forma`, con una faccia.
 * L'espressione è solo decorazione: quello che è successo è sempre scritto anche a parole.
 */
export function Personaggio({
  indice,
  size = 28,
  umore = 'sereno',
  bordo = true,
}: {
  indice: number;
  size?: number;
  umore?: Umore;
  bordo?: boolean;
}) {
  const { colore, forma } = identita(indice);
  return (
    <svg className={`forma personaggio personaggio-${umore}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {figuraDi(forma, colore, bordo)}
      {faccia(forma, umore)}
    </svg>
  );
}
