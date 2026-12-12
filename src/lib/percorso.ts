// Navigazione fra le pagine senza librerie: l'indirizzo del browser decide la schermata.
//   /                  pagina iniziale
//   /squadre           partita a squadre su un solo schermo
//   /g/CODICE          ingresso dei giocatori e sala d'attesa (telefono)
//   /docente/...       area del docente

import { useSyncExternalStore } from 'react';

const ascoltatori = new Set<() => void>();
const avvisa = () => ascoltatori.forEach((f) => f());

function ascolta(f: () => void): () => void {
  if (ascoltatori.size === 0) window.addEventListener('popstate', avvisa);
  ascoltatori.add(f);
  return () => {
    ascoltatori.delete(f);
    if (ascoltatori.size === 0) window.removeEventListener('popstate', avvisa);
  };
}

/** Cambia pagina. Con "sostituisci" il tasto Indietro non torna alla pagina di prima. */
export function vai(percorso: string, sostituisci = false): void {
  if (percorso === window.location.pathname) return;
  if (sostituisci) window.history.replaceState(null, '', percorso);
  else window.history.pushState(null, '', percorso);
  avvisa();
}

/** I pezzi dell'indirizzo: "/docente/classe/12" diventa ["docente", "classe", "12"]. */
export function usePercorso(): string[] {
  const percorso = useSyncExternalStore(ascolta, () => window.location.pathname);
  return percorso.split('/').filter(Boolean).map(decodeURIComponent);
}
