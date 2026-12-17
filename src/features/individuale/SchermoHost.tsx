// Lo schermo della LIM durante una partita individuale: il tabellone con tutte le pedine,
// che cosa sta facendo ognuno (senza mai mostrare le risposte) e la classifica in diretta.
// Le decisioni si prendono sui telefoni: qui il docente ha solo il suo menu.

import { useTitolo } from '../../lib/finestre';
import { useState } from 'react';
import { TEMPI_REGIA } from '../../content';
import { activeEvent, attesi, businessById, elapsedAt, netWorth, ranking } from '../../game';
import type { Content, GameState, Regia, SeatId, SeatState } from '../../game';
import { cancellaPartita } from '../../net/docente';
import type { PartitaDb } from '../../net/tipi';
import { euro, euroConSegno, numero } from '../../lib/formato';
import { vai } from '../../lib/percorso';
import { Dado } from '../../ui/Dado';
import { Personaggio } from '../../ui/identita';
import { Palco } from '../../ui/Palco';
import { Tabellone } from '../../ui/Tabellone';
import { Finale } from '../squadre/Finale';
import { MenuDocente } from '../squadre/MenuDocente';
import { rigaEsito } from '../squadre/testi';
import { useAdesso, type PartitaLocale } from '../squadre/usePartitaLocale';
import { useHost } from './useHost';
import { useUmori } from '../../ui/Effetti';
import { EffettiLavagna } from '../../ui/EffettiPartita';
import { Illustrazione } from '../../ui/Illustrazione';

