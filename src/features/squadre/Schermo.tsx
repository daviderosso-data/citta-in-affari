// Lo schermo principale della modalità Squadre (quello proiettato sulla LIM).

import { useEffect, useState } from 'react';
import { activeEvent, elapsedAt, netWorth, seatById } from '../../game';
import type { SeatId } from '../../game';
import { euro } from '../../lib/formato';
import { Forma } from '../../ui/identita';
import { Tabellone } from '../../ui/Tabellone';
import { Finale } from './Finale';
import { MenuDocente } from './MenuDocente';
import { DialogoBanca, PannelloDecisione, PannelloLancio, PannelloMovimento, PannelloRiepilogo } from './Pannelli';
import { useAdesso, type PartitaLocale } from './usePartitaLocale';

function orologio(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function Schermo({ partita }: { partita: PartitaLocale }) {
  const { state, content, dispatch } = partita;
  const adesso = useAdesso(250);
  const [menu, setMenu] = useState(false);
  // La banca si apre con il pulsante in alto; resta legata al momento in cui è stata aperta.
  const [banca, setBanca] = useState<string | null>(null);
  // Durante l'animazione la pedina di turno è disegnata su una casella "di passaggio".
  const [passaggio, setPassaggio] = useState<{ chiave: string; casella: number } | null>(null);

  const inPausa = state.clock.paused;
  const fermo = inPausa || menu;
  const chiaveTurno = `${state.round}/${state.turnIndex}`;

  // Due timer: prima del lancio (allo scadere i dadi partono da soli) e durante la decisione
  // (allo scadere chi non ha deciso passa). Per il motore sono la stessa azione: TIMEOUT.
  const scadenza =
    state.phase === 'lancio' ? state.turnDeadlineMs : state.phase === 'decisione' ? state.decisionDeadlineMs : null;
  useEffect(() => {
    if (scadenza === null || state.clock.paused) return;
    const mancano = scadenza - elapsedAt(state, Date.now());
    const t = setTimeout(() => dispatch({ type: 'TIMEOUT' }), Math.max(0, mancano));
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.clock.paused, scadenza, state.clock.lastAt, dispatch]);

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

  const secondiRimasti = scadenza === null ? null : Math.max(0, Math.ceil((scadenza - trascorso) / 1000));
  const secondiTotali = state.phase === 'lancio' ? state.rules.turnSeconds : state.rules.decisionSeconds;
  const quotaTimer = secondiRimasti === null ? 0 : secondiRimasti / secondiTotali;
  const ultimiSecondi = secondiRimasti !== null && secondiRimasti <= 10;
  // La banca è aperta solo nel proprio turno, prima del lancio e durante le decisioni.
  const bancaAperta = state.phase === 'lancio' || state.phase === 'decisione';
  const chiaveBanca = `${chiaveTurno}/${state.phase}`;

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
            {bancaAperta && (
              <button type="button" className="pulsante secondario pulsante-banca" onClick={() => setBanca(chiaveBanca)}>
                <span className="pulsante-banca-glifo" aria-hidden="true">
                  €
                </span>
                Banca
              </button>
            )}
            {secondiRimasti !== null && (
              <div
                className={ultimiSecondi ? 'timer timer-urgente' : 'timer'}
                role="timer"
                aria-label={state.phase === 'lancio' ? 'Tempo per tirare i dadi' : 'Tempo per decidere'}
              >
                <div className="timer-numero">{secondiRimasti}</div>
                <div className="timer-testo">
                  {ultimiSecondi ? 'Ultimi secondi' : state.phase === 'lancio' ? 'secondi per tirare' : 'secondi'}
                </div>
                <div className="timer-barra">
                  <div style={{ width: `${Math.min(100, quotaTimer * 100)}%` }} />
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
                  {s.supplierDiscountPct > 0 ? (
                    <span className="squadra-fornitore">Forniture -{s.supplierDiscountPct}%</span>
                  ) : (
                    <span>Giri: {s.laps}</span>
                  )}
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

      {bancaAperta && banca === chiaveBanca && !inPausa && !menu && (
        <DialogoBanca state={state} content={content} seat={seat} dispatch={dispatch} onChiudi={() => setBanca(null)} />
      )}

      {menu && <MenuDocente partita={partita} onChiudi={() => setMenu(false)} />}
    </div>
  );
}
