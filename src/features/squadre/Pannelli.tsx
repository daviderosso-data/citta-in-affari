// I pannelli al centro del tabellone, uno per ogni fase del turno.

import { useEffect, useRef, useState } from 'react';
import { TEMPI_UI } from '../../content';
import { borrowable, businessById, businessFigures, effectiveLoanPct } from '../../game';
import type { AskedQuestion, Content, GameState, Pending, SeatState, TurnInfo } from '../../game';
import { euro, euroConSegno, numero } from '../../lib/formato';
import { Avanza } from '../../ui/Avanza';
import { Dado } from '../../ui/Dado';
import { GraficoPareggio } from '../../ui/GraficoPareggio';
import { Passo } from '../../ui/Passo';
import { ContoVia } from './ContoVia';
import { rigaEsito } from './testi';
import type { Azione } from './usePartitaLocale';

const LETTERE = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * I pulsanti di una decisione si attivano dopo un attimo. Evita che un tocco destinato
 * alla schermata precedente (per esempio "Continua", che avanza anche da solo) finisca
 * per sbaglio su una risposta appena comparsa nello stesso punto.
 */
function useAttesaTocco(ms = 700): boolean {
  const [pronto, setPronto] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPronto(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return pronto;
}

// ───────────────────────── Lancio ─────────────────────────

export function PannelloLancio({
  state,
  content,
  seat,
  onTira,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  onTira: () => void;
}) {
  const dadi = state.rules.diceCount;
  return (
    <div className="pannello-corpo centrato">
      <p className="testo-grande">Siete su: {content.board[seat.position].name}</p>
      <button type="button" className="pulsante primario enorme" onClick={onTira}>
        {dadi === 1 ? 'Tira il dado' : 'Tira i dadi'}
      </button>
      <p className="suggerimento">
        Prima di tirare potete passare dalla banca.
        {state.turnDeadlineMs !== null && ' Allo scadere del tempo i dadi partono da soli.'}
      </p>
    </div>
  );
}

// ───────────────────────── Movimento (animazione) ─────────────────────────

/**
 * Tre passi: il dado rotola, la pedina avanza casella per casella, e se si è passati
 * dal Via compare il conto economico (senza timer). I primi due si saltano con un tocco.
 */
export function PannelloMovimento({
  content,
  seat,
  turn,
  fermo,
  onPosizione,
  onFine,
}: {
  content: Content;
  seat: SeatState;
  turn: TurnInfo;
  fermo: boolean;
  onPosizione: (casella: number) => void;
  onFine: () => void;
}) {
  const [passo, setPasso] = useState<'dado' | 'pedina' | 'via'>('dado');
  const posizione = useRef(onPosizione);
  posizione.current = onPosizione;
  const fine = useRef(onFine);
  fine.current = onFine;

  const caselle = content.board.length;
  const passi = turn.dice.reduce((a, b) => a + b, 0);
  const via = turn.outcomes.find((o) => o.type === 'via');
  const prestitoForzato = turn.outcomes.reduce((n, o) => (o.type === 'prestitoForzato' ? n + o.amount : n), 0);

  const dopoLaPedina = () => {
    posizione.current(turn.to);
    if (via) setPasso('via');
    else fine.current();
  };
  const dopo = useRef(dopoLaPedina);
  dopo.current = dopoLaPedina;

  useEffect(() => {
    if (fermo) return;
    if (passo === 'dado') {
      posizione.current(turn.from);
      const t = setTimeout(() => setPasso('pedina'), TEMPI_UI.dado);
      return () => clearTimeout(t);
    }
    if (passo === 'pedina') {
      let fatti = 0;
      const id = setInterval(() => {
        fatti += 1;
        posizione.current((turn.from + fatti) % caselle);
        if (fatti >= passi) {
          clearInterval(id);
          dopo.current();
        }
      }, TEMPI_UI.passoPedina);
      return () => clearInterval(id);
    }
  }, [passo, fermo, turn.from, passi, caselle]);

  if (passo === 'via' && via && via.type === 'via') {
    const breakdown = via.breakdown;
    return (
      <>
        <div className="pannello-corpo centrato">
          <p className="testo-grande">Passaggio dal Via</p>
        </div>
        <ContoVia
          breakdown={breakdown}
          content={content}
          seat={seat}
          evento={content.events.find((e) => e.id === breakdown.eventId) ?? null}
          prestitoForzato={prestitoForzato}
          onFine={() => fine.current()}
        />
      </>
    );
  }

  return (
    <button
      type="button"
      className="pannello-corpo centrato tocco-libero"
      onClick={() => (passo === 'dado' ? setPasso('pedina') : dopo.current())}
      aria-label="Salta l'animazione"
    >
      <div className="dadi">
        {turn.dice.map((d, i) => (
          <Dado key={i} valore={d} rotola={passo === 'dado' && !fermo} size={150} />
        ))}
      </div>
      <p className="testo-grande">
        {passo === 'dado' ? 'Il dado rotola...' : passi === 1 ? 'Avanti di 1 casella' : `Avanti di ${passi} caselle`}
      </p>
      <p className="suggerimento">Tocca per saltare l'animazione</p>
    </button>
  );
}

// ───────────────────────── Decisione ─────────────────────────

export function PannelloDecisione({
  state,
  content,
  seat,
  pending,
  dispatch,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  pending: Pending;
  dispatch: (a: Azione) => void;
}) {
  const pronto = useAttesaTocco();

  if (pending.kind === 'acquisto' && pending.stage === 'offerta') {
    const b = businessById(content, pending.businessId);
    // I numeri del giro in corso: se c'è un evento di mercato, è già dentro.
    const f = businessFigures(state, content, b);
    // Per comprare servono i contanti per il prezzo pieno: chi non li ha passa prima dalla banca.
    const mancano = Math.max(0, b.price - seat.cash);
    return (
      <div className="pannello-corpo offerta">
        <div className="insegna">
          <div className="tenda tenda-grande" />
          <div className="insegna-corpo">
            <h2 className="insegna-nome">{b.name}</h2>
            <dl className="scheda-dati">
              <div>
                <dt>Prezzo d'acquisto</dt>
                <dd>{euro(b.price)}</dd>
              </div>
              <div>
                <dt>Clienti per giro</dt>
                <dd>{numero(f.customers)}</dd>
              </div>
              <div>
                <dt>Ogni cliente paga</dt>
                <dd>{euro(f.servicePrice)}</dd>
              </div>
              <div>
                <dt>Ogni cliente costa</dt>
                <dd>{euro(f.variableCost)}</dd>
              </div>
              <div>
                <dt>Costi fissi per giro</dt>
                <dd>{euro(f.fixedCosts)}</dd>
              </div>
            </dl>
          </div>
        </div>
        <div className="offerta-azioni">
          <GraficoPareggio
            dati={{
              customers: f.customers,
              servicePrice: f.servicePrice,
              unitCost: f.customers > 0 ? f.variableCosts / f.customers : f.variableCost,
              fixedCosts: f.fixedCosts,
            }}
            larghezza={470}
            altezza={250}
            lettura={false}
          />
          {mancano > 0 ? (
            <p className="suggerimento avviso-contanti">
              Vi mancano {euro(mancano)} in contanti. Per comprare chiedete prima un prestito in banca.
            </p>
          ) : (
            <p className="suggerimento">
              {state.rules.purchaseQuestions
                ? `Prima di comprare c'è una domanda di calcolo. Risposta giusta: sconto del ${state.rules.purchaseDiscountPct}%.`
                : 'Questa attività è libera.'}
            </p>
          )}
          <div className="offerta-pulsanti">
          <button
            type="button"
            className="pulsante primario grande"
            disabled={!pronto || mancano > 0}
            onClick={() => dispatch({ type: 'BUY_DECISION', seatId: seat.id, buy: true })}
          >
            Compra
          </button>
          <button
            type="button"
            className="pulsante secondario grande"
            disabled={!pronto}
            onClick={() => dispatch({ type: 'BUY_DECISION', seatId: seat.id, buy: false })}
          >
            Passa
          </button>
          </div>
        </div>
      </div>
    );
  }

  const domanda: AskedQuestion | null = pending.question;
  if (!domanda) return null;

  let premessa: string;
  if (pending.kind === 'acquisto') {
    // Attenzione: qui non va mai scritto il prezzo scontato, perché è la risposta a una delle domande.
    const b = businessById(content, pending.businessId);
    premessa = `Domanda per comprare ${b.name}. Risposta giusta: sconto del ${state.rules.purchaseDiscountPct}%. Risposta sbagliata: prezzo pieno.`;
  } else if (pending.source === 'imprevisto') {
    premessa = `Imprevisto. Risposta giusta: ${euroConSegno(state.rules.chanceBonus)}. Risposta sbagliata o tempo scaduto: ${euroConSegno(-state.rules.chanceMalus)}.`;
  } else {
    premessa = `Offerta del fornitore. Risposta giusta: costi variabili -${pending.supplierPct}% per tutte le vostre attività, fino al prossimo passaggio dal Via.`;
  }

  return (
    <div className="pannello-corpo domanda">
      <p className="domanda-premessa">{premessa}</p>
      <h2 className="domanda-testo">{domanda.text}</h2>
      <div className="opzioni">
        {domanda.options.map((opzione, i) => (
          <button
            key={i}
            type="button"
            className="pulsante opzione"
            disabled={!pronto}
            onClick={() => dispatch({ type: 'ANSWER', seatId: seat.id, choice: i })}
          >
            <span className="opzione-lettera">{LETTERE[i]}</span>
            <span>{opzione}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * La banca è sempre aperta nel proprio turno: si apre con il pulsante "Banca" in alto,
 * prima del lancio e durante le decisioni. Il tempo intanto continua a scorrere.
 */
export function DialogoBanca({
  state,
  content,
  seat,
  dispatch,
  onChiudi,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  dispatch: (a: Azione) => void;
  onChiudi: () => void;
}) {
  const [importo, setImporto] = useState(0);
  const pronto = useAttesaTocco(400);
  const taglio = state.rules.loanStep;
  const maxPrestito = borrowable(state.rules, seat);
  const maxRimborso = Math.floor(Math.min(seat.debt, seat.cash) / taglio) * taglio;
  const tasso = effectiveLoanPct(state, content);
  const interessi = Math.round((Math.abs(importo) * tasso) / 100);

  let titolo = 'Nessuna operazione';
  let nota = `Prestiti a tagli da ${euro(taglio)}, fino a ${euro(state.rules.loanMax)} di debito. Interessi: ${tasso}% a ogni giro.`;
  if (importo > 0) {
    titolo = `Prestito di ${euro(importo)}`;
    nota = `Interessi: ${tasso}% di ${euro(importo)} = ${euro(interessi)} in più a ogni giro.`;
  } else if (importo < 0) {
    titolo = `Rimborso di ${euro(-importo)}`;
    nota = `Risparmiate ${euro(interessi)} di interessi a ogni giro.`;
  }

  return (
    <div className="velo">
      <div className="dialogo banca">
        <h2>Banca</h2>
      <div className="banca-stato">
        <div>
          <span className="etichetta">Contanti</span>
          <strong>{euro(seat.cash)}</strong>
        </div>
        <div>
          <span className="etichetta">Prestiti da restituire</span>
          <strong>{euro(seat.debt)}</strong>
        </div>
      </div>
      <Passo
        valore={importo}
        min={-maxRimborso}
        max={maxPrestito}
        passo={taglio}
        onCambia={setImporto}
        etichetta="Importo dell'operazione in banca"
        mostra={() => titolo}
      />
      <p className="testo-medio banca-nota">{nota}</p>
      <div className="banca-guida">
        <span>− per rimborsare</span>
        <span>+ per chiedere un prestito</span>
      </div>
      <div className="banca-azioni">
        <button type="button" className="pulsante secondario grande" onClick={onChiudi}>
          Esci dalla banca
        </button>
        <button
          type="button"
          className="pulsante primario grande"
          disabled={!pronto || importo === 0}
          onClick={() => {
            dispatch({ type: 'BANK', seatId: seat.id, amount: importo });
            onChiudi();
          }}
        >
          Conferma
        </button>
      </div>
      </div>
    </div>
  );
}

// ───────────────────────── Riepilogo ─────────────────────────

export function PannelloRiepilogo({
  state,
  content,
  turn,
  fermo,
  onFine,
}: {
  state: GameState;
  content: Content;
  turn: TurnInfo;
  fermo: boolean;
  onFine: () => void;
}) {
  const p = turn.pending;
  const domanda = p && p.answer ? { q: p.question as AskedQuestion, a: p.answer } : null;
  const righe = turn.outcomes.map((o) => rigaEsito(o, state, content)).filter((r) => r !== null);
  if (turn.auto) righe.unshift({ testo: 'Tempo scaduto prima del lancio: i dadi sono partiti da soli' });

  return (
    <div className="pannello-corpo riepilogo">
      {domanda && (
        <div className={domanda.a.correct ? 'verdetto verdetto-giusto' : 'verdetto verdetto-sbagliato'}>
          <div className="verdetto-titolo">
            <span className="verdetto-segno" aria-hidden="true">
              {domanda.a.correct ? '✓' : '✗'}
            </span>
            <span>
              {domanda.a.correct
                ? 'Risposta corretta'
                : domanda.a.choice === null
                  ? 'Tempo scaduto'
                  : 'Risposta sbagliata'}
            </span>
          </div>
          <p className="verdetto-giusta">
            Risposta giusta: <strong>{domanda.q.options[domanda.q.correct]}</strong>
          </p>
          <p className="verdetto-spiegazione">{domanda.q.explanation}</p>
        </div>
      )}
      <ul className="esiti">
        {righe.map((r, i) => (
          <li key={i} className="esito">
            <div>
              <span className="esito-testo">{r.testo}</span>
              {r.nota && <span className="esito-nota">{r.nota}</span>}
            </div>
            {r.importo !== undefined && r.importo !== 0 && (
              <span className={r.importo < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(r.importo)}</span>
            )}
          </li>
        ))}
        {righe.length === 0 && !domanda && (
          <li className="esito">
            <span className="esito-testo">Nessun movimento di contanti in questo turno</span>
          </li>
        )}
      </ul>
      <div className="riepilogo-azioni">
        <Avanza
          ms={domanda ? TEMPI_UI.riepilogoConSpiegazione : TEMPI_UI.riepilogo}
          fermo={fermo}
          onFine={onFine}
          etichetta="Prossimo turno"
        />
      </div>
    </div>
  );
}
