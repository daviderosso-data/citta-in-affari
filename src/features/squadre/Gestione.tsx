// La gestione delle proprie attività, prima del lancio: prezzo dei servizi e investimenti.
// È un dialogo sopra il tabellone, aperto dal pulsante "Gestione" in alto.

import { useEffect, useState } from 'react';
import { businessById, businessFigures, investmentCost, priceSensitivityPct, servicePriceAt, shopOf } from '../../game';
import type { BusinessFigures, Content, GameState, InvestPending, Investment, SeatState } from '../../game';
import { euro, euroPreciso, numero } from '../../lib/formato';
import { Personaggio } from '../../ui/identita';
import { effettiInvestimento, etichettaPrezzo } from './testi';
import type { Azione } from './usePartitaLocale';
import { Illustrazione } from '../../ui/Illustrazione';

const LETTERE = ['A', 'B', 'C', 'D'];

/** I pulsanti si attivano dopo un attimo, per non prendere un tocco destinato alla schermata di prima. */
function useAttesaTocco(chiave: string, ms = 500): boolean {
  const [pronta, setPronta] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setPronta(chiave), ms);
    return () => clearTimeout(t);
  }, [chiave, ms]);
  return pronta === chiave;
}

export function DialogoGestione({
  state,
  content,
  seat,
  secondi,
  dispatch,
  onChiudi,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  /** Secondi rimasti: per rispondere alla domanda, oppure prima che i dadi partano da soli. */
  secondi: number | null;
  dispatch: (a: Azione) => void;
  onChiudi: () => void;
}) {
  const inCorso: InvestPending | undefined = state.investing[seat.id];
  // L'esito dell'investimento si mostra una volta sola, subito dopo la risposta.
  const [esitoVisto, setEsitoVisto] = useState(() => inCorso !== undefined && inCorso.answer !== null);
  const [indice, setIndice] = useState(0);
  // Una cosa alla volta: prima il prezzo, poi (se si vuole) gli investimenti.
  const [scheda, setScheda] = useState<'prezzo' | 'investimenti'>('prezzo');

  if (inCorso && inCorso.answer === null) {
    return <Domanda state={state} content={content} seat={seat} inCorso={inCorso} secondi={secondi} dispatch={dispatch} />;
  }
  if (inCorso && !esitoVisto) {
    return <Esito state={state} content={content} inCorso={inCorso} onContinua={() => setEsitoVisto(true)} />;
  }

  const { ownerPricing, investments } = state.rules.features;
  const vista = !ownerPricing ? 'investimenti' : !investments ? 'prezzo' : scheda;
  const attivita = seat.businesses.map((id) => businessById(content, id));
  const b = attivita[Math.min(indice, attivita.length - 1)];
  if (!b) return null;

  return (
    <div className="velo">
      <div className="dialogo gestione">
        <header className="gestione-testa">
          <div className="gestione-titolo">
            <Personaggio indice={seat.color} size={40} />
            <h2>Gestione</h2>
          </div>
          <div className="gestione-attivita" role="group" aria-label="Scegli l'attività">
            <button
              type="button"
              className="pulsante tondo"
              disabled={attivita.length < 2}
              onClick={() => setIndice((i) => (Math.min(i, attivita.length - 1) + attivita.length - 1) % attivita.length)}
              aria-label="Attività precedente"
            >
              ‹
            </button>
            <div className="gestione-nome">
              <strong>{b.name}</strong>
              <span className="etichetta">
                Attività {Math.min(indice, attivita.length - 1) + 1} di {attivita.length}
              </span>
            </div>
            <button
              type="button"
              className="pulsante tondo"
              disabled={attivita.length < 2}
              onClick={() => setIndice((i) => (Math.min(i, attivita.length - 1) + 1) % attivita.length)}
              aria-label="Attività successiva"
            >
              ›
            </button>
          </div>
          <div className="gestione-cifra">
            <span className="etichetta">Contanti</span>
            <strong>{euro(seat.cash)}</strong>
          </div>
          {secondi !== null && (
            <div className={secondi <= 10 ? 'gestione-cifra gestione-urgente' : 'gestione-cifra'} role="timer">
              <span className="etichetta">{secondi <= 10 ? 'Ultimi secondi' : 'Poi partono i dadi'}</span>
              <strong>{secondi} s</strong>
            </div>
          )}
        </header>

        {ownerPricing && investments && (
          <div className="gestione-schede" role="tablist" aria-label="Che cosa cambiare">
            <button
              type="button"
              role="tab"
              aria-selected={vista === 'prezzo'}
              className={vista === 'prezzo' ? 'pulsante gestione-scheda scelta' : 'pulsante gestione-scheda'}
              onClick={() => setScheda('prezzo')}
            >
              Prezzo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={vista === 'investimenti'}
              className={vista === 'investimenti' ? 'pulsante gestione-scheda scelta' : 'pulsante gestione-scheda'}
              onClick={() => setScheda('investimenti')}
            >
              Investimenti
            </button>
          </div>
        )}

        <div className="gestione-corpo">
          {vista === 'prezzo' && (
            <Prezzo key={b.id} state={state} content={content} seat={seat} businessId={b.id} dispatch={dispatch} />
          )}
          {vista === 'investimenti' && (
            <Investimenti key={`inv/${b.id}`} state={state} content={content} seat={seat} businessId={b.id} dispatch={dispatch} />
          )}
        </div>

        <div className="gestione-azioni">
          <p className="suggerimento">Le scelte valgono dal prossimo passaggio dal Via.</p>
          <button type="button" className="pulsante secondario grande" onClick={onChiudi}>
            Torna al tabellone
          </button>
        </div>
      </div>
    </div>
  );
}

