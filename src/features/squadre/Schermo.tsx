// Lo schermo principale della modalità Squadre (quello proiettato sulla LIM).

import { useTitolo } from '../../lib/finestre';
import { useEffect, useState } from 'react';
import { activeEvent, businessById, elapsedAt, netWorth, seatById } from '../../game';
import type { SeatId } from '../../game';
import { euro } from '../../lib/formato';
import { Contanti, useUmori } from '../../ui/Effetti';
import { EffettiLavagna } from '../../ui/EffettiPartita';
import { Personaggio } from '../../ui/identita';
import { Illustrazione } from '../../ui/Illustrazione';
import { Tabellone } from '../../ui/Tabellone';
import { Finale } from './Finale';
import { DialogoGestione } from './Gestione';
import { MenuDocente } from './MenuDocente';
import {
  DialogoBanca,
  PannelloAsta,
  PannelloDecisione,
  PannelloLancio,
  PannelloMovimento,
  PannelloRaffica,
  PannelloRiepilogo,
} from './Pannelli';
import { useAdesso, type PartitaLocale } from './usePartitaLocale';

function orologio(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function Schermo({ partita }: { partita: PartitaLocale }) {
  const { state, content, dispatch } = partita;
  useTitolo(state.phase === 'finita' ? 'Classifica finale' : 'Partita a squadre');
  const adesso = useAdesso(250);
  const [menu, setMenu] = useState(false);
  /** La squadra di cui si stanno guardando i dettagli nella colonna laterale (una alla volta). */
  const [dettaglio, setDettaglio] = useState<SeatId | null>(null);
  const [eventoAperto, setEventoAperto] = useState(false);
  // La banca si apre con il pulsante in alto; resta legata al momento in cui è stata aperta.
  const [banca, setBanca] = useState<string | null>(null);
  // La gestione (prezzi e investimenti) si apre allo stesso modo, solo prima del lancio.
  const [gestione, setGestione] = useState<string | null>(null);
  // Durante l'animazione la pedina di turno è disegnata su una casella "di passaggio".
  const [passaggio, setPassaggio] = useState<{ chiave: string; casella: number } | null>(null);

  // I personaggi sorridono quando il patrimonio sale e si rattristano quando scende.
  const umori = useUmori(Object.fromEntries(state.seats.map((s) => [s.id, netWorth(s, content)])));

  const inPausa = state.clock.paused;
  const fermo = inPausa || menu;
  const chiaveTurno = `${state.round}/${state.turnIndex}`;

  // I timer del turno: prima del lancio (allo scadere i dadi partono da soli), durante la
  // decisione (chi non ha deciso passa), all'asta (aggiudicata) e nel quiz a raffica (prezzo
  // fissato). Per il motore sono la stessa azione: TIMEOUT.
  // Con una domanda d'investimento aperta il conto alla rovescia è il suo.
  const investimento = state.phase === 'lancio' ? state.investing[state.active[0]] : undefined;
  const domandaAperta = investimento !== undefined && investimento.answer === null;
  const scadenza =
    state.phase === 'lancio'
      ? domandaAperta
        ? investimento.deadlineMs
        : state.turnDeadlineMs
      : state.phase === 'decisione'
        ? state.decisionDeadlineMs
        : (state.phase === 'asta' || state.phase === 'raffica') && state.auction
          ? state.auction.deadlineMs
          : null;
  useEffect(() => {
    if (scadenza === null || state.clock.paused) return;
    // Il motore accetta il tempo scaduto solo a scadenza passata: se il timer del browser
    // scatta un attimo prima, si riprova poco dopo.
    let t: ReturnType<typeof setTimeout>;
    const scatta = () => {
      dispatch({ type: 'TIMEOUT' });
      t = setTimeout(scatta, 300);
    };
    t = setTimeout(scatta, Math.max(0, scadenza - elapsedAt(state, Date.now())) + 30);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.clock.paused, scadenza, state.clock.lastAt, dispatch]);

  // Una domanda aperta (per esempio dopo aver ricaricato la pagina) riapre da sola la gestione.
  useEffect(() => {
    if (domandaAperta) setGestione(chiaveTurno);
  }, [domandaAperta, chiaveTurno]);

  if (state.phase === 'finita')
    return (
      <>
        <EffettiLavagna state={state} posizioni={{}} />
        <Finale partita={partita} />
      </>
    );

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
  // All'asta la prima offerta ha il tempo di una decisione; poi ogni rilancio fa ripartire il conto breve.
  const primaOfferta = state.phase === 'asta' && !state.auction?.lots[0]?.leader;
  const secondiTotali =
    state.phase === 'lancio'
      ? domandaAperta
        ? state.rules.decisionSeconds
        : state.rules.turnSeconds
      : state.phase === 'asta'
        ? primaOfferta
          ? state.rules.decisionSeconds
          : state.rules.auctionSeconds
        : state.phase === 'raffica'
          ? state.rules.rapidSeconds
          : state.rules.decisionSeconds;
  const quotaTimer = secondiRimasti === null ? 0 : secondiRimasti / secondiTotali;
  const ultimiSecondi = secondiRimasti !== null && secondiRimasti <= Math.min(10, Math.ceil(secondiTotali / 3));

  // Asta (una sola attività per turno, a Squadre) e quiz a raffica di chi l'ha vinta.
  const lotto = state.auction?.lots[0];
  const quiz = state.phase === 'raffica' && lotto?.quiz && !lotto.quiz.done ? lotto.quiz : null;
  const chiRisponde = quiz ? seatById(state, quiz.seatId) : undefined;
  const inTesta = chiRisponde ?? seat;
  const testoTimer =
    state.phase === 'lancio'
      ? 'secondi per tirare'
      : state.phase === 'asta'
        ? primaOfferta
          ? 'secondi per offrire'
          : 'poi aggiudicata'
        : 'secondi';
  // La banca è aperta solo nel proprio turno, prima del lancio e durante le decisioni.
  const bancaAperta = state.phase === 'lancio' || state.phase === 'decisione';
  const chiaveBanca = `${chiaveTurno}/${state.phase}`;
  // La gestione: prima del lancio, per chi ha almeno un'attività. Con la domanda aperta non si chiude.
  const { ownerPricing, investments } = state.rules.features;
  const gestioneAperta = state.phase === 'lancio' && (ownerPricing || investments) && seat.businesses.length > 0;
  const mostraGestione = gestioneAperta && (gestione === chiaveTurno || domandaAperta);

  let corpo;
  if (state.phase === 'lancio') {
    corpo = (
      <PannelloLancio
        state={state}
        content={content}
        seat={seat}
        gestione={gestioneAperta}
        onTira={() => dispatch({ type: 'ROLL' })}
      />
    );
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
  } else if (state.phase === 'asta' && lotto) {
    corpo = <PannelloAsta key={chiaveTurno} state={state} content={content} lot={lotto} dispatch={dispatch} />;
  } else if (quiz && lotto) {
    corpo = <PannelloRaffica state={state} content={content} lot={lotto} quiz={quiz} dispatch={dispatch} />;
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
    <>
    <EffettiLavagna state={state} posizioni={posizioni} />
    <div className="schermo">
      <Tabellone state={state} content={content} posizioni={posizioni} evidenzia={posizioni[seat.id]} umori={umori} diTurno={[seat.id]}>
        <section className="pannello" aria-live="polite">
          <header className="pannello-testa">
            {state.phase === 'asta' && lotto ? (
              // All'asta partecipano tutte le squadre: in alto non c'è "Tocca a".
              <div className="di-turno">
                <Illustrazione id="asta" size={44} />
                <div>
                  <span className="etichetta">Asta aperta</span>
                  <strong className="di-turno-nome">Tutte le squadre</strong>
                </div>
              </div>
            ) : (
              <div className="di-turno">
                <Personaggio indice={inTesta.color} size={44} umore={umori[inTesta.id]} />
                <div>
                  <span className="etichetta">{chiRisponde ? 'Quiz a raffica di' : 'Tocca a'}</span>
                  <strong className="di-turno-nome">{inTesta.name}</strong>
                </div>
              </div>
            )}
            {state.phase !== 'lancio' && state.phase !== 'movimento' && (
              <div className="pannello-luogo">
                {!(state.phase === 'asta' && lotto) && content.board[seat.position].kind !== 'attivita' && (
                  <Illustrazione id={content.board[seat.position].kind} size={48} />
                )}
                <span>
                  {state.phase === 'asta' && lotto
                    ? `All'asta: ${businessById(content, lotto.businessId).name}`
                    : content.board[seat.position].name}
                </span>
              </div>
            )}
            {bancaAperta && (
              <button type="button" className="pulsante secondario pulsante-banca" onClick={() => setBanca(chiaveBanca)}>
                <span className="pulsante-banca-glifo" aria-hidden="true">
                  €
                </span>
                Banca
              </button>
            )}
            {gestioneAperta && (
              <button type="button" className="pulsante secondario pulsante-banca" onClick={() => setGestione(chiaveTurno)}>
                <span className="pulsante-banca-glifo" aria-hidden="true">
                  %
                </span>
                Gestione
              </button>
            )}
            {secondiRimasti !== null && (
              <div
                className={ultimiSecondi ? 'timer timer-urgente' : 'timer'}
                role="timer"
                aria-label={
                  state.phase === 'lancio'
                    ? 'Tempo per tirare i dadi'
                    : state.phase === 'asta'
                      ? 'Tempo per rilanciare'
                      : state.phase === 'raffica'
                        ? 'Tempo del quiz a raffica'
                        : 'Tempo per decidere'
                }
              >
                <div className="timer-numero">{secondiRimasti}</div>
                <div className="timer-testo">
                  {ultimiSecondi ? 'Ultimi secondi' : testoTimer}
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
            Giro {giroInCorso} di {state.rules.maxLaps}
          </div>
        </div>

        {/* Di ogni squadra si vedono solo i contanti: il resto compare toccando la riga. */}
        <ul className="squadre">
          {state.seats.map((s) => {
            const aperta = dettaglio === s.id;
            const classi = ['squadra'];
            if (s.id === seat.id) classi.push('squadra-attiva');
            if (aperta) classi.push('squadra-aperta');
            return (
              <li key={s.id} className={classi.join(' ')}>
                <button
                  type="button"
                  className="squadra-riga"
                  aria-expanded={aperta}
                  onClick={() => setDettaglio(aperta ? null : s.id)}
                >
                  <Personaggio indice={s.color} size={46} umore={umori[s.id]} />
                  <span className="squadra-dati">
                    <span className="squadra-nome">
                      <span>{s.name}</span>
                      {s.id === seat.id && <span className="squadra-turno">di turno</span>}
                    </span>
                    <Contanti valore={s.cash} className="squadra-contanti" />
                  </span>
                </button>
                {aperta && (
                  <dl className="squadra-dettaglio">
                    <div>
                      <dt>Patrimonio</dt>
                      <dd>{euro(netWorth(s, content))}</dd>
                    </div>
                    <div>
                      <dt>Prestiti</dt>
                      <dd>{euro(s.debt)}</dd>
                    </div>
                    <div>
                      <dt>Attività</dt>
                      <dd>{s.businesses.length}</dd>
                    </div>
                    <div>
                      <dt>Giri</dt>
                      <dd>{s.laps}</dd>
                    </div>
                    {s.supplierDiscountPct > 0 && (
                      <div className="squadra-fornitore">
                        <dt>Forniture</dt>
                        <dd>-{s.supplierDiscountPct}%</dd>
                      </div>
                    )}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>

        <div className="laterale-fondo">
          {evento && (
            <button
              type="button"
              className={eventoAperto ? 'evento evento-aperto' : 'evento'}
              aria-expanded={eventoAperto}
              onClick={() => setEventoAperto(!eventoAperto)}
            >
              <Illustrazione id={evento.id} size={56} />
              <span className="evento-corpo">
                <span className="etichetta">Evento di mercato</span>
                <strong>{evento.title}</strong>
                {eventoAperto && <span className="evento-testo">{evento.text}</span>}
              </span>
            </button>
          )}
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
        </div>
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

      {mostraGestione && !inPausa && !menu && (
        <DialogoGestione
          key={chiaveTurno}
          state={state}
          content={content}
          seat={seat}
          secondi={secondiRimasti}
          dispatch={dispatch}
          onChiudi={() => setGestione(null)}
        />
      )}

      {menu && <MenuDocente partita={partita} onChiudi={() => setMenu(false)} />}
    </div>
    </>
  );
}
