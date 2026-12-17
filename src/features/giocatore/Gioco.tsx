// Il telefono del giocatore durante una partita individuale.
// Una decisione per schermata; contanti e patrimonio sempre in alto.
// Qui arriva solo la vista pubblica dello stato: le risposte giuste non ci sono finché
// la domanda è aperta (vedi src/game/public.ts).

import { Contanti, Coriandoli, useUmori } from '../../ui/Effetti';
import { Illustrazione } from '../../ui/Illustrazione';
import { useEffect, useMemo, useState } from 'react';
import { mazzo, TEMPI_UI } from '../../content';
import { bidLimit, businessById, businessFigures, elapsedAt, NASCOSTA, netWorth, ranking, rapidPrice } from '../../game';
import type { Answer, AskedQuestion, Business, Content, GameState, SeatState, TurnInfo, ViaBreakdown } from '../../game';
import { euro, euroConSegno, euroPreciso, numero } from '../../lib/formato';
import { inviaAzione, messaggioErrore, type MossaGiocatore } from '../../net/giocatore';
import type { Vista } from '../../net/pubblico';
import type { Identita, PubblicoGioco } from '../../net/tipi';
import { Dado } from '../../ui/Dado';
import { Forma, Personaggio } from '../../ui/identita';
import { Passo } from '../../ui/Passo';
import { EtichettaDifficolta, cornice } from '../../ui/Difficolta';
import { righeAsta, rigaEsito, type RigaEsito } from '../squadre/testi';
import { useAdesso } from '../squadre/usePartitaLocale';
import { vai } from '../../lib/percorso';
import { Attivita, Banca, DomandaInvestimento } from './Gestione';
import { TabelloneGiocatore } from './TabelloneGiocatore';
import { Commento, useMioRisultato } from './Risultato';

const LETTERE = ['A', 'B', 'C', 'D'];
const NOME_CASELLA = { via: 'Via', imprevisto: 'Imprevisto', fornitore: 'Fornitore', sosta: 'Sosta libera' } as const;

export function nomeCasella(content: Content, indice: number): string {
  const t = content.board[indice];
  if (t.kind === 'attivita' && t.businessId) return businessById(content, t.businessId).name;
  return NOME_CASELLA[t.kind as keyof typeof NOME_CASELLA] ?? t.name;
}