// ───────────────────────── Prezzo ─────────────────────────

function Prezzo({
  state,
  content,
  seat,
  businessId,
  dispatch,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  businessId: string;
  dispatch: (a: Azione) => void;
}) {
  const b = businessById(content, businessId);
  const shop = shopOf(state, businessId);
  const [scelto, setScelto] = useState(shop.priceLevel);
  const { priceLevels, priceStepPct } = state.rules;
  const livelli: number[] = [];
  for (let l = -priceLevels; l <= priceLevels; l++) livelli.push(l);

  const numeri = (livello: number): BusinessFigures => businessFigures(state, content, b, seat.supplierDiscountPct, livello);
  const adesso = numeri(shop.priceLevel);
  const nuovo = numeri(scelto);
  const cambia = scelto !== shop.priceLevel;
  const sensibilita = priceSensitivityPct(state.rules, shop);

  const righe: Array<[string, string, string]> = [
    ['Prezzo per cliente', euroPreciso(adesso.servicePrice), euroPreciso(nuovo.servicePrice)],
    ['Clienti a giro', numero(adesso.customers), numero(nuovo.customers)],
    ['Incasso', euro(adesso.revenue), euro(nuovo.revenue)],
    ['Costi', euro(adesso.variableCosts + adesso.fixedCosts), euro(nuovo.variableCosts + nuovo.fixedCosts)],
    ['Utile a giro', euro(adesso.profit), euro(nuovo.profit)],
  ];

  return (
    <section className="gestione-prezzo">
      <div className="gestione-livelli" role="group" aria-label="Scegli il prezzo">
        {livelli.map((l) => (
          <button
            key={l}
            type="button"
            className={l === scelto ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
            aria-pressed={l === scelto}
            onClick={() => setScelto(l)}
          >
            <span className="gestione-livello">{l === 0 ? 'Listino' : etichettaPrezzo(l * priceStepPct)}</span>
            <span className="gestione-livello-prezzo">{euroPreciso(servicePriceAt(state.rules, b, l))}</span>
            <span className="gestione-in-uso">{l === shop.priceLevel ? 'in uso' : ' '}</span>
          </button>
        ))}
      </div>
      <table className="gestione-confronto">
        <thead>
          <tr>
            <th className="sinistra">Previsione</th>
            <th>Adesso</th>
            <th>{cambia ? 'Nuovo prezzo' : ''}</th>
          </tr>
        </thead>
        <tbody>
          {righe.map(([nome, prima, dopo]) => (
            <tr key={nome}>
              <td className="sinistra">{nome}</td>
              <td>{prima}</td>
              <td className="gestione-nuovo">{cambia ? dopo : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gestione-regola">
        Qualità: <strong>{shop.quality > 0 ? `+${shop.quality}` : shop.quality}</strong>. Ogni 10% di prezzo in più fa
        perdere il <strong>{sensibilita}%</strong> dei clienti; ogni 10% in meno ne porta altrettanti.
      </p>
      <button
        type="button"
        className="pulsante primario"
        disabled={!cambia}
        onClick={() => dispatch({ type: 'SET_PRICE', seatId: seat.id, businessId, level: scelto })}
      >
        {cambia ? `Applica il prezzo: ${euroPreciso(nuovo.servicePrice)}` : 'Toccate un prezzo per provarlo'}
      </button>
    </section>
  );
}

// ───────────────────────── Investimenti ─────────────────────────

function Investimenti({
  state,
  content,
  seat,
  businessId,
  dispatch,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  businessId: string;
  dispatch: (a: Azione) => void;
}) {
  const b = businessById(content, businessId);
  const fatti = shopOf(state, businessId).investments;
  const giaInvestito = state.investing[seat.id] !== undefined;
  const [sceltoId, setSceltoId] = useState<string | null>(null);
  const scelto = content.investments.find((i) => i.id === sceltoId) ?? null;
  const costo = (i: Investment) => investmentCost(state.rules, b, i);
  const mancano = scelto ? costo(scelto) - seat.cash : 0;

  let nota: string;
  if (giaInvestito) nota = 'Avete già investito in questo turno: il prossimo investimento al turno dopo.';
  else if (!scelto) nota = 'Toccate un investimento per leggere che cosa fa.';
  else if (mancano > 0) nota = `${scelto.text} Mancano ${euro(mancano)}: prima passate dalla banca.`;
  else nota = scelto.text;

  return (
    <section className="gestione-investimenti">
      <p className="gestione-regola">Un investimento per turno. Poi arriva una domanda: risposta giusta, effetto pieno; sbagliata, metà.</p>
      <div className="gestione-carte">
        {content.investments.map((inv) => {
          const fatto = fatti.find((x) => x.id === inv.id);
          return (
            <button
              key={inv.id}
              type="button"
              className={inv.id === sceltoId ? 'pulsante scelta scelta-attiva gestione-carta' : 'pulsante scelta gestione-carta'}
              aria-pressed={inv.id === sceltoId}
              disabled={giaInvestito || fatto !== undefined}
              onClick={() => setSceltoId(inv.id)}
            >
              <Illustrazione id={`inv-${inv.id}`} size={52} />
              <span className="gestione-carta-testo">
                <span className="gestione-carta-nome">{inv.name}</span>
                <span className="gestione-carta-effetti">{effettiInvestimento(inv).join(', ')}</span>
              </span>
              <span className="gestione-carta-costo">
                {fatto ? (fatto.full ? 'Fatto ✓' : 'Fatto a metà') : euro(costo(inv))}
              </span>
            </button>
          );
        })}
      </div>
      <p className="gestione-nota">{nota}</p>
      <button
        type="button"
        className="pulsante primario"
        disabled={!scelto || giaInvestito || mancano > 0}
        onClick={() => scelto && dispatch({ type: 'INVEST', seatId: seat.id, businessId, investmentId: scelto.id })}
      >
        {giaInvestito
          ? 'Investimento del turno già fatto'
          : scelto
            ? `Investi ${euro(costo(scelto))} e rispondi alla domanda`
            : 'Scegliete un investimento'}
      </button>
    </section>
  );
}

// ───────────────────────── Domanda ed esito dell'investimento ─────────────────────────

function Domanda({
  state,
  content,
  seat,
  inCorso,
  secondi,
  dispatch,
}: {
  state: GameState;
  content: Content;
  seat: SeatState;
  inCorso: InvestPending;
  secondi: number | null;
  dispatch: (a: Azione) => void;
}) {
  const pronto = useAttesaTocco(inCorso.question.id, 700);
  const b = businessById(content, inCorso.businessId);
  const inv = content.investments.find((i) => i.id === inCorso.investmentId);
  const urgente = secondi !== null && secondi <= 10;
  return (
    <div className="velo">
      <div className="dialogo gestione gestione-domanda">
        <header className="gestione-testa">
          <div className="gestione-titolo">
            <Personaggio indice={seat.color} size={40} />
            <h2>
              {inv?.name}: {b.name}
            </h2>
          </div>
          {secondi !== null && (
            <div className={urgente ? 'gestione-cifra gestione-urgente' : 'gestione-cifra'} role="timer" aria-label="Tempo per rispondere">
              <span className="etichetta">{urgente ? 'Ultimi secondi' : 'Tempo per rispondere'}</span>
              <strong>{secondi} s</strong>
            </div>
          )}
        </header>
        {/* Attenzione: qui non va scritto nessun numero calcolato, perché può essere la risposta. */}
        <p className="domanda-premessa">
          Avete pagato {euro(inCorso.cost)}. Risposta giusta: effetto pieno. Risposta sbagliata o tempo scaduto: effetto
          {state.rules.investWrongPct === 50 ? ' dimezzato' : ` al ${state.rules.investWrongPct}%`}.
        </p>
        <h3 className="domanda-testo">{inCorso.question.text}</h3>
        <div className="opzioni">
          {inCorso.question.options.map((opzione, i) => (
            <button
              key={i}
              type="button"
              className="pulsante opzione"
              disabled={!pronto}
              onClick={() => dispatch({ type: 'INVEST_ANSWER', seatId: seat.id, choice: i })}
            >
              <span className="opzione-lettera">{LETTERE[i]}</span>
              <span>{opzione}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Esito({
  state,
  content,
  inCorso,
  onContinua,
}: {
  state: GameState;
  content: Content;
  inCorso: InvestPending;
  onContinua: () => void;
}) {
  const pronto = useAttesaTocco(`esito/${inCorso.question.id}`, 700);
  const b = businessById(content, inCorso.businessId);
  const inv = content.investments.find((i) => i.id === inCorso.investmentId);
  const risposta = inCorso.answer;
  if (!risposta || !inv) return null;
  const quota = risposta.correct ? 100 : state.rules.investWrongPct;
  const effetti = effettiInvestimento(inv, quota);
  return (
    <div className="velo">
      <div className="dialogo gestione gestione-domanda">
        <div className={risposta.correct ? 'verdetto verdetto-giusto' : 'verdetto verdetto-sbagliato'}>
          <div className="verdetto-titolo">
            <span className="verdetto-segno" aria-hidden="true">
              {risposta.correct ? '✓' : '✗'}
            </span>
            <span>
              {risposta.correct ? 'Risposta corretta' : risposta.choice === null ? 'Tempo scaduto' : 'Risposta sbagliata'}
            </span>
          </div>
          <p className="verdetto-giusta">
            Risposta giusta: <strong>{inCorso.question.options[inCorso.question.correct]}</strong>
          </p>
          <p className="verdetto-spiegazione">{inCorso.question.explanation}</p>
        </div>
        <div className="gestione-esito">
          <span className="etichetta">
            {inv.name} su {b.name}: {risposta.correct ? 'effetto pieno' : 'effetto ridotto'}
          </span>
          <strong>{effetti.length > 0 ? effetti.join(', ') : 'Nessun effetto'}</strong>
        </div>
        <div className="gestione-azioni">
          <p className="suggerimento">L'effetto vale dal prossimo passaggio dal Via.</p>
          <button type="button" className="pulsante primario grande" disabled={!pronto} onClick={onContinua}>
            Continua
          </button>
        </div>
      </div>
    </div>
  );
}
