import { useMemo } from 'react';
import QRCode from 'qrcode';

/**
 * Un codice QR disegnato in SVG (nitido a qualsiasi grandezza, anche proiettato).
 * Il bordo bianco intorno fa parte del codice: senza, molti telefoni non lo leggono.
 */
export function CodiceQR({ testo, lato, etichetta }: { testo: string; lato: number; etichetta: string }) {
  const { n, tracciato } = useMemo(() => {
    const { modules } = QRCode.create(testo, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++) if (modules.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { n: modules.size, tracciato: d };
  }, [testo]);
  const margine = 3;
  return (
    <svg
      className="codice-qr"
      width={lato}
      height={lato}
      viewBox={`${-margine} ${-margine} ${n + margine * 2} ${n + margine * 2}`}
      role="img"
      aria-label={etichetta}
      shapeRendering="crispEdges"
    >
      <rect x={-margine} y={-margine} width={n + margine * 2} height={n + margine * 2} fill="#ffffff" />
      <path d={tracciato} fill="#14213d" />
    </svg>
  );
}
