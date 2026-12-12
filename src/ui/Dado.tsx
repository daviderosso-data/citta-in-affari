import { useEffect, useState } from 'react';

/** Posizione dei punti di ogni faccia, su un quadrato 100 × 100 (li usa anche il dado 3D). */
export const PUNTI: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 26],
    [72, 26],
    [28, 50],
    [72, 50],
    [28, 74],
    [72, 74],
  ],
};

/** Dado 2D. Mentre "rotola" mostra facce a caso, poi si ferma sul valore vero. */
export function Dado({ valore, rotola = false, size = 120 }: { valore: number; rotola?: boolean; size?: number }) {
  const [faccia, setFaccia] = useState(valore);

  useEffect(() => {
    if (!rotola) {
      setFaccia(valore);
      return;
    }
    const id = setInterval(() => setFaccia(1 + Math.floor(Math.random() * 6)), 90);
    return () => clearInterval(id);
  }, [rotola, valore]);

  const mostrata = rotola ? faccia : valore;
  return (
    <svg
      className={rotola ? 'dado dado-rotola' : 'dado'}
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={rotola ? 'Dado che rotola' : `Dado: ${valore}`}
    >
      <rect x="4" y="4" width="92" height="92" rx="18" fill="#ffffff" stroke="#14213d" strokeWidth="5" />
      {PUNTI[mostrata].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="9" fill="#14213d" />
      ))}
    </svg>
  );
}
