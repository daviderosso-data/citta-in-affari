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

export function identita(indice: number): Identita {
  return IDENTITA[indice % IDENTITA.length];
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

/** Il simbolo di una pedina: forma piena del suo colore, con bordo bianco per staccare dallo sfondo. */
export function Forma({ indice, size = 28, bordo = true }: { indice: number; size?: number; bordo?: boolean }) {
  const { colore, forma } = identita(indice);
  const comune = {
    fill: colore,
    stroke: bordo ? '#ffffff' : 'none',
    strokeWidth: bordo ? 1.6 : 0,
    strokeLinejoin: 'round' as const,
  };
  let figura;
  switch (forma) {
    case 'cerchio':
      figura = <circle cx="12" cy="12" r="10" {...comune} />;
      break;
    case 'triangolo':
      figura = <polygon points={TRIANGOLO} {...comune} />;
      break;
    case 'quadrato':
      figura = <rect x="2.5" y="2.5" width="19" height="19" rx="2" {...comune} />;
      break;
    case 'rombo':
      figura = <polygon points={ROMBO} {...comune} />;
      break;
    case 'stella':
      figura = <polygon points={stella()} {...comune} />;
      break;
    case 'esagono':
      figura = <polygon points={poligono(6, 11, 0)} {...comune} />;
      break;
    case 'croce':
      figura = <polygon points={CROCE} {...comune} />;
      break;
    case 'pentagono':
      figura = <polygon points={poligono(5, 11)} {...comune} />;
      break;
    case 'anello':
      figura = (
        <>
          <circle cx="12" cy="12" r="10" {...comune} />
          <circle cx="12" cy="12" r="4.2" fill="#ffffff" />
        </>
      );
      break;
  }
  return (
    <svg className="forma" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {figura}
    </svg>
  );
}
