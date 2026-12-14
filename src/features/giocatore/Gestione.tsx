// Banca e gestione delle proprie attività sul telefono: prestiti, prezzi, investimenti.
// In Individuale la gestione non ferma il round: si può fare mentre gli altri giocano.

import { useState } from 'react';
import { borrowable, businessById, businessFigures, effectiveLoanPct, investmentCost, priceSensitivityPct, servicePriceAt, shopOf } from '../../game';
import type { Business, InvestPending, Investment } from '../../game';
import { euro, euroPreciso, numero } from '../../lib/formato';
import { Passo } from '../../ui/Passo';
import { effettiInvestimento, etichettaPrezzo } from '../squadre/testi';
import { Domanda, Tempo, Verdetto, type Tavolo } from './Gioco';
import { Illustrazione } from '../../ui/Illustrazione';
import { importoBanca, SceltaBanca, testoConferma, useSportello } from '../../ui/Sportello';

// ───────────────────────── Banca ─────────────────────────

export function Banca({ tavolo, onChiudi }: { tavolo: Tavolo; onChiudi: () => void }) {
  const { stato, content, seat, occupato, manda } = tavolo;
  const [operazione, setOperazione, quanto, setQuanto] = useSportello();
  const taglio = stato.rules.loanStep;
  const importo = importoBanca(operazione, quanto);

  return (
    <section className="foglio">
      <div className="titolo-carta">
        <Illustrazione id="banca" size={48} />
        <h2>Banca</h2>
      </div>
      <p className="nota">Prestiti da restituire: {euro(seat.debt)}</p>
      <SceltaBanca
        taglio={taglio}
        massimoPrestito={borrowable(stato.rules, seat)}
        massimoRimborso={Math.floor(Math.min(seat.debt, seat.cash) / taglio) * taglio}
        tetto={stato.rules.loanMax}
        tassoPct={effectiveLoanPct(stato, content)}
        operazione={operazione}
        onOperazione={setOperazione}
        quanto={quanto}
        onQuanto={setQuanto}
      />
      <button
        type="button"
        className="pulsante primario largo"
        disabled={occupato || importo === 0}
        onClick={() => {
          manda({ type: 'BANK', amount: importo });
          setOperazione(null);
          setQuanto(0);
        }}
      >
        {testoConferma(operazione, quanto)}
      </button>
      <button type="button" className="pulsante largo" onClick={onChiudi}>
        Esci dalla banca
      </button>
    </section>
  );
}

// ───────────────────────── Le mie attività ─────────────────────────

