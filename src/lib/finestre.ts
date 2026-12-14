// Le finestre (i dialoghi sopra il "velo") e i titoli delle schede del browser.
//
// Finestre: quando se ne apre una, tutto quello che sta dietro diventa "inert": con la tastiera o con
// un lettore di schermo non si finisce più su un pulsante coperto. Il primo pulsante della finestra
// prende il fuoco. Funziona da solo su ogni elemento con la classe "velo", senza toccare i componenti.

import { useEffect } from 'react';

const resi = new Set<Element>();

function aggiorna(): void {
  const veli = document.querySelectorAll('.velo');
  const velo = veli[veli.length - 1];
  // Prima si libera tutto, poi si blocca di nuovo intorno alla finestra più in alto (se c'è).
  for (const el of resi) el.removeAttribute('inert');
  resi.clear();
  if (!velo) return;

  const dialogo = velo.firstElementChild;
  if (dialogo && !dialogo.hasAttribute('role')) {
    dialogo.setAttribute('role', 'dialog');
    dialogo.setAttribute('aria-modal', 'true');
    const titolo = dialogo.querySelector('h2');
    if (titolo) {
      titolo.id ||= `finestra-${Math.random().toString(36).slice(2, 8)}`;
      dialogo.setAttribute('aria-labelledby', titolo.id);
    }
    const primo = dialogo.querySelector<HTMLElement>('button:not([disabled]), input, select, textarea');
    primo?.focus({ preventScroll: true });
  }

  let nodo: Element | null = velo;
  while (nodo && nodo !== document.body) {
    const padre: Element | null = nodo.parentElement;
    if (!padre) break;
    for (const fratello of Array.from(padre.children)) {
      if (fratello !== nodo && !fratello.hasAttribute('inert') && fratello.tagName !== 'SCRIPT') {
        fratello.setAttribute('inert', '');
        resi.add(fratello);
      }
    }
    nodo = padre;
  }
}

/** Da chiamare una volta all'avvio dell'app. */
export function sorvegliaFinestre(): void {
  let inAttesa = false;
  new MutationObserver(() => {
    // Più cambiamenti nello stesso momento: si ricalcola una volta sola.
    if (inAttesa) return;
    inAttesa = true;
    queueMicrotask(() => {
      inAttesa = false;
      aggiorna();
    });
  }).observe(document.body, { childList: true, subtree: true });
}

const NOME = 'Città in Affari';

/** Il titolo della scheda del browser: "Area docente – Città in Affari". */
export function useTitolo(titolo: string | null | undefined): void {
  useEffect(() => {
    document.title = titolo ? `${titolo} – ${NOME}` : NOME;
  }, [titolo]);
}
