import { useEffect, useRef } from 'react';

/**
 * Pulsante "Continua" che avanza da solo dopo qualche secondo (la barra si svuota).
 * Con un tocco si prosegue subito. In pausa il conto si ferma e riparte da capo.
 */
export function Avanza({
  ms,
  fermo = false,
  onFine,
  etichetta = 'Continua',
}: {
  ms: number;
  fermo?: boolean;
  onFine: () => void;
  etichetta?: string;
}) {
  const fine = useRef(onFine);
  fine.current = onFine;

  useEffect(() => {
    if (fermo) return;
    const t = setTimeout(() => fine.current(), ms);
    return () => clearTimeout(t);
  }, [fermo, ms]);

  return (
    <button type="button" className="pulsante primario avanza" onClick={() => fine.current()}>
      <span>{etichetta}</span>
      {!fermo && <span className="avanza-barra" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />}
    </button>
  );
}
