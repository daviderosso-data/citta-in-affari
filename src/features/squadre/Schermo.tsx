// Lo schermo principale della modalità Squadre (quello proiettato sulla LIM).

import { useEffect, useState } from 'react';
import { activeEvent, elapsedAt, netWorth, seatById } from '../../game';
import type { SeatId } from '../../game';
import { euro } from '../../lib/formato';
import { Forma } from '../../ui/identita';
import { Tabellone } from '../../ui/Tabellone';
import { Finale } from './Finale';
import { MenuDocente } from './MenuDocente';
import { PannelloDecisione, PannelloLancio, PannelloMovimento, PannelloRiepilogo } from './Pannelli';
import { useAdesso, type PartitaLocale } from './usePartitaLocale';

function orologio(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function Schermo({ partita }: { partita: PartitaLocale }) {
  const { state, content, dispatch } = partita;
  const adesso = useAdesso(250);
  const [menu, setMenu] = useState(false);
  // Durante l'animazione la pedina di turno è disegnata su una casella "di passaggio".
  const [passaggio, setPassaggio] = useState<{ chiave: string; casella: number } | null>(null);

  const inPausa = state.clock.paused;
  const fermo = inPausa || menu;
  const chiaveTurno = `${state.round}/${state.turnIndex}`;

  // Timer della decisione: allo scadere, chi non ha deciso passa.
  useEffect(() => {
    if (state.phase !== 'decisione' || state.clock.paused || state.decisionDeadlineMs === null) return;
    const mancano = state.decisionDeadlineMs - elapsedAt(state, Date.now());
    const t = setTimeout(() => dispatch({ type: 'TIMEOUT' }), Math.max(0, mancano));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.clock.paused, state.decisionDeadlineMs, state.clock.lastAt, dispatch]);

  if (state.phase === 'finita') return <Finale partita={partita} />;

  const seat = seatById(state, state.active[0]);
  if (!seat) return null;
  const turn = state.turns[seat.id];

  const trascorso = elapsedAt(state, adesso);
  const tempoTotale = state.rules.maxMinutes * 60_000;
  const tempoRimasto = tempoTotale - trascorso;
  const tempoScaduto = tempoRimasto <= 0;
  const evento = activeEvent(state, content);
  const giroInCorso = Math.min(state.marketLap, state.rules.maxLaps);

  const posizioni: Record<SeatId, number> = {};
  for (const s of state.seats) posizioni[s.id] = s.position;
  if (state.phase === 'movimento' && turn) {
    posizioni[seat.id] = passaggio && passaggio.chiave === chiaveTurno ? passaggio.casella : turn.from;
  }

  const secondiDecisione =
    state.phase === 'decisione' && state.decisionDeadlineMs !== null
      ? Math.max(0, Math.ceil((state.decisionDeadlineMs - trascorso) / 1000))
      : null;
  const quotaDecisione = secondiDecisione === null ? 0 : secondiDecisione / state.rules.decisionSeconds;
  const ultimiSecondi = secondiDecisione !== null && secondiDecisione <= 10;

  let corpo;
  if (state.phase === 'lancio') {
    corpo = <PannelloLancio state={state} content={content} seat={seat} onTira={() => dispatch({ type: 'ROLL' })} />;
  } else if (state.phase === 'movimento' && turn) {
    corpo = (
      <PannelloMovimento
        key={chiaveTurno}
        content={content}
        seat={seat}
        turn={turn}
        fermo={fermo}
        onPosizione={(casella) => setPassaggio({ chiave: chiaveTurno, casella })}
        onFine={() => dispatch({ type: 'ARRIVE' })}
      />
    );
  } else if (state.phase === 'decisione' && turn?.pending) {
    corpo = (
      <PannelloDecisione
        key={`${chiaveTurno}/${turn.pending.stage}`}
        state={state}
        content={content}
        seat={seat}
        pending={turn.pending}
        dispatch={dispatch}
      />
    );
  } else if (turn) {
    corpo = (
      <PannelloRiepilogo
        key={chiaveTurno}
        state={state}
        content={content}
        turn={turn}
        fermo={fermo}
        onFine={() => dispatch({ type: 'NEXT' })}
      />
    );
  }

  return (
    <div className="schermo">
      <Tabellone state={state} content={content} posizioni={posizioni} evidenzia={posizioni[seat.id]}>
        <section className="pannello" aria-live="polite">
          <header className="pannello-testa">
            <div className="di-turno">
              <Forma indice={seat.color} size={44} />
              <div>
                <span className="etichetta">Tocca a</span>
                <strong className="di-turno-nome">{seat.name}</strong>
              </div>
            </div>
            {state.phase !== 'lancio' && state.phase !== 'movimento' && (
              <div className="pannello-luogo">{content.board[seat.position].name}</div>
            )}
            {secondiDecisione !== null && (
              <div className={ultimiSecondi ? 'timer timer-urgente' : 'timer'} role="timer" aria-label="Tempo per decidere">
                <div className="timer-numero">{secondiDecisione}</div>
                <div className="timer-testo">{ultimiSecondi ? 'Ultimi secondi' : 'secondi'}</div>
                <div className="timer-barra">
                  <div style={{ width: `${Math.min(100, quotaDecisione * 100)}%` }} />
                </div>
              </div>
            )}
          </header>
          {corpo}
        </section>
      </Tabellone>

      <aside className="laterale">
        <div className={tempoScaduto ? 'tempo tempo-scaduto' : 'tempo'}>
          <span className="etichetta">{tempoScaduto ? 'Tempo scaduto' : 'Tempo rimasto'}</span>
          <strong className="tempo-numero">{tempoScaduto ? 'Ultimo round' : orologio(tempoRimasto)}</strong>
          <div className="tempo-barra">
            <div style={{ width: `${Math.max(0, Math.min(100, (tempoRimasto / tempoTotale) * 100))}%` }} />
          </div>
          <div className="tempo-giri">
            <span>Round {state.round}</span>
            <span>
              Giro {giroInCorso} di {state.rules.maxLaps}
            </span>
          </div>
        </div>

        <div className="evento">
          <span className="etichetta">Evento di mercato</span>
          {evento ? (
            <>
              <strong>{evento.title}</strong>
              <p>{evento.text}</p>
            </>
          ) : (
            <p>Nessun evento nel primo giro.</p>
          )}
        </div>

        <ul className="squadre">
          {state.seats.map((s) => (
            <li key={s.id} className={s.id === seat.id ? 'squadra squadra-attiva' : 'squadra'}>
              <Forma indice={s.color} size={36} />
              <div className="squadra-dati">
                <div className="squadra-nome">
                  {s.name}
                  {s.id === seat.id && <span className="squadra-turno">di turno</span>}
                </div>
                <div className="squadra-cifre">
                  <span>
                    <span className="etichetta">Contanti</span>
                    <strong>{euro(s.cash)}</strong>
                  </span>
                  <span>
                    <span className="etichetta">Patrimonio</span>
                    <strong>{euro(netWorth(s, content))}</strong>
                  </span>
                </div>
                <div className="squadra-extra">
                  <span>Attività: {s.businesses.length}</span>
                  <span>Prestiti: {euro(s.debt)}</span>
                  <span>Giri: {s.laps}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="pulsante secondario"
          onClick={() => {
            // Aprire il menu mette in pausa: il tempo non scorre mentre il docente interviene.
            dispatch({ type: 'PAUSE' });
            setMenu(true);
          }}
        >
          Menu del docente
        </button>
      </aside>

      {inPausa && !menu && (
        <div className="velo">
          <div className="dialogo centrato">
            <h2>Partita in pausa</h2>
            <p className="testo-medio">Il tempo è fermo.</p>
            <button type="button" className="pulsante primario grande" onClick={() => dispatch({ type: 'RESUME' })}>
              Riprendi
            </button>
          </div>
        </div>
      )}

      {menu && <MenuDocente partita={partita} onChiudi={() => setMenu(false)} />}
    </div>
  );
}
