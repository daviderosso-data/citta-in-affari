// Effetti animati: contanti che scorrono, coriandoli, timbro "Venduto".
// Sono solo un abbellimento: non spostano nessun tempo di gioco, durano meno di 2 secondi e
// si spengono con la "grafica semplificata" o con "riduci animazioni" del sistema.
// Gli stili stanno in src/effetti.css, in em: così vanno bene sia sulla lavagna sia sul telefono.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { TEMPI_UI } from '../content';
import { euro, euroConSegno } from '../lib/formato';
import { useEffetti } from '../lib/grafica';

/**
 * I contanti di una pedina. Quando cambiano, il numero scorre fino al nuovo valore e accanto
 * compare per un attimo la variazione ("+500 €") con una moneta.
 */
export function Contanti({ valore, className }: { valore: number; className?: string }) {
  const attivi = useEffetti();
  const [mostrato, setMostrato] = useState(valore);
  const [variazione, setVariazione] = useState<{ importo: number; chiave: number } | null>(null);
  const precedente = useRef(valore);

  useEffect(() => {
    const da = precedente.current;
    precedente.current = valore;
    if (da === valore || !attivi) {
      setMostrato(valore);
      return;
    }
    setVariazione({ importo: valore - da, chiave: performance.now() });
    const inizio = performance.now();
    let giro = 0;
    const passo = (adesso: number) => {
      const quota = Math.min(1, (adesso - inizio) / TEMPI_UI.contatore);
      // Parte veloce e rallenta arrivando.
      const morbida = 1 - (1 - quota) ** 3;
      setMostrato(Math.round(da + (valore - da) * morbida));
      if (quota < 1) giro = requestAnimationFrame(passo);
    };
    giro = requestAnimationFrame(passo);
    // Se la scheda è nascosta il browser ferma l'animazione: il numero giusto arriva comunque.
    const arrivo = window.setTimeout(() => setMostrato(valore), TEMPI_UI.contatore + 100);
    const via = window.setTimeout(() => setVariazione(null), TEMPI_UI.variazione);
    return () => {
      cancelAnimationFrame(giro);
      window.clearTimeout(arrivo);
      window.clearTimeout(via);
    };
  }, [valore, attivi]);

  const classi = className ? `contanti ${className}` : 'contanti';
  return (
    <strong className={classi} aria-label={euro(valore)}>
      <span aria-hidden="true">{euro(attivi ? mostrato : valore)}</span>
      {attivi && variazione && (
        <span
          key={variazione.chiave}
          className={variazione.importo < 0 ? 'variazione variazione-meno' : 'variazione variazione-piu'}
          style={{ '--durata': `${TEMPI_UI.variazione}ms` } as CSSProperties}
          aria-hidden="true"
        >
          <span className="moneta">€</span>
          {euroConSegno(variazione.importo)}
        </span>
      )}
    </strong>
  );
}

const COLORI = ['var(--segnale)', 'var(--ristorazione)', 'var(--benessere)', 'var(--servizi)', 'var(--imprevisto)'];
const PEZZI = 30;

/**
 * Una manciata di coriandoli che cade dall'alto del riquadro che la contiene (che deve avere
 * `position: relative`). Non si tocca e sparisce da sola.
 */
export function Coriandoli() {
  const attivi = useEffetti();
  const [finiti, setFiniti] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setFiniti(true), TEMPI_UI.coriandoli + 400);
    return () => window.clearTimeout(t);
  }, []);
  if (!attivi || finiti) return null;

  return (
    <div className="coriandoli" aria-hidden="true">
      {Array.from({ length: PEZZI }, (_, i) => {
        // Niente caso: le posizioni si ricavano dal numero del pezzo, così il disegno è sempre ordinato.
        const stile = {
          left: `${((i * 37) % 100) + 0.5}%`,
          background: COLORI[i % COLORI.length],
          '--deriva': `${((i * 53) % 9) - 4}em`,
          '--giri': `${((i * 29) % 5) - 2}turn`,
          '--ritardo': `${(i % 6) * 60}ms`,
          '--durata': `${TEMPI_UI.coriandoli - (i % 4) * 120}ms`,
        } as CSSProperties;
        return <span key={i} className={i % 3 === 0 ? 'coriandolo coriandolo-tondo' : 'coriandolo'} style={stile} />;
      })}
    </div>
  );
}

/** Il timbro che si stampa su un'attività appena comprata. Resta fermo e leggibile dopo l'ingresso. */
export function Timbro({ testo = 'Venduto' }: { testo?: string }) {
  return <span className="timbro">{testo}</span>;
}
