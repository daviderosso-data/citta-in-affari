// Il tabellone sul PC o sul telefono dell'alunno (partita individuale): lo stesso tabellone 2D
// della lavagna, rimpicciolito per stare nella colonna. Si apre dal pulsante "Tabellone" e serve
// solo a guardare: dove sono le pedine e di chi sono le attività (bordo del colore del proprietario
// e la sua forma nell'angolo). Niente 3D e niente caselle animate: quelli restano sulla lavagna.

import { useLayoutEffect, useRef, useState } from 'react';
import { Tabellone } from '../../ui/Tabellone';
import { Personaggio } from '../../ui/identita';
import { nomeCasella, type Tavolo } from './Gioco';

/** Misure del tabellone in px "da lavagna": poi si scala alla larghezza che c'è. */
const LARGO = 1180;
const ALTO = 860;

export function TabelloneGiocatore({ tavolo, onChiudi }: { tavolo: Tavolo; onChiudi: () => void }) {
  const { stato, content, seat } = tavolo;
  const cornice = useRef<HTMLDivElement>(null);
  const [scala, setScala] = useState(0.3);

  useLayoutEffect(() => {
    const el = cornice.current;
    if (!el) return;
    const misura = () => setScala(el.clientWidth / LARGO);
    misura();
    const osserva = new ResizeObserver(misura);
    osserva.observe(el);
    return () => osserva.disconnect();
  }, []);

  const posizioni = Object.fromEntries(stato.seats.map((s) => [s.id, s.position]));

  return (
    <section className="foglio tabellone-giocatore">
      <h2>Tabellone</h2>
      <div ref={cornice} className="tabellone-cornice" style={{ height: ALTO * scala }}>
        <div className="tabellone-scalato" style={{ width: LARGO, height: ALTO, transform: `scale(${scala})` }}>
          <Tabellone state={stato} content={content} posizioni={posizioni} evidenzia={seat.position} semplice>
            <div className="tabellone-giocatore-centro">
              <strong>Round {stato.round}</strong>
              <span>Le attività comprate hanno il bordo del colore del proprietario e la sua forma nell'angolo.</span>
            </div>
          </Tabellone>
        </div>
      </div>
      {/* Fuori dal tabellone, a grandezza normale: si legge anche sul telefono. */}
      <ul className="tabellone-giocatore-elenco" aria-label="Dove sono i giocatori">
        {stato.seats.map((s) => (
          <li key={s.id} className={s.id === seat.id ? 'io' : undefined}>
            <Personaggio indice={s.color} size={36} />
            <span>
              <span className="elenco-nome">{s.name}</span>
              {s.id === seat.id && <span className="etichetta"> (tu)</span>}
            </span>
            <span className="elenco-dove">
              {nomeCasella(content, s.position)}
              <span className="etichetta">
                {s.businesses.length === 1 ? '1 attività' : `${s.businesses.length} attività`}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <button type="button" className="pulsante largo" onClick={onChiudi}>
        Torna al gioco
      </button>
    </section>
  );
}
