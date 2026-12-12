import { ILLUSTRAZIONI } from '../content/illustrazioni';

/**
 * Il disegno di un'attività. È solo un abbellimento: il nome è sempre scritto accanto, quindi per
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
