// Comandi del docente durante la partita. Mentre il menu è aperto la partita è in pausa.

import { useState } from 'react';
import { euro, euroConSegno } from '../../lib/formato';
import { scegliGraficaSemplice, useGraficaSemplice } from '../../lib/grafica';
import { scegliSuoni, useSuoniAccesi } from '../../lib/suoni';
import { Personaggio } from '../../ui/identita';
import { schermoIntero } from '../../ui/Palco';
import { Passo } from '../../ui/Passo';
import type { SeatId } from '../../game';
import type { PartitaLocale } from './usePartitaLocale';

type Vista = 'menu' | 'contanti' | 'termina' | 'abbandona' | 'togli';

/** Solo in Individuale: togliere un giocatore che esce dalla partita. */
export interface TogliGiocatore {
  inUscita: SeatId[];
  onTogli: (seatId: SeatId) => void;
}

export function MenuDocente({ partita, onChiudi, togli }: { partita: PartitaLocale; onChiudi: () => void; togli?: TogliGiocatore }) {
  const { state, dispatch } = partita;
  const [vista, setVista] = useState<Vista>('menu');
  const [squadra, setSquadra] = useState(state.seats[0].id);
  const [importo, setImporto] = useState(0);
  const [daTogliere, setDaTogliere] = useState<SeatId | null>(null);
  const semplice = useGraficaSemplice();
  const suoni = useSuoniAccesi();

  const riprendi = () => {
    dispatch({ type: 'RESUME' });
    onChiudi();
  };

  if (vista === 'contanti') {
    const scelta = state.seats.find((s) => s.id === squadra) ?? state.seats[0];
    return (
      <div className="velo">
        <div className="dialogo">
          <h2>Correggi i contanti</h2>
          <div className="scelta-squadra">
            {state.seats.map((s) => (
              <button
                key={s.id}
                type="button"
                className={s.id === scelta.id ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                aria-pressed={s.id === scelta.id}
                onClick={() => setSquadra(s.id)}
              >
                <Personaggio indice={s.color} size={30} />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          <p className="testo-medio">
            Contanti attuali di {scelta.name}: <strong>{euro(scelta.cash)}</strong>
          </p>
          <Passo
            valore={importo}
            min={-5000}
            max={5000}
            passo={100}
            onCambia={setImporto}
            etichetta="Correzione dei contanti"
            mostra={(n) => (n === 0 ? 'Nessuna correzione' : euroConSegno(n))}
          />
          <div className="dialogo-azioni">
            <button type="button" className="pulsante secondario" onClick={() => setVista('menu')}>
              Indietro
            </button>
            <button
              type="button"
              className="pulsante primario"
              disabled={importo === 0}
              onClick={() => {
                dispatch({ type: 'ADJUST_CASH', seatId: scelta.id, delta: importo });
                setImporto(0);
                setVista('menu');
              }}
            >
              Applica la correzione
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (vista === 'togli' && togli) {
    const restano = state.seats.filter((s) => !togli.inUscita.includes(s.id));
    const scelto = restano.find((s) => s.id === daTogliere) ?? null;
    return (
      <div className="velo">
        <div className="dialogo">
          <h2>Togli un giocatore</h2>
          <p className="testo-medio">Chi esce dalla partita?</p>
          <div className="scelta-squadra">
            {restano.map((s) => (
              <button
                key={s.id}
                type="button"
                className={s.id === scelto?.id ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                aria-pressed={s.id === scelto?.id}
                onClick={() => setDaTogliere(s.id)}
              >
                <Personaggio indice={s.color} size={30} />
                <span>{s.name}</span>
              </button>
            ))}
          </div>
          {scelto && (
            <p className="testo-medio">
              <strong>{scelto.name}</strong> esce dalla partita: le sue attività tornano libere e non sarà in classifica. Non si può
              annullare.
            </p>
          )}
          <div className="dialogo-azioni">
            <button
              type="button"
              className="pulsante secondario"
              onClick={() => {
                setDaTogliere(null);
                setVista('menu');
              }}
            >
              Indietro
            </button>
            <button
              type="button"
              className="pulsante pericolo"
              disabled={!scelto}
              onClick={() => {
                if (scelto) togli.onTogli(scelto.id);
                setDaTogliere(null);
                setVista('menu');
              }}
            >
              {scelto ? `Togli ${scelto.name}` : 'Togli il giocatore'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (vista === 'termina' || vista === 'abbandona') {
    const termina = vista === 'termina';
    return (
      <div className="velo">
        <div className="dialogo">
          <h2>{termina ? 'Terminare la partita adesso?' : 'Abbandonare la partita?'}</h2>
          <p className="testo-medio">
            {termina
              ? 'La partita finisce subito e si passa alla classifica finale, con i punteggi di questo momento.'
              : 'La partita viene cancellata senza classifica e si torna alla schermata iniziale.'}
          </p>
          <div className="dialogo-azioni">
            <button type="button" className="pulsante secondario" onClick={() => setVista('menu')}>
              Indietro
            </button>
            <button
              type="button"
              className="pulsante pericolo"
              onClick={() => {
                if (termina) dispatch({ type: 'END_NOW' });
                else partita.abbandona();
                onChiudi();
              }}
            >
              {termina ? 'Termina la partita' : 'Abbandona la partita'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // In Individuale il motore non ha turni da saltare né mosse da annullare: quelle voci non si mostrano.
  const squadre = state.rules.mode === 'squadre';
  return (
    <div className="velo">
      <div className="dialogo menu-docente">
        <h2>Menu del docente</h2>
        <p className="testo-medio">La partita è in pausa: il tempo è fermo.</p>
        <div className="menu-griglia">
          <button type="button" className="pulsante primario" onClick={riprendi}>
            Riprendi la partita
          </button>
          <button type="button" className="pulsante secondario" onClick={onChiudi}>
            Chiudi, resta in pausa
          </button>
        </div>

        <section className="menu-gruppo" aria-label="Correzioni">
          <h3>Correzioni</h3>
          <div className="menu-griglia">
            {squadre && (
              <button
                type="button"
                className="pulsante secondario"
                onClick={() => {
                  dispatch({ type: 'RESUME' });
                  dispatch({ type: 'SKIP_TURN' });
                  onChiudi();
                }}
              >
                Salta il turno
              </button>
            )}
            {squadre && (
              <button
                type="button"
                className="pulsante secondario"
                disabled={!partita.puoAnnullare}
                onClick={() => {
                  partita.annulla();
                  onChiudi();
                }}
              >
                Annulla l'ultima mossa
              </button>
            )}
            <button type="button" className="pulsante secondario" onClick={() => setVista('contanti')}>
              Correggi i contanti
            </button>
            {togli && (
              <button
                type="button"
                className="pulsante secondario"
                disabled={state.seats.length - togli.inUscita.length <= 1}
                onClick={() => setVista('togli')}
              >
                Togli un giocatore
              </button>
            )}
          </div>
          {togli && togli.inUscita.length > 0 && (
            <p className="testo-medio">
              Esce all'inizio del prossimo round:{' '}
              {state.seats
                .filter((s) => togli.inUscita.includes(s.id))
                .map((s) => s.name)
                .join(', ')}
              . La partita non lo aspetta più.
            </p>
          )}
        </section>

        <section className="menu-gruppo" aria-label="Schermo">
          <h3>Schermo</h3>
          <div className="menu-griglia">
            <button type="button" className="pulsante secondario" onClick={schermoIntero}>
              Schermo intero
            </button>
            <button
              type="button"
              className="pulsante secondario"
              aria-pressed={semplice}
              onClick={() => scegliGraficaSemplice(!semplice)}
            >
              {semplice ? 'Grafica semplificata: sì' : 'Grafica semplificata: no'}
            </button>
            <button type="button" className="pulsante secondario" aria-pressed={suoni} onClick={() => scegliSuoni(!suoni)}>
              {suoni ? 'Suoni: sì' : 'Suoni: no'}
            </button>
          </div>
        </section>

        <section className="menu-gruppo menu-fine" aria-label="Chiudere la partita">
          <h3>Chiudere la partita</h3>
          <div className="menu-griglia">
            <button type="button" className="pulsante pericolo-tenue" onClick={() => setVista('termina')}>
              Termina ora, con classifica
            </button>
            <button type="button" className="pulsante pericolo-tenue" onClick={() => setVista('abbandona')}>
              Abbandona, senza classifica
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
