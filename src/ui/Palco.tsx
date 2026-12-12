import { useLayoutEffect, useState, type ReactNode } from 'react';

export const PALCO_L = 1600;
export const PALCO_A = 900;

/**
 * Il "palco" dello schermo principale: una superficie 16:9 di 1600 × 900 che viene
 * ingrandita o rimpicciolita per riempire lo schermo. Così l'impaginazione è identica
 * su qualunque LIM, senza scroll.
 */
export function Palco({ children }: { children: ReactNode }) {
  const [scala, setScala] = useState(1);

  useLayoutEffect(() => {
    const calcola = () => setScala(Math.min(window.innerWidth / PALCO_L, window.innerHeight / PALCO_A));
    calcola();
    window.addEventListener('resize', calcola);
    return () => window.removeEventListener('resize', calcola);
  }, []);

  return (
    <div className="palco-esterno">
      <div className="palco" style={{ transform: `translate(-50%, -50%) scale(${scala})` }}>
        {children}
      </div>
    </div>
  );
}

/** Attiva o disattiva lo schermo intero (se il browser lo permette). */
export function schermoIntero(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}