function orologio(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

const NOME_CASELLA = { via: 'Via', imprevisto: 'Imprevisto', fornitore: 'Fornitore', sosta: 'Sosta libera' } as const;

function nomeCasella(content: Content, indice: number): string {
  const t = content.board[indice];
  if (t.kind === 'attivita' && t.businessId) return businessById(content, t.businessId).name;
  return NOME_CASELLA[t.kind as keyof typeof NOME_CASELLA] ?? t.name;
}

/** Che cosa sta facendo una pedina in questo momento, detto in poche parole. */
interface Stato {
  testo: string;
  /** fatto = ha finito; attesa = la partita la sta aspettando; nulla = niente da fare. */
  segno: 'fatto' | 'attesa' | 'nulla';
  importo?: number;
}

function statoPedina(regia: Regia, content: Content, seat: SeatState, presente: boolean): Stato {
  const g = regia.gioco;
  const turn = g.turns[seat.id];
  const pronto = regia.pronti.includes(seat.id);
  const attesa = (testo: string): Stato => (presente ? { testo, segno: 'attesa' } : { testo: 'Assente', segno: 'nulla' });

  switch (g.phase) {
    case 'lancio':
      return pronto ? { testo: 'Pronto', segno: 'fatto' } : attesa('Deve tirare il dado');
    case 'movimento': {
      if (!turn) return { testo: '', segno: 'nulla' };
      if (turn.passedVia) return pronto ? { testo: 'Ha letto il conto del Via', segno: 'fatto' } : attesa('Legge il conto del Via');
      return { testo: `Arriva su: ${nomeCasella(content, turn.to)}`, segno: 'nulla' };
    }
    case 'decisione': {
      const p = turn?.pending;
      if (!p) return { testo: nomeCasella(content, seat.position), segno: 'nulla' };
      if (p.stage === 'fatto') return { testo: 'Ha deciso', segno: 'fatto' };
      if (p.kind === 'domanda') return attesa(p.source === 'imprevisto' ? 'Risponde all\'imprevisto' : 'Tratta con il fornitore');
      return attesa(p.stage === 'offerta' ? 'Decide se comprare' : 'Risponde per lo sconto');
    }
    case 'asta': {
      if (g.auction?.done.includes(seat.id)) return { testo: 'Ha deciso', segno: 'fatto' };
      return attesa('Prepara la busta');
    }
    case 'raffica': {
      const lot = g.auction?.lots.find((l) => l.quiz?.seatId === seat.id);
      if (!lot?.quiz) return { testo: 'Guarda il quiz', segno: 'nulla' };
      const q = lot.quiz;
      const pct = `${q.pct > 0 ? '+' : ''}${q.pct}%`;
      return q.done ? { testo: `Quiz finito: prezzo ${pct}`, segno: 'fatto' } : { testo: `Quiz: prezzo ${pct}`, segno: 'attesa' };
    }
    case 'riepilogo': {
      const righe = (turn?.outcomes ?? []).map((o) => rigaEsito(o, g, content)).filter((r) => r !== null);
      let importo = righe.reduce((n, r) => n + (r.importo ?? 0), 0);
      let testo = righe.length > 0 ? righe[righe.length - 1].testo : nomeCasella(content, seat.position);
      // Sulla lavagna si parla di qualcun altro: niente "è vostra".
      const ultimo = turn?.outcomes[turn.outcomes.length - 1];
      if (ultimo?.type === 'proprio') testo = `${businessById(content, ultimo.businessId).name}: è sua`;
      for (const lot of g.auction?.lots ?? []) {
        if (lot.result?.winner !== seat.id) continue;
        testo = `Compra: ${businessById(content, lot.businessId).name}`;
        importo += lot.result.loan - lot.result.price;
      }
      return { testo, segno: 'nulla', importo };
    }
    default:
      return { testo: '', segno: 'nulla' };
  }
}

const TITOLO: Record<GameState['phase'], string> = {
  lancio: 'Tirate il dado dal vostro schermo',
  movimento: 'Le pedine si muovono',
  decisione: 'Tempo di decidere',
  asta: 'Asta in busta chiusa',
  raffica: 'Quiz a raffica',
  riepilogo: 'Com\'è andato il round',
  finita: 'Partita finita',
};

export function SchermoHost({ partita }: { partita: PartitaDb }) {
  const host = useHost(partita);
  useTitolo('Partita individuale');
  const adesso = useAdesso(100);
  const [menu, setMenu] = useState(false);
  // I personaggi sorridono quando il patrimonio sale e si rattristano quando scende.
  const umori = useUmori(
    host.regia ? Object.fromEntries(host.regia.gioco.seats.map((s) => [s.id, netWorth(s, host.content)])) : {},
  );

  if (host.stato !== 'attiva' || !host.regia) {
    const testo =
      host.stato === 'persa'
        ? 'Questa partita è aperta in un\'altra scheda: si continua da lì.'
        : host.stato === 'errore'
          ? host.messaggio
          : 'Apro la partita…';
    return (
      <Palco>
        <div className="sala sala-vuota">
          <p className="testo-grande">{testo}</p>
          {host.stato !== 'carico' && (
            <div className="dialogo-azioni">
              {host.stato === 'persa' && (
                <button type="button" className="pulsante primario grande" onClick={() => window.location.reload()}>
                  Continua qui
                </button>
              )}
              <button type="button" className="pulsante grande" onClick={() => vai('/docente')}>
                Torna all'area docente
              </button>
            </div>
          )}
        </div>
      </Palco>
    );
  }

  const { regia, content, dispatch } = host;
  const state = regia.gioco;
  // Il menu del docente e la schermata finale sono gli stessi della modalità Squadre.
  const comeLocale: PartitaLocale = {
    state,
    content,
    squadre: [],
    gameId: partita.id,
    dispatch,
    annulla: () => undefined,
    puoAnnullare: false,
    abbandona: () => {
      if (state.phase === 'finita') vai(`/docente/risultati/${partita.id}`);
      else void cancellaPartita(partita.id).finally(() => vai('/docente'));
    },
  };

  if (state.phase === 'finita')
    return (
      <Palco>
        <EffettiLavagna state={state} posizioni={{}} />
        <Finale partita={comeLocale} individuale />
      </Palco>
    );

  const trascorso = elapsedAt(state, adesso);
  const tempoTotale = state.rules.maxMinutes * 60_000;
  const tempoRimasto = tempoTotale - trascorso;
  const tempoScaduto = tempoRimasto <= 0;
  const evento = activeEvent(state, content);
  const giroInCorso = Math.min(state.marketLap, state.rules.maxLaps);
  const presenti = attesi(regia, TEMPI_REGIA);
  const inPausa = state.clock.paused;

  // Durante il movimento le pedine avanzano una casella alla volta, tutte insieme.
  const nelPasso = trascorso - regia.inizioPasso;
  const dadoFermo = nelPasso >= TEMPI_REGIA.dado;
  const posizioni: Record<SeatId, number> = {};
  for (const s of state.seats) {
    const turn = state.turns[s.id];
    if (state.phase === 'movimento' && turn) {
      const totale = turn.dice.reduce((a, b) => a + b, 0);
      const fatti = Math.max(0, Math.min(totale, Math.floor((nelPasso - TEMPI_REGIA.dado) / TEMPI_REGIA.passoPedina)));
      posizioni[s.id] = (turn.from + fatti) % content.board.length;
    } else posizioni[s.id] = s.position;
  }

  const scadenza =
    state.phase === 'lancio'
      ? state.turnDeadlineMs
      : state.phase === 'decisione'
        ? state.decisionDeadlineMs
        : (state.phase === 'asta' || state.phase === 'raffica') && state.auction
          ? state.auction.deadlineMs
          : null;
  const secondi = scadenza === null ? null : Math.max(0, Math.ceil((scadenza - trascorso) / 1000));
  const secondiTotali =
    state.phase === 'lancio'
      ? state.rules.turnSeconds
      : state.phase === 'asta'
        ? state.rules.auctionSeconds
        : state.phase === 'raffica'
          ? state.rules.rapidSeconds
          : state.rules.decisionSeconds;
  const urgente = secondi !== null && secondi <= Math.min(10, Math.ceil(secondiTotali / 3));

  const lotti = state.auction?.lots ?? [];
  const classifica = ranking(state, content);
  const stretta = state.seats.length > 6;

  return (
    <Palco>
      <EffettiLavagna state={state} posizioni={posizioni} />
      <div className="schermo">
        <Tabellone state={state} content={content} posizioni={posizioni} evidenzia={null} umori={umori}>
          <section className="pannello" aria-live="polite">
            <header className="pannello-testa">
              <div className="di-turno">
                <div>
                  <span className="etichetta">Round {state.round}</span>
                  <strong className="di-turno-nome">{TITOLO[state.phase]}</strong>
                </div>
              </div>
              {secondi !== null && (
                <div className={urgente ? 'timer timer-urgente' : 'timer'} role="timer" aria-label="Tempo rimasto per questo passo">
                  <div className="timer-numero">{secondi}</div>
                  <div className="timer-testo">{urgente ? 'Ultimi secondi' : 'secondi'}</div>
                  <div className="timer-barra">
                    <div style={{ width: `${Math.min(100, (secondi / secondiTotali) * 100)}%` }} />
                  </div>
                </div>
              )}
            </header>
            <div className="pannello-corpo regia">
              {(state.phase === 'asta' || state.phase === 'raffica') && lotti.length > 0 && (
                <ul className="regia-lotti">
                  {lotti.map((l) => {
                    const quiz = state.phase === 'raffica';
                    return (
                      <li key={l.businessId}>
                        <span className="etichetta">{quiz ? (l.leader ? 'Offerta più alta' : 'Nessuna offerta') : "All'asta, base"}</span>
                        <strong>{businessById(content, l.businessId).name}</strong>
                        <span className="regia-lotto-cifra">{quiz ? (l.leader ? euro(l.amount) : '—') : euro(l.base)}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              {state.phase === 'riepilogo' && lotti.some((l) => l.result) && (
                <ul className="regia-lotti">
                  {lotti.map((l) => {
                    const vincitore = l.result?.winner ? state.seats.find((x) => x.id === l.result!.winner) : undefined;
                    return (
                      <li key={l.businessId}>
                        <span className="etichetta">{vincitore ? `Venduta a ${vincitore.name}` : 'Resta libera'}</span>
                        <strong>{businessById(content, l.businessId).name}</strong>
                        <span className="regia-lotto-cifra">{vincitore && l.result ? euro(l.result.price) : '—'}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
              <ul className={state.seats.length > 4 ? 'regia-pedine' : 'regia-pedine regia-poche'}>
                {state.seats.map((s) => {
                  const st = statoPedina(regia, content, s, presenti.includes(s.id));
                  const turn = state.turns[s.id];
                  return (
                    <li key={s.id} className={`regia-pedina regia-${st.segno}`}>
                      <div className="regia-chi">
                        <Personaggio indice={s.color} size={34} umore={umori[s.id]} />
                        <strong>{s.name}</strong>
                        {state.phase === 'movimento' && turn && <Dado valore={turn.dice[0]} rotola={!dadoFermo} size={40} />}
                        {st.segno === 'fatto' && (
                          <span className="regia-spunta" aria-label="fatto">
                            ✓
                          </span>
                        )}
                        {st.segno === 'attesa' && (
                          <span className="regia-puntini" aria-label="in attesa">
                            …
                          </span>
                        )}
                      </div>
                      <div className="regia-cosa">
                        <span>{st.testo}</span>
                        {st.importo !== undefined && st.importo !== 0 && (
                          <span className={st.importo < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(st.importo)}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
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

          <div className="evento evento-breve">
            {evento && <Illustrazione id={evento.id} size={48} />}
            <div className="evento-corpo">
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
          </div>

          <ol className={stretta ? 'viva viva-stretta' : 'viva'} aria-label="Classifica in diretta">
            {classifica.map((r) => {
              const s = state.seats.find((x) => x.id === r.seatId)!;
              return (
                <li key={r.seatId}>
                  <span className="viva-posto">{r.position}°</span>
                  <Personaggio indice={s.color} size={stretta ? 26 : 32} umore={umori[s.id]} />
                  <span className="viva-nome">
                    {s.name}
                    {regia.inUscita?.includes(s.id) && <span className="etichetta"> esce</span>}
                  </span>
                  <span className="viva-cifra">
                    <strong>
                      {numero(r.total)} <small>punti</small>
                    </strong>
                    <span className="etichetta">{euro(netWorth(s, content))}</span>
                  </span>
                </li>
              );
            })}
          </ol>

          {!host.inRete && (
            <p className="avviso-palco" role="alert">
              Connessione assente: riprovo da solo.
            </p>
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
        </aside>

        {inPausa && !menu && (
          <div className="velo">
            <div className="dialogo centrato">
              <h2>Partita in pausa</h2>
              <p className="testo-medio">Il tempo è fermo per tutti.</p>
              <button type="button" className="pulsante primario grande" onClick={() => dispatch({ type: 'RESUME' })}>
                Riprendi
              </button>
            </div>
          </div>
        )}

        {menu && (
          <MenuDocente
            partita={comeLocale}
            onChiudi={() => setMenu(false)}
            togli={{ inUscita: regia.inUscita ?? [], onTogli: host.togli }}
          />
        )}
      </div>
    </Palco>
  );
}
