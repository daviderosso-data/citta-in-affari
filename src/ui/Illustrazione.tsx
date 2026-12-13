import { ILLUSTRAZIONI } from '../content/illustrazioni';

/** C'è un disegno per questo id? Serve a chi deve scegliere fra il disegno e un segno di ripiego. */
export function haIllustrazione(id: string): boolean {
  return ILLUSTRAZIONI.has(id);
}

/**
 * Il disegno di un'attività, di una casella speciale, di un evento o di un investimento. È solo un abbellimento: il nome è sempre scritto accanto, quindi per
 * chi usa un lettore di schermo non esiste (alt vuoto). Se il disegno manca non si vede niente.
 */
export function Illustrazione({ id, size, className }: { id: string; size: number; className?: string }) {
  if (!ILLUSTRAZIONI.has(id)) return null;
  return (
    <img
      className={className ? `illustrazione ${className}` : 'illustrazione'}
      src={`/illustrazioni/${id}.webp`}
      width={size}
      height={size}
      alt=""
      decoding="async"
    />
  );
}
