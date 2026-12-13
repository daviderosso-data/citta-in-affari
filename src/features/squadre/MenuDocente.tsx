// Comandi del docente durante la partita. Mentre il menu è aperto la partita è in pausa.

import { useState } from 'react';
import { euro, euroConSegno } from '../../lib/formato';
import { scegliGraficaSemplice, useGraficaSemplice } from '../../lib/grafica';
import { Personaggio } from '../../ui/identita';
import { schermoIntero } from '../../ui/Palco';
import { Passo } from '../../ui/Passo';
import type { PartitaLocale } from './usePartitaLocale';

type Vista = 'menu' | 'contanti' | 'termina' | 'abbandona';

export function MenuDocente({ partita, onChiudi }: { partita: PartitaLocale; onChiudi: () => void }) {
  const { state, dispatch } = partita;
  const [vista, setVista] = useState<Vista>('menu');
  const [squadra, setSquadra] = useState(state.seats[0].id);
  const [importo, setImporto] = useState(0);
  const semplice = useGraficaSemplice();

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

  return (
    <div className="velo">
      <div className="dialogo">
        <h2>Menu del docente</h2>
        <p className="testo-medio">La partita è in pausa: il tempo è fermo.</p>
        <div className="menu-griglia">
          <button type="button" className="pulsante primario" onClick={riprendi}>
            Riprendi la partita
          </button>
          <button type="button" className="pulsante secondario" onClick={onChiudi}>
            Resta in pausa
          </button>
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
          <button type="button" className="pulsante secondario" onClick={() => setVista('contanti')}>
            Correggi i contanti
          </button>
          <button type="button" className="pulsante secondario" onClick={schermoIntero}>
            Schermo intero
          </button>
          <button type="button" className="pulsante secondario" onClick={() => setVista('termina')}>
            Termina ora
          </button>
          <button type="button" className="pulsante secondario" onClick={() => setVista('abbandona')}>
            Abbandona la partita
          </button>
          <button
            type="button"
            className="pulsante secondario menu-largo"
            aria-pressed={semplice}
            onClick={() => scegliGraficaSemplice(!semplice)}
          >
            {semplice ? 'Grafica semplificata: sì (tocca per 3D ed effetti)' : 'Grafica semplificata: no (tocca per togliere 3D ed effetti)'}
          </button>
        </div>
      </div>
    </div>
  );
}