function orologio(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Tutto quello che serve a una schermata del giocatore (PC o telefono). */
export interface Tavolo {
  stato: GameState;
  content: Content;
  seat: SeatState;
  /** Tempo di gioco in questo momento (ms). */
  trascorso: number;
  /** true mentre una mossa è in viaggio: i pulsanti aspettano. */
  occupato: boolean;
  manda: (mossa: MossaGiocatore) => void;
}

export function Gioco({ codice, io, vista }: { codice: string; io: Identita; vista: Vista<PubblicoGioco> }) {
  const pubblico = vista.stato;
  const content = useMemo(() => mazzo(pubblico.stato.rules.deckId), [pubblico.stato.rules.deckId]);
  // L'orologio della partita, riportato su quello di questo telefono.
  const stato = useMemo<GameState>(
    () => ({ ...pubblico.stato, clock: { ...pubblico.stato.clock, elapsedMs: pubblico.trascorso, lastAt: vista.pubblicataAlle } }),
    [pubblico, vista.pubblicataAlle],
  );
  const adesso = useAdesso(250);
  const trascorso = elapsedAt(stato, adesso);

  // Una mossa in viaggio: i pulsanti si riattivano quando arriva lo stato nuovo, o dopo un po'
  // (una mossa arrivata tardi viene scartata dall'host senza che cambi niente).
  const [inviata, setInviata] = useState<number | null>(null);
  const [errore, setErrore] = useState('');
  useEffect(() => {
    if (inviata === null) return;
    const t = setTimeout(() => setInviata(null), 2500);
    return () => clearTimeout(t);
  }, [inviata]);
  const occupato = inviata !== null && inviata === vista.v;
  const manda = (mossa: MossaGiocatore) => {
    setErrore('');
    setInviata(vista.v);
    inviaAzione(codice, mossa).catch((e: unknown) => {
      setErrore(messaggioErrore(e));
      setInviata(null);
    });
  };

  // Banca e attività si aprono sopra la schermata del momento.
  // Il tabellone si può guardare in qualsiasi momento della partita.
  const [sopra, setSopra] = useState<'banca' | 'attivita' | 'tabellone' | null>(null);

  const seat = stato.seats.find((s) => s.id === io.seat_id);
  // Il personaggio sorride quando il patrimonio sale e si rattrista quando scende.
  const umori = useUmori(seat ? { [seat.id]: netWorth(seat, content) } : {});

  // A ogni cambio di schermata si riparte dall'alto (la pagina può essere rimasta scorsa in basso).
  // Sta prima del "return" qui sotto: React vuole sempre gli stessi hook, anche quando la pedina
  // non c'è più (il docente l'ha tolta dalla partita).
  const finita = stato.phase === 'finita';
  const inPausa = stato.clock.paused && !finita;
  const investimento = seat ? stato.investing[seat.id] : undefined;
  const domandaAperta = investimento !== undefined && investimento.answer === null && trascorso <= investimento.deadlineMs;
  const schermata = finita ? 'fine' : inPausa ? 'pausa' : domandaAperta ? 'domanda' : (sopra ?? `${stato.round}/${stato.phase}`);
  useEffect(() => {
    document.querySelector('.pagina.gioco')?.scrollTo(0, 0);
  }, [schermata]);

  if (!seat)
    return (
      <div className="pagina">
        <main className="colonna">
          {stato.retired?.some((s) => s.id === io.seat_id) ? (
            <section className="foglio">
              <h2>Sei uscito dalla partita</h2>
              <p>Il docente ti ha tolto dalla partita: gli altri continuano senza di te.</p>
            </section>
          ) : (
            <section className="foglio">
              <h2>Non sei in questa partita</h2>
              <p>Chiedi al docente.</p>
            </section>
          )}
        </main>
      </div>
    );

  const tavolo: Tavolo = { stato, content, seat, trascorso, occupato, manda };
  const bancaAperta = !finita && !inPausa && (stato.phase === 'lancio' || stato.phase === 'decisione');
  const { ownerPricing, investments } = stato.rules.features;
  const attivitaAperte = !finita && !inPausa && seat.businesses.length > 0 && (ownerPricing || investments);
  const tempoRimasto = stato.rules.maxMinutes * 60_000 - trascorso;

  let corpo;
  if (finita) corpo = <Fine tavolo={tavolo} codice={codice} />;
  else if (inPausa)
    corpo = (
      <section className="foglio centrato">
        <h2>Partita in pausa</h2>
        <p className="attesa-testo">Il docente ha fermato il tempo. Aspetta.</p>
      </section>
    );
  else if (domandaAperta) corpo = <DomandaInvestimento tavolo={tavolo} inCorso={investimento} />;
  else if (sopra === 'banca' && bancaAperta) corpo = <Banca tavolo={tavolo} onChiudi={() => setSopra(null)} />;
  else if (sopra === 'attivita' && attivitaAperte) corpo = <Attivita tavolo={tavolo} onChiudi={() => setSopra(null)} />;
  else if (sopra === 'tabellone') corpo = <TabelloneGiocatore tavolo={tavolo} onChiudi={() => setSopra(null)} />;
  else corpo = <Fase key={`${stato.round}/${stato.phase}`} tavolo={tavolo} pronti={pubblico.pronti} attesi={pubblico.attesi} />;

  const inPrimoPiano = finita || inPausa || domandaAperta || sopra !== null;

  return (
    <div className="pagina gioco">
      {/* Sul telefono: cruscotto in alto, decisione, pulsanti in fondo. Su un PC largo: cruscotto e
          pulsanti in una colonna a sinistra, la decisione a destra (vedi .gioco-griglia in pagine.css). */}
      <div className="gioco-griglia">
        <aside className="gioco-lato">
          <header className="cruscotto">
            <div className="cruscotto-chi">
              <Personaggio indice={seat.color} size={40} umore={umori[seat.id]} />
              <strong>{seat.name}</strong>
              {!finita && (
                <span className="cruscotto-tempo">
                  <span className="etichetta">Round {stato.round}</span>
                  {tempoRimasto > 0 ? orologio(tempoRimasto) : 'Ultimo round'}
                </span>
              )}
            </div>
            <dl className="cruscotto-soldi">
              <div>
                <dt>Contanti</dt>
                <dd>
                  <Contanti valore={seat.cash} />
                </dd>
              </div>
              <div>
                <dt>Patrimonio</dt>
                <dd>{euro(netWorth(seat, content))}</dd>
              </div>
              {seat.debt > 0 && (
                <div>
                  <dt>Prestiti</dt>
                  <dd>{euro(seat.debt)}</dd>
                </div>
              )}
            </dl>
          </header>
          {!inPrimoPiano && (
            <nav className="strumenti" aria-label="Banca, attività e tabellone">
              {bancaAperta && (
                <button type="button" className="pulsante largo" onClick={() => setSopra('banca')}>
                  Banca
                </button>
              )}
              {attivitaAperte && (
                <button type="button" className="pulsante largo" onClick={() => setSopra('attivita')}>
                  Le mie attività
                </button>
              )}
              <button type="button" className="pulsante largo" onClick={() => setSopra('tabellone')}>
                Tabellone
              </button>
            </nav>
          )}
        </aside>

        <main className="colonna">
          {errore && (
            <p className="avviso" role="alert">
              {errore}
            </p>
          )}
          {corpo}
        </main>
      </div>
    </div>
  );
}

// ───────────────────────── Pezzi comuni ─────────────────────────

/** Conto alla rovescia: numero, parola e barra (mai solo il colore). */
export function Tempo({ scadenza, totale, trascorso }: { scadenza: number | null; totale: number; trascorso: number }) {
  if (scadenza === null) return null;
  const secondi = Math.max(0, Math.ceil((scadenza - trascorso) / 1000));
  const urgente = secondi <= Math.min(10, Math.ceil(totale / 3));
  return (
    <div className={urgente ? 'conto conto-urgente' : 'conto'} role="timer" aria-label="Tempo rimasto">
      <strong>{secondi}</strong>
      <span>{secondi === 0 ? 'tempo scaduto' : urgente ? 'ultimi secondi' : 'secondi'}</span>
      <div className="conto-barra">
        <div style={{ width: `${Math.min(100, (secondi / totale) * 100)}%` }} />
      </div>
    </div>
  );
}

/** Una domanda a quattro risposte. I pulsanti si attivano dopo un attimo, per evitare tocchi sbagliati. */
export function Domanda({ q, bloccata, onScelta }: { q: AskedQuestion; bloccata: boolean; onScelta: (i: number) => void }) {
  const [pronta, setPronta] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setPronta(q.id), TEMPI_UI.raffica);
    return () => clearTimeout(t);
  }, [q.id]);
  return (
    <div className={`domanda-blocco${cornice(q.difficulty)}`}>
      <EtichettaDifficolta d={q.difficulty} />
      <p className="domanda-testo">{q.text}</p>
      <div className="risposte">
        {q.options.map((opzione, i) => (
          <button
            key={i}
            type="button"
            className="pulsante largo risposta"
            disabled={bloccata || pronta !== q.id}
            onClick={() => onScelta(i)}
          >
            <span className="risposta-lettera">{LETTERE[i]}</span>
            <span>{opzione}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Com'è andata una risposta, quando la soluzione è pubblica. */
export function Verdetto({ q, a }: { q: AskedQuestion; a: Answer }) {
  if (q.correct === NASCOSTA) return null;
  return (
    <div className={a.correct ? 'esito-risposta giusta' : 'esito-risposta sbagliata'}>
      {a.correct && <Coriandoli />}
      <strong>
        <span aria-hidden="true">{a.correct ? '✓ ' : '✗ '}</span>
        {a.correct ? 'Risposta corretta' : a.choice === null ? 'Tempo scaduto' : 'Risposta sbagliata'}
      </strong>
      <p>
        Risposta giusta: <b>{q.options[q.correct]}</b>
      </p>
      {q.explanation && <p className="nota">{q.explanation}</p>}
    </div>
  );
}

function Righe({ righe }: { righe: RigaEsito[] }) {
  if (righe.length === 0) return null;
  return (
    <ul className="movimenti">
      {righe.map((r, i) => (
        <li key={i}>
          <div>
            <strong>{r.testo}</strong>
            {r.nota && <span className="nota">{r.nota}</span>}
          </div>
          {r.importo !== undefined && r.importo !== 0 && (
            <span className={r.importo < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(r.importo)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

function righeDelTurno(t: Tavolo, turn: TurnInfo | undefined): RigaEsito[] {
  const righe = (turn?.outcomes ?? []).map((o) => rigaEsito(o, t.stato, t.content, true)).filter((r) => r !== null);
  if (turn?.auto) righe.unshift({ testo: 'Tempo scaduto: il dado è partito da solo' });
  return righe;
}

function Aspetta({ testo = 'Aspetta gli altri.' }: { testo?: string }) {
  return <p className="attesa-testo">{testo}</p>;
}

/** I quattro numeri di un'attività, come sulla lavagna: servono per decidere quanto offrire. */
function NumeriAttivita({ tavolo, b }: { tavolo: Tavolo; b: Business }) {
  const f = businessFigures(tavolo.stato, tavolo.content, b);
  return (
    <dl className="numeri-attivita">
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
  );
}

/**
 * Mentre si aspetta gli altri: la classifica (solo nickname) e le proprie attività.
 * Così l'attesa non è uno schermo vuoto.
 */
function Intanto({ tavolo }: { tavolo: Tavolo }) {
  const { stato, content, seat } = tavolo;
  const classifica = ranking(stato, content);
  return (
    <section className="foglio intanto">
      <h2>Intanto</h2>
      <ol className="intanto-classifica">
        {classifica.map((r) => {
          const s = stato.seats.find((x) => x.id === r.seatId);
          return (
            <li key={r.seatId} className={r.seatId === seat.id ? 'io' : undefined}>
              <span className="intanto-posto">{r.position}°</span>
              {s && <Forma indice={s.color} size={20} />}
              <span className="intanto-nome">{r.seatId === seat.id ? `${r.name} (tu)` : r.name}</span>
              <span className="intanto-punti">{numero(r.total)} punti</span>
            </li>
          );
        })}
      </ol>
      {seat.businesses.length > 0 && (
        <>
          <h3>Le tue attività</h3>
          <ul className="intanto-attivita">
            {seat.businesses.map((id) => {
              const b = businessById(content, id);
              const f = businessFigures(stato, content, b);
              return (
                <li key={id}>
                  <span>{b.name}</span>
                  <span className={f.profit < 0 ? 'importo meno' : 'importo piu'}>
                    {euroConSegno(f.profit)} <small>a giro</small>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

// ───────────────────────── Le fasi del round ─────────────────────────

function Fase({ tavolo, pronti, attesi }: { tavolo: Tavolo; pronti: string[]; attesi: string[] }) {
  const { stato, seat } = tavolo;
  const turn = stato.turns[seat.id];
  const pronto = pronti.includes(seat.id);
  switch (stato.phase) {
    case 'lancio':
      return <Lancio tavolo={tavolo} pronto={pronto} quanti={pronti.length} su={Math.max(attesi.length, pronti.length)} />;
    case 'movimento':
      return turn ? <Movimento tavolo={tavolo} turn={turn} pronto={pronto} /> : <Aspetta />;
    case 'decisione':
      return <Decisione tavolo={tavolo} turn={turn} />;
    case 'asta':
      return <Asta tavolo={tavolo} />;
    case 'raffica':
      return <Raffica tavolo={tavolo} />;
    case 'riepilogo':
      return <Riepilogo tavolo={tavolo} turn={turn} pronto={pronto} />;
    default:
      return null;
  }
}

function Lancio({ tavolo, pronto, quanti, su }: { tavolo: Tavolo; pronto: boolean; quanti: number; su: number }) {
  const { stato, trascorso, occupato, manda } = tavolo;
  if (pronto)
    return (
      <>
        <section className="foglio centrato">
          <h2>Dado pronto!</h2>
          <p className="attesa-testo">
            Si parte quando tutti hanno tirato: <strong>{quanti}</strong> su <strong>{su}</strong>.
          </p>
          <Tempo scadenza={stato.turnDeadlineMs} totale={stato.rules.turnSeconds} trascorso={trascorso} />
        </section>
        <Intanto tavolo={tavolo} />
      </>
    );
  return (
    <section className="foglio centrato">
      <h2>Tocca a te</h2>
      <button type="button" className="pulsante primario largo gigante" disabled={occupato} onClick={() => manda({ type: 'PRONTO' })}>
        Tira il dado
      </button>
      <Tempo scadenza={stato.turnDeadlineMs} totale={stato.rules.turnSeconds} trascorso={trascorso} />
      <p className="nota">Allo scadere il dado parte da solo. Prima di tirare puoi passare dalla banca o cambiare i prezzi.</p>
    </section>
  );
}

function Movimento({ tavolo, turn, pronto }: { tavolo: Tavolo; turn: TurnInfo; pronto: boolean }) {
  const { content, occupato, manda } = tavolo;
  const [rotola, setRotola] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setRotola(false), TEMPI_UI.dado);
    return () => clearTimeout(t);
  }, []);
  const via = turn.outcomes.find((o) => o.type === 'via');
  return (
    <>
      <section className="foglio centrato">
        <div className="dado-riga">
          {turn.dice.map((d, i) => (
            <Dado key={i} valore={d} rotola={rotola} size={84} />
          ))}
        </div>
        {!rotola && (
          <p className="arrivo">
            Arrivi su: <strong>{nomeCasella(content, turn.to)}</strong>
          </p>
        )}
      </section>
      {!rotola && via && via.type === 'via' && (
        <section className="foglio">
          <h2>Sei passato dal Via</h2>
          <ContoVia tavolo={tavolo} conto={via.breakdown} />
          {pronto ? (
            <Aspetta />
          ) : (
            <button type="button" className="pulsante primario largo" disabled={occupato} onClick={() => manda({ type: 'PRONTO' })}>
              Ho letto
            </button>
          )}
        </section>
      )}
    </>
  );
}

/** Il conto economico del Via, come uno scontrino: una voce per riga, il totale in fondo. */
function ContoVia({ tavolo, conto }: { tavolo: Tavolo; conto: ViaBreakdown }) {
  const { content } = tavolo;
  return (
    <div className="scontrino">
      <div className="scontrino-riga">
        <span>Stipendio</span>
        <span className="importo piu">{euroConSegno(conto.salary)}</span>
      </div>
      {conto.lines.map((l) => (
        <div key={l.businessId} className="scontrino-blocco">
          <div className="scontrino-riga">
            <strong>{businessById(content, l.businessId).name}</strong>
            <span className={l.profit < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(l.profit)}</span>
          </div>
          <div className="scontrino-dettaglio">
            <span>
              Incasso: {numero(l.customers)} clienti × {euroPreciso(l.servicePrice)}
            </span>
            <span>{euro(l.revenue)}</span>
          </div>
          <div className="scontrino-dettaglio">
            <span>Costi variabili</span>
            <span>{euroConSegno(-l.variableCosts)}</span>
          </div>
          <div className="scontrino-dettaglio">
            <span>Costi fissi</span>
            <span>{euroConSegno(-l.fixedCosts)}</span>
          </div>
        </div>
      ))}
      {conto.lines.length === 0 && <p className="nota">Non hai ancora attività: per ora c'è solo lo stipendio.</p>}
      {conto.taxLines.map((s, i) => (
        <div key={i} className="scontrino-riga">
          <span>
            Tasse: {s.ratePct}% di {euro(s.base)}
          </span>
          <span className="importo meno">{euroConSegno(-s.tax)}</span>
        </div>
      ))}
      {conto.interest > 0 && (
        <div className="scontrino-riga">
          <span>
            Interessi: {conto.loanRatePct}% di {euro(conto.debt)}
          </span>
          <span className="importo meno">{euroConSegno(-conto.interest)}</span>
        </div>
      )}
      <div className="scontrino-riga scontrino-totale">
        <strong>Totale</strong>
        <span className={conto.net < 0 ? 'importo meno' : 'importo piu'}>{euroConSegno(conto.net)}</span>
      </div>
    </div>
  );
}

function Decisione({ tavolo, turn }: { tavolo: Tavolo; turn: TurnInfo | undefined }) {
  const { stato, content, seat, trascorso, occupato, manda } = tavolo;
  const p = turn?.pending ?? null;
  const tempo = <Tempo scadenza={stato.decisionDeadlineMs} totale={stato.rules.decisionSeconds} trascorso={trascorso} />;

  if (p && p.kind === 'domanda' && p.stage === 'domanda') {
    return (
      <section className="foglio">
        {/* Il disegno sta accanto al titolo: sopra, spingerebbe le risposte fuori dallo schermo */}
        <div className="titolo-carta">
          <Illustrazione id={p.source === 'imprevisto' ? 'imprevisto' : 'fornitore'} size={48} />
          <h2>{p.source === 'imprevisto' ? 'Imprevisto!' : 'Fornitore'}</h2>
        </div>
        <p className="nota">
          {p.source === 'imprevisto'
            ? `Risposta giusta: vinci ${euro(stato.rules.chanceBonus)}. Sbagliata o senza risposta: paghi ${euro(stato.rules.chanceMalus)}.`
            : `Risposta giusta: sconto del ${p.supplierPct}% sui costi variabili fino al prossimo Via.`}
        </p>
        {tempo}
        <Domanda q={p.question} bloccata={occupato} onScelta={(choice) => manda({ type: 'ANSWER', choice })} />
      </section>
    );
  }

  if (p && p.kind === 'acquisto' && p.stage === 'offerta') {
    const b = businessById(content, p.businessId);
    const mancano = b.price - seat.cash;
    return (
      <section className="foglio">
        <Illustrazione id={b.id} size={76} className="illustrazione-testa" />
        <h2>{b.name} è libera</h2>
        <p className="prezzo-grande">{euro(b.price)}</p>
        {tempo}
        {mancano > 0 && <p className="avviso neutro">Ti mancano {euro(mancano)}: puoi chiedere un prestito in banca.</p>}
        <button
          type="button"
          className="pulsante primario largo"
          disabled={occupato || mancano > 0}
          onClick={() => manda({ type: 'BUY_DECISION', buy: true })}
        >
          Compra
        </button>
        <button type="button" className="pulsante largo" disabled={occupato} onClick={() => manda({ type: 'BUY_DECISION', buy: false })}>
          Passa
        </button>
      </section>
    );
  }

  if (p && p.kind === 'acquisto' && p.stage === 'domanda' && p.question) {
    return (
      <section className="foglio">
        <h2>Vuoi lo sconto?</h2>
        <p className="nota">
          Risposta giusta: {businessById(content, p.businessId).name} con lo sconto del {stato.rules.purchaseDiscountPct}%.
        </p>
        {tempo}
        <Domanda q={p.question} bloccata={occupato} onScelta={(choice) => manda({ type: 'ANSWER', choice })} />
      </section>
    );
  }

  // Niente da decidere (o già deciso): che cosa è successo finora, e si aspetta.
  const allAsta = turn?.outcomes.some((o) => o.type === 'asta') ?? false;
  return (
    <>
    <section className="foglio">
      <h2>{turn ? `Sei su: ${nomeCasella(content, turn.to)}` : 'Decisioni in corso'}</h2>
      {p?.answer && p.question && p.question.correct !== NASCOSTA ? (
        <Verdetto q={p.question} a={p.answer} />
      ) : (
        p?.answer && <p className="avviso neutro">Risposta inviata: il risultato arriva a fine round.</p>
      )}
      <Righe righe={righeDelTurno(tavolo, turn)} />
      {allAsta && <p className="avviso neutro">È libera: tra poco va all'asta fra tutti i giocatori.</p>}
      <Aspetta testo="Gli altri stanno decidendo." />
      {tempo}
    </section>
    <Intanto tavolo={tavolo} />
    </>
  );
}

function Asta({ tavolo }: { tavolo: Tavolo }) {
  const { stato, content, seat, trascorso, occupato, manda } = tavolo;
  const asta = stato.auction;
  const [lotto, setLotto] = useState<string | null>(null);
  const [importo, setImporto] = useState(0);
  // La mia busta resta solo su questo telefono finché le buste non si aprono.
  const [consegnata, setConsegnata] = useState<{ nome: string; importo: number } | 'passo' | null>(null);
  if (!asta) return <Aspetta />;
  const tempo = <Tempo scadenza={asta.deadlineMs} totale={stato.rules.auctionSeconds} trascorso={trascorso} />;
  const limite = bidLimit(stato.rules, seat);

  if (asta.done.includes(seat.id))
    return (
      <>
        <section className="foglio centrato">
          <h2>{consegnata === 'passo' ? 'Non partecipi' : 'Busta consegnata'}</h2>
          {consegnata && consegnata !== 'passo' && (
            <p className="arrivo">
              {consegnata.nome}: <strong>{euro(consegnata.importo)}</strong>
            </p>
          )}
          <Aspetta testo="Le buste si aprono quando tutti hanno deciso." />
          {tempo}
        </section>
        <Intanto tavolo={tavolo} />
      </>
    );

  const scelto = asta.lots.find((l) => l.businessId === lotto);
  if (scelto) {
    const b = businessById(content, scelto.businessId);
    const passo = stato.rules.auctionStep;
    // L'offerta più alta possibile: a scalini interi sopra la base, entro il mio limite.
    const massimo = scelto.base + Math.floor((limite - scelto.base) / passo) * passo;
    const prestito = Math.max(0, importo - seat.cash);
    // Scorciatoie: sempre su uno scalino valido, mai oltre il massimo.
    const scalino = (n: number) => Math.min(massimo, Math.max(scelto.base, scelto.base + Math.floor((n - scelto.base) / passo) * passo));
    const rapidi = [
      { testo: 'Base', valore: scelto.base },
      { testo: '+500 €', valore: scalino(importo + 500) },
      { testo: '+1.000 €', valore: scalino(importo + 1000) },
      { testo: 'Listino', valore: scalino(b.price) },
    ];
    return (
      <section className="foglio">
        <Illustrazione id={b.id} size={76} className="illustrazione-testa" />
        <h2>La tua offerta per {b.name}</h2>
        {tempo}
        <NumeriAttivita tavolo={tavolo} b={b} />
        <Passo
          valore={importo}
          min={scelto.base}
          max={massimo}
          passo={passo}
          onCambia={setImporto}
          etichetta="Importo dell'offerta"
          mostra={(n) => euro(n)}
        />
        <div className="rapidi" role="group" aria-label="Offerte rapide">
          {rapidi.map((r) => (
            <button
              key={r.testo}
              type="button"
              className={r.valore === importo ? 'pulsante rapido scelto' : 'pulsante rapido'}
              disabled={r.valore === importo && r.testo !== 'Base'}
              aria-pressed={r.valore === importo}
              onClick={() => setImporto(r.valore)}
            >
              {r.testo}
            </button>
          ))}
        </div>
        <p className="nota">
          Base {euro(scelto.base)}, listino {euro(b.price)}. Puoi offrire fino a {euro(massimo)}.
        </p>
        {prestito > 0 && (
          <p className="avviso neutro">Se vinci, la banca ti presta quello che manca: su quel prestito paghi gli interessi.</p>
        )}
        <div className="azioni-fisse">
          <button
            type="button"
            className="pulsante primario largo"
            disabled={occupato}
            onClick={() => {
              setConsegnata({ nome: b.name, importo });
              manda({ type: 'BID', businessId: scelto.businessId, amount: importo });
            }}
          >
            Consegna la busta: {euro(importo)}
          </button>
          <button type="button" className="pulsante largo" onClick={() => setLotto(null)}>
            Scegli un'altra attività
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="foglio">
      <div className="titolo-carta">
        <Illustrazione id="asta" size={48} />
        <h2>Asta in busta chiusa</h2>
      </div>
      <p className="nota">Una sola offerta segreta, su una sola attività. Vince la più alta; a parità, chi l'ha consegnata prima.</p>
      {tempo}
      <ul className="elenco-nomi">
        {asta.lots.map((l) => {
          const b = businessById(content, l.businessId);
          const posso = limite >= l.base;
          const f = businessFigures(stato, content, b);
          return (
            <li key={l.businessId}>
              <button
                type="button"
                className="pulsante largo lotto"
                disabled={!posso}
                onClick={() => {
                  setImporto(l.base);
                  setLotto(l.businessId);
                }}
              >
                <Illustrazione id={b.id} size={56} />
                <span className="lotto-testo">
                  <strong>{b.name}</strong>
                  <span>{posso ? `Base ${euro(l.base)}` : `Base ${euro(l.base)}: troppo per te`}</span>
                  <span>
                    {numero(f.customers)} clienti × {euroPreciso(f.servicePrice)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="azioni-fisse">
        <button
          type="button"
          className="pulsante largo"
          disabled={occupato}
          onClick={() => {
            setConsegnata('passo');
            manda({ type: 'AUCTION_PASS' });
          }}
        >
          Non partecipo
        </button>
      </div>
    </section>
  );
}

function Raffica({ tavolo }: { tavolo: Tavolo }) {
  const { stato, content, seat, trascorso, occupato, manda } = tavolo;
  const asta = stato.auction;
  const mio = asta?.lots.find((l) => l.quiz?.seatId === seat.id);
  if (!asta || !mio?.quiz)
    return (
      <>
        <section className="foglio">
          <h2>Buste aperte</h2>
          {asta && <EsitoBuste tavolo={tavolo} />}
          <Aspetta testo="Chi ha vinto risponde al quiz a raffica per abbassare il prezzo." />
          {asta && <Tempo scadenza={asta.deadlineMs} totale={stato.rules.rapidSeconds} trascorso={trascorso} />}
        </section>
        <Intanto tavolo={tavolo} />
      </>
    );
  const quiz = mio.quiz;
  const b = businessById(content, mio.businessId);
  const segno = quiz.pct > 0 ? '+' : '';
  return (
    <section className="foglio">
      <Illustrazione id={b.id} size={76} className="illustrazione-testa" />
      <h2>Hai vinto: {b.name}</h2>
      <p className="nota">
        Ogni risposta giusta abbassa il prezzo del {stato.rules.rapidStepPct}%, ogni sbagliata lo alza del {stato.rules.rapidStepPct}%.
      </p>
      <dl className="raffica-conto">
        <div>
          <dt>Offerta</dt>
          <dd>{euro(mio.amount)}</dd>
        </div>
        <div>
          <dt>Prezzo adesso</dt>
          <dd>
            {euro(rapidPrice(mio.amount, quiz.pct))} <small>({segno}{quiz.pct}%)</small>
          </dd>
        </div>
      </dl>
      <Tempo scadenza={asta.deadlineMs} totale={stato.rules.rapidSeconds} trascorso={trascorso} />
      {quiz.question && !quiz.done ? (
        <Domanda q={quiz.question} bloccata={occupato} onScelta={(choice) => manda({ type: 'RAPID_ANSWER', choice })} />
      ) : (
        <Aspetta testo="Quiz finito." />
      )}
    </section>
  );
}

/** Subito dopo l'apertura delle buste: chi ha vinto ogni lotto, e la mia offerta se ne ho fatta una. */
function EsitoBuste({ tavolo }: { tavolo: Tavolo }) {
  const { stato, content, seat } = tavolo;
  const lotti = stato.auction?.lots ?? [];
  return (
    <ul className="movimenti">
      {lotti.map((l) => {
        const b = businessById(content, l.businessId);
        const vincitore = l.leader ? stato.seats.find((x) => x.id === l.leader) : undefined;
        const mia = l.bids.find((x) => x.seatId === seat.id);
        const pari = mia && vincitore && vincitore.id !== seat.id && mia.amount === l.amount;
        return (
          <li key={l.businessId}>
            <div>
              <strong>{b.name}</strong>
              <span className="nota">
                {vincitore
                  ? vincitore.id === seat.id
                    ? `Hai vinto tu, con ${euro(l.amount)}.`
                    : `Vince ${vincitore.name} con ${euro(l.amount)}.`
                  : 'Nessuna offerta: resta libera.'}
                {mia && vincitore?.id !== seat.id && ` La tua offerta: ${euro(mia.amount)}.`}
                {pari && ' Stessa cifra: vince chi ha consegnato prima.'}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Riepilogo({ tavolo, turn, pronto }: { tavolo: Tavolo; turn: TurnInfo | undefined; pronto: boolean }) {
  const { stato, content, seat, occupato, manda } = tavolo;
  const p = turn?.pending;
  const righe = righeDelTurno(tavolo, turn);
  // Dell'asta mi interessa quello che ho comprato io (il resto è sulla lavagna).
  for (const lot of stato.auction?.lots ?? []) {
    if (lot.result && lot.result.winner !== seat.id && lot.bids.some((x) => x.seatId === seat.id)) {
      // Ho fatto un'offerta ma non ho vinto: a buste aperte si vede chi l'ha presa e a quanto.
      const vincitore = stato.seats.find((x) => x.id === lot.result!.winner);
      righe.push({
        testo: `Asta persa: ${businessById(content, lot.businessId).name}`,
        nota: vincitore ? `L'ha presa ${vincitore.name} offrendo ${euro(lot.result.bid)}.` : undefined,
      });
    }
    if (lot.result?.winner !== seat.id) continue;
    const solo = { ...stato, auction: { ...stato.auction!, lots: [lot] } };
    righe.push(...righeAsta(solo, content).map((r) => ({ ...r, testo: r.testo.replace(`${seat.name} compra`, 'Hai comprato') })));
  }
  return (
    <>
    <section className="foglio">
      <h2>Il tuo round</h2>
      {p?.answer && p.question && <Verdetto q={p.question} a={p.answer} />}
      <Righe righe={righe} />
      {righe.length === 0 && !p?.answer && <p className="nota">Nessun movimento di contanti in questo round.</p>}
      {pronto ? (
        <Aspetta testo="Sta per iniziare il prossimo round." />
      ) : (
        <button type="button" className="pulsante primario largo" disabled={occupato} onClick={() => manda({ type: 'PRONTO' })}>
          Avanti
        </button>
      )}
    </section>
    {pronto && <Intanto tavolo={tavolo} />}
    </>
  );
}

function Fine({ tavolo, codice }: { tavolo: Tavolo; codice: string }) {
  const { stato, content, seat } = tavolo;
  const classifica = ranking(stato, content);
  const mia = classifica.find((r) => r.seatId === seat.id);
  const risultato = useMioRisultato(codice);
  return (
    <>
      <section className="foglio centrato">
        <p className="etichetta">Partita finita</p>
        {mia && (
          <>
            <p className="posto-finale">
              {numero(mia.total)} <small>punti</small>
            </p>
            <p className="arrivo">
              {mia.position}° posto su {classifica.length}
            </p>
          </>
        )}
      </section>
      {mia && (
        <section className="foglio">
          <h2>Come si calcola</h2>
          <div className="scontrino">
            <div className="scontrino-riga">
              <span>Patrimonio netto</span>
              <span>{euro(mia.netWorth)}</span>
            </div>
            <div className="scontrino-riga">
              <span>Punti patrimonio</span>
              <span>{numero(mia.wealthPoints)}</span>
            </div>
            <div className="scontrino-riga">
              <span>
                Risposte corrette: {mia.correct} su {mia.asked}
              </span>
              <span>{numero(mia.answerPoints)}</span>
            </div>
            <div className="scontrino-riga scontrino-totale">
              <strong>Punteggio</strong>
              <span>{numero(mia.total)}</span>
            </div>
          </div>
          <p className="nota">La classifica completa è sulla lavagna.</p>
        </section>
      )}
      {risultato && <Commento risultato={risultato} />}
      <button type="button" className="pulsante largo" onClick={() => vai('/')}>
        Torna all'inizio
      </button>
    </>
  );
}
