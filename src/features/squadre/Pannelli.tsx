// I pannelli al centro del tabellone, uno per ogni fase del turno.

import { useEffect, useRef, useState } from 'react';
import { TEMPI_UI } from '../../content';
import { bidLimit, borrowable, businessById, businessFigures, effectiveLoanPct, minBid, rapidPrice, seatById } from '../../game';
import type { AskedQuestion, AuctionLot, Content, GameState, Pending, RapidQuiz, SeatState, TurnInfo } from '../../game';
import { euro, euroConSegno, euroPreciso, numero } from '../../lib/formato';
import { Avanza } from '../../ui/Avanza';
import { Dadi } from '../../ui/Dadi';
import { Coriandoli, Timbro } from '../../ui/Effetti';
import { Illustrazione } from '../../ui/Illustrazione';
import { Citta } from '../../ui/Citta';
import { Forma, Personaggio } from '../../ui/identita';
import { GraficoPareggio } from '../../ui/GraficoPareggio';
import { Passo } from '../../ui/Passo';
import { EtichettaDifficolta, cornice } from '../../ui/Difficolta';
import { ContoVia } from './ContoVia';
import { rigaEsito, righeAsta } from './testi';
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
  gestione,
  onTira,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  /** true se la squadra può anche fare gestione (ha un'attività). */
  gestione: boolean;
  onTira: () => void;
}) {
  const dadi = state.rules.diceCount;
  return (
    <div className="pannello-corpo centrato lancio">
      <Citta state={state} content={content} />
      <p className="testo-grande">Siete su: {content.board[seat.position].name}</p>
      <button type="button" className="pulsante primario enorme" onClick={onTira}>
        {dadi === 1 ? 'Tira il dado' : 'Tira i dadi'}
      </button>
      <p className="suggerimento">
        {gestione
          ? 'Prima di tirare potete passare dalla banca o dalla gestione: prezzi e investimenti.'
          : 'Prima di tirare potete passare dalla banca.'}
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
      <Dadi valori={turn.dice} rotola={passo === 'dado' && !fermo} size={150} />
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
            <div className="insegna-testa">
              <h2 className="insegna-nome">{b.name}</h2>
              <Illustrazione id={b.id} size={62} />
            </div>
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
                <dd>{euroPreciso(f.servicePrice)}</dd>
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

  // La posta in gioco, in due etichette: che cosa succede con la risposta giusta e con quella sbagliata.
  let giusta: string;
  let sbagliata: string;
  let quandoSbagliata = 'Sbagliata o tempo scaduto';
  if (pending.kind === 'acquisto') {
    quandoSbagliata = 'Sbagliata';
    // Attenzione: qui non va mai scritto il prezzo scontato, perché è la risposta a una delle domande.
    const b = businessById(content, pending.businessId);
    giusta = `${b.name} con lo sconto del ${state.rules.purchaseDiscountPct}%`;
    sbagliata = 'prezzo pieno';
  } else if (pending.source === 'imprevisto') {
    giusta = euroConSegno(state.rules.chanceBonus);
    sbagliata = euroConSegno(-state.rules.chanceMalus);
  } else {
    giusta = `costi variabili -${pending.supplierPct}%`;
    sbagliata = 'nessuno sconto';
  }

  return (
    <div className={`pannello-corpo domanda${cornice(domanda.difficulty)}`}>
      <ul className="domanda-posta">
        {domanda.difficulty && (
          <li>
            <EtichettaDifficolta d={domanda.difficulty} />
          </li>
        )}
        <li className="posta-giusta">
          <span className="posta-segno" aria-hidden="true">✓</span>
          <span>Giusta</span>
          <strong>{giusta}</strong>
        </li>
        <li className="posta-sbagliata">
          <span className="posta-segno" aria-hidden="true">✗</span>
          <span>{quandoSbagliata}</span>
          <strong>{sbagliata}</strong>
        </li>
      </ul>
      <h2 className={`domanda-testo ${misuraDomanda(domanda.text)}`}>{domanda.text}</h2>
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

/** Una domanda corta si scrive più grande: si legge meglio dal fondo dell'aula. */
function misuraDomanda(testo: string): string {
  if (testo.length <= 80) return 'domanda-corta';
  if (testo.length <= 130) return 'domanda-media';
  return 'domanda-lunga';
}

// ───────────────────────── Asta al rialzo ─────────────────────────

/**
 * Un'attività libera va all'asta fra tutte le squadre. Ognuna ha il suo pulsante, con scritta
 * la cifra che offre: sempre uno scatto (`rules.auctionStep`) sopra l'offerta più alta.
 * A ogni rilancio il conto alla rovescia (in alto) riparte.
 */
export function PannelloAsta({
  state,
  content,
  lot,
  dispatch,
}: {
  state: GameState;
  content: Content;
  lot: AuctionLot;
  dispatch: (a: Azione) => void;
}) {
  const pronto = useAttesaTocco();
  const b = businessById(content, lot.businessId);
  const f = businessFigures(state, content, b);
  const minimo = minBid(state.rules, lot);
  const inTesta = lot.leader ? seatById(state, lot.leader) : undefined;

  return (
    <div className="pannello-corpo asta">
      {/* In grande solo due cose: che cosa si compra e qual è l'offerta da battere. */}
      <div className="asta-vetrina">
        <div className="asta-negozio">
          <Illustrazione id={b.id} size={150} />
          <div>
            <h2>{b.name}</h2>
            <p>
              Listino <strong>{euro(b.price)}</strong>
            </p>
          </div>
        </div>
        <div className="asta-offerta">
          <span className="etichetta">{inTesta ? 'Offerta più alta' : "Base d'asta"}</span>
          <strong className="asta-cifra">{euro(inTesta ? lot.amount : lot.base)}</strong>
          {inTesta ? (
            <div className="asta-capofila">
              <Personaggio indice={inTesta.color} size={34} umore="felice" />
              <span>{inTesta.name}</span>
            </div>
          ) : (
            <button type="button" className="pulsante secondario" disabled={!pronto} onClick={() => dispatch({ type: 'AUCTION_END' })}>
              Nessuno la vuole
            </button>
          )}
        </div>
      </div>

      {/* I quattro numeri che servono per decidere quanto offrire */}
      <dl className="asta-numeri">
        <div>
          <dd>{numero(f.customers)}</dd>
          <dt>clienti per giro</dt>
        </div>
        <div>
          <dd>{euroPreciso(f.servicePrice)}</dd>
          <dt>paga ogni cliente</dt>
        </div>
        <div>
          <dd>{euro(f.variableCost)}</dd>
          <dt>costa ogni cliente</dt>
        </div>
        <div>
          <dd>{euro(f.fixedCosts)}</dd>
          <dt>costi fissi per giro</dt>
        </div>
      </dl>

      <ul className="asta-squadre">
        {state.seats.map((s) => {
          const limite = bidLimit(state.rules, s);
          const suaOfferta = s.id === lot.leader;
          return (
            <li key={s.id} className={suaOfferta ? 'asta-squadra asta-in-testa' : 'asta-squadra'}>
              <div className="asta-squadra-nome">
                <Forma indice={s.color} size={24} />
                <strong>{s.name}</strong>
                {suaOfferta && <span className="squadra-turno">in testa</span>}
                {!suaOfferta && limite < minimo && <span className="asta-fuori">non può offrire</span>}
              </div>
              <button
                type="button"
                className="pulsante primario asta-rilancio"
                disabled={!pronto || suaOfferta || minimo > limite}
                aria-label={`${s.name} offre ${euro(minimo)}`}
                onClick={() => dispatch({ type: 'BID', seatId: s.id, businessId: lot.businessId, amount: minimo })}
              >
                {euro(minimo)}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ───────────────────────── Quiz a raffica ─────────────────────────

/** Chi ha vinto l'asta risponde a più domande possibili: ogni risposta sposta il prezzo. */
export function PannelloRaffica({
  state,
  content,
  lot,
  quiz,
  dispatch,
}: {
  state: GameState;
  content: Content;
  lot: AuctionLot;
  quiz: RapidQuiz;
  dispatch: (a: Azione) => void;
}) {
  const b = businessById(content, lot.businessId);
  const passo = state.rules.rapidStepPct;
  const prezzo = rapidPrice(lot.amount, quiz.pct);
  const variazione = quiz.pct === 0 ? 'come l\'offerta' : `${quiz.pct > 0 ? '+' : ''}${quiz.pct}%`;

  return (
    <div className={`pannello-corpo raffica${cornice(quiz.question?.difficulty)}`}>
      <div className="raffica-stato">
        <div>
          <span className="etichetta">Offerta per {b.name}</span>
          <strong>{euro(lot.amount)}</strong>
        </div>
        <div className="raffica-conta" aria-label={`${quiz.correct} risposte giuste, ${quiz.wrong} sbagliate`}>
          <span className="raffica-giuste">
            <span aria-hidden="true">✓</span>{' '}
            <span key={quiz.correct} className={quiz.correct > 0 ? 'salto' : undefined}>
              {quiz.correct}
            </span>
          </span>
          <span className="raffica-sbagliate">
            <span aria-hidden="true">✗</span> {quiz.wrong}
          </span>
        </div>
        <div className="raffica-prezzo">
          <span className="etichetta">Prezzo adesso ({variazione})</span>
          <strong>{euro(prezzo)}</strong>
        </div>
      </div>
      {quiz.question && (
        <DomandaVeloce
          key={quiz.correct + quiz.wrong}
          domanda={quiz.question}
          ultima={quiz.last}
          passo={passo}
          onRisposta={(choice) => dispatch({ type: 'RAPID_ANSWER', seatId: quiz.seatId, choice })}
        />
      )}
    </div>
  );
}

function DomandaVeloce({
  domanda,
  ultima,
  passo,
  onRisposta,
}: {
  domanda: AskedQuestion;
  ultima: boolean | null;
  passo: number;
  onRisposta: (choice: number) => void;
}) {
  // Una pausa brevissima: un doppio tocco non deve rispondere anche alla domanda successiva.
  const pronto = useAttesaTocco(TEMPI_UI.raffica);
  return (
    <>
      <p className="raffica-ultima">
        <EtichettaDifficolta d={domanda.difficulty} />{' '}
        {ultima === null
          ? `Risposta giusta: prezzo -${passo}%. Risposta sbagliata: prezzo +${passo}%.`
          : ultima
            ? `✓ Giusta: prezzo -${passo}%`
            : `✗ Sbagliata: prezzo +${passo}%`}
      </p>
      <h2 className="domanda-testo raffica-testo">{domanda.text}</h2>
      <div className="opzioni">
        {domanda.options.map((opzione, i) => (
          <button key={i} type="button" className="pulsante opzione" disabled={!pronto} onClick={() => onRisposta(i)}>
            <span className="opzione-lettera">{LETTERE[i]}</span>
            <span>{opzione}</span>
          </button>
        ))}
      </div>
    </>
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
        <Illustrazione id="banca" size={84} />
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
  const asta = righeAsta(state, content);
  righe.push(...asta);

  return (
    <div className="pannello-corpo riepilogo">
      {domanda?.a.correct && <Coriandoli />}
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
          <li key={i} className={r.venduta ? 'esito esito-venduta' : 'esito'}>
            {r.venduta && <Illustrazione id={r.venduta} size={84} />}
            <div className="esito-corpo">
              <span className="esito-testo">{r.testo}</span>
              {r.nota && <span className="esito-nota">{r.nota}</span>}
            </div>
            {r.venduta && <Timbro />}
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
          ms={domanda ? TEMPI_UI.riepilogoConSpiegazione : asta.length > 0 ? TEMPI_UI.riepilogoAsta : TEMPI_UI.riepilogo}
          fermo={fermo}
          onFine={onFine}
          etichetta="Prossimo turno"
        />
      </div>
    </div>
  );
}