export function Attivita({ tavolo, onChiudi }: { tavolo: Tavolo; onChiudi: () => void }) {
  const { content, seat } = tavolo;
  const [aperta, setAperta] = useState<string | null>(seat.businesses.length === 1 ? seat.businesses[0] : null);
  const b = aperta && seat.businesses.includes(aperta) ? businessById(content, aperta) : null;

  if (b)
    return (
      <>
        <Scheda tavolo={tavolo} b={b} />
        <button type="button" className="pulsante largo" onClick={() => (seat.businesses.length > 1 ? setAperta(null) : onChiudi())}>
          {seat.businesses.length > 1 ? 'Altre attività' : 'Torna al gioco'}
        </button>
        {seat.businesses.length > 1 && (
          <button type="button" className="pulsante largo" onClick={onChiudi}>
            Torna al gioco
          </button>
        )}
      </>
    );

  return (
    <section className="foglio">
      <h2>Le mie attività</h2>
      <ul className="elenco-nomi">
        {seat.businesses.map((id) => {
          const attivita = businessById(content, id);
          const f = businessFigures(tavolo.stato, content, attivita, seat.supplierDiscountPct);
          return (
            <li key={id}>
              <button type="button" className="pulsante largo lotto" onClick={() => setAperta(id)}>
                <Illustrazione id={attivita.id} size={56} />
                <span className="lotto-testo">
                  <strong>{attivita.name}</strong>
                  <span>Utile previsto a giro: {euro(f.profit)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="pulsante largo" onClick={onChiudi}>
        Torna al gioco
      </button>
    </section>
  );
}

function Scheda({ tavolo, b }: { tavolo: Tavolo; b: Business }) {
  const { stato } = tavolo;
  const { ownerPricing, investments } = stato.rules.features;
  return (
    <>
      {ownerPricing && <Prezzo key={`prezzo/${b.id}`} tavolo={tavolo} b={b} />}
      {investments && <Investimenti key={`inv/${b.id}`} tavolo={tavolo} b={b} />}
    </>
  );
}

function Prezzo({ tavolo, b }: { tavolo: Tavolo; b: Business }) {
  const { stato, content, seat, occupato, manda } = tavolo;
  const shop = shopOf(stato, b.id);
  const [scelto, setScelto] = useState(shop.priceLevel);
  const { priceLevels, priceStepPct } = stato.rules;
  const numeri = (livello: number) => businessFigures(stato, content, b, seat.supplierDiscountPct, livello);
  const adesso = numeri(shop.priceLevel);
  const nuovo = numeri(scelto);
  const cambia = scelto !== shop.priceLevel;
  const sensibilita = priceSensitivityPct(stato.rules, shop);

  const righe: Array<[string, string, string]> = [
    ['Prezzo', euroPreciso(adesso.servicePrice), euroPreciso(nuovo.servicePrice)],
    ['Clienti', numero(adesso.customers), numero(nuovo.customers)],
    ['Incasso', euro(adesso.revenue), euro(nuovo.revenue)],
    ['Costi', euro(adesso.variableCosts + adesso.fixedCosts), euro(nuovo.variableCosts + nuovo.fixedCosts)],
    ['Utile a giro', euro(adesso.profit), euro(nuovo.profit)],
  ];

  return (
    <section className="foglio">
      <h2>{b.name}: prezzo</h2>
      <Passo
        valore={scelto}
        min={-priceLevels}
        max={priceLevels}
        onCambia={setScelto}
        etichetta="Prezzo per cliente"
        mostra={(l) => (
          <>
            {euroPreciso(servicePriceAt(stato.rules, b, l))} <small>{l === 0 ? 'listino' : etichettaPrezzo(l * priceStepPct)}</small>
          </>
        )}
      />
      <table className="previsione">
        <thead>
          <tr>
            <th>Previsione</th>
            <th>Adesso</th>
            <th>{cambia ? 'Nuovo prezzo' : 'Uguale'}</th>
          </tr>
        </thead>
        <tbody>
          {righe.map(([nome, a, n]) => (
            <tr key={nome}>
              <th>{nome}</th>
              <td>{a}</td>
              <td>{cambia ? n : '='}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="nota">
        A ogni scalino di prezzo in più perdi il {sensibilita}% dei clienti; a ogni scalino in meno ne guadagni altrettanti.
      </p>
      <button
        type="button"
        className="pulsante primario largo"
        disabled={occupato || !cambia}
        onClick={() => manda({ type: 'SET_PRICE', businessId: b.id, level: scelto })}
      >
        {cambia ? 'Usa questo prezzo' : 'Prezzo in uso'}
      </button>
    </section>
  );
}

function Investimenti({ tavolo, b }: { tavolo: Tavolo; b: Business }) {
  const { stato, content, seat, occupato, manda } = tavolo;
  const fatti = shopOf(stato, b.id).investments;
  const giaInvestito = stato.investing[seat.id] !== undefined;
  const [sceltoId, setSceltoId] = useState<string | null>(null);
  const scelto = content.investments.find((i) => i.id === sceltoId) ?? null;
  const costo = (i: Investment) => investmentCost(stato.rules, b, i);

  if (scelto) {
    const mancano = costo(scelto) - seat.cash;
    return (
      <section className="foglio">
        <h2>{scelto.name}</h2>
        <p>{scelto.text}</p>
        <p className="effetti">
          {effettiInvestimento(scelto).join(', ')}
        </p>
        <p className="prezzo-grande">{euro(costo(scelto))}</p>
        <p className="nota">Paghi subito, poi arriva una domanda. Risposta giusta: effetto pieno. Sbagliata: effetto ridotto.</p>
        {mancano > 0 && <p className="avviso neutro">Ti mancano {euro(mancano)}: prima passa dalla banca.</p>}
        <button
          type="button"
          className="pulsante primario largo"
          disabled={occupato || mancano > 0}
          onClick={() => {
            manda({ type: 'INVEST', businessId: b.id, investmentId: scelto.id });
            setSceltoId(null);
          }}
        >
          Investi
        </button>
        <button type="button" className="pulsante largo" onClick={() => setSceltoId(null)}>
          Indietro
        </button>
      </section>
    );
  }

  // L'investimento appena fatto su questa attività: com'è andata la domanda.
  const appenaFatto = stato.investing[seat.id];
  const esito = appenaFatto && appenaFatto.businessId === b.id && appenaFatto.answer ? appenaFatto : null;

  return (
    <section className="foglio">
      <h2>{b.name}: investimenti</h2>
      {esito && esito.answer && (
        <>
          <Verdetto q={esito.question} a={esito.answer} />
          <p className="avviso neutro">
            {content.investments.find((i) => i.id === esito.investmentId)?.name}:{' '}
            {esito.answer.correct ? 'effetto pieno.' : 'effetto ridotto.'}
          </p>
        </>
      )}
      <p className="nota">
        {giaInvestito ? 'Hai già investito in questo round: il prossimo al round dopo.' : 'Uno per round. Poi una domanda: risposta giusta, effetto pieno; sbagliata, metà.'}
      </p>
      <ul className="elenco-nomi">
        {content.investments.map((inv) => {
          const fatto = fatti.find((x) => x.id === inv.id);
          return (
            <li key={inv.id}>
              <button
                type="button"
                className="pulsante largo lotto"
                disabled={giaInvestito || fatto !== undefined}
                onClick={() => setSceltoId(inv.id)}
              >
                <Illustrazione id={`inv-${inv.id}`} size={56} />
                <span className="lotto-testo">
                  <strong>
                    {inv.name}
                  </strong>
                  <span>{fatto ? (fatto.full ? 'Già fatto: effetto pieno' : 'Già fatto: effetto ridotto') : euro(costo(inv))}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** La domanda che segue un investimento: passa davanti a tutto finché non scade. */
export function DomandaInvestimento({ tavolo, inCorso }: { tavolo: Tavolo; inCorso: InvestPending }) {
  const { stato, content, trascorso, occupato, manda } = tavolo;
  const b = businessById(content, inCorso.businessId);
  const inv = content.investments.find((i) => i.id === inCorso.investmentId);
  return (
    <section className="foglio">
      <h2>
        {inv?.name}: {b.name}
      </h2>
      {/* Attenzione: qui non va scritto nessun numero calcolato, perché può essere la risposta. */}
      <p className="nota">
        Hai pagato {euro(inCorso.cost)}. Risposta giusta: effetto pieno. Sbagliata o tempo scaduto: effetto
        {stato.rules.investWrongPct === 50 ? ' dimezzato' : ` al ${stato.rules.investWrongPct}%`}.
      </p>
      <Tempo scadenza={inCorso.deadlineMs} totale={stato.rules.decisionSeconds} trascorso={trascorso} />
      <Domanda q={inCorso.question} bloccata={occupato} onScelta={(choice) => manda({ type: 'INVEST_ANSWER', choice })} />
    </section>
  );
}
