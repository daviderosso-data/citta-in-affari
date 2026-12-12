// Pagina provvisoria (tappa a): fa giocare una partita intera a giocatori automatici
// e mostra la classifica. Serve a vedere il motore al lavoro, anche dal sito online.
// Con la tappa b verrà sostituita dal gioco vero.

import { useState } from 'react';
import { MAX_PEDINE, MAZZO_GENERICO, STIMA_TEMPI, regoleDefault } from './content';
import { ranking, simulateGame } from './game';
import type { EndReason, Mode, RankRow } from './game';
import { euro, numero } from './lib/formato';

interface Risultato {
  mode: Mode;
  classifica: RankRow[];
  minuti: number;
  round: number;
  giri: number;
  fine: EndReason | null;
}

const FINE: Record<EndReason, string> = {
  giri: 'raggiunto il numero massimo di giri',
  tempo: 'tempo scaduto',
  admin: 'terminata dal docente',
};

function simula(mode: Mode): Risultato {
  const rules = regoleDefault(mode);
  const res = simulateGame({
    rules,
    content: MAZZO_GENERICO,
    seats: MAX_PEDINE[mode],
    seed: Math.floor(Math.random() * 1_000_000_000),
    timing: STIMA_TEMPI[mode],
  });
  return {
    mode,
    classifica: ranking(res.state, MAZZO_GENERICO),
    minuti: res.minutes,
    round: res.rounds,
    giri: Math.max(...res.state.seats.map((s) => s.laps)),
    fine: res.state.endReason,
  };
}

export function App() {
  const [risultato, setRisultato] = useState<Risultato | null>(null);

  return (
    <main className="pagina">
      <h1>Città in Affari</h1>
      <p className="sottotitolo">
        Il gioco da tavolo digitale per imparare percentuali, costi, utile, tasse e prestiti prendendo decisioni.
      </p>

      <section className="scheda">
        <h2>Prova del motore di gioco</h2>
        <p>
          Il gioco vero arriva con le prossime tappe. Intanto puoi far giocare una partita intera a giocatori
          automatici, che comprano e rispondono a caso.
        </p>
        <div className="pulsanti">
          <button type="button" onClick={() => setRisultato(simula('squadre'))}>
            Simula una partita a Squadre
          </button>
          <button type="button" className="secondario" onClick={() => setRisultato(simula('individuale'))}>
            Simula una partita Individuale
          </button>
        </div>
      </section>

      {risultato && (
        <section className="scheda" aria-live="polite">
          <h2>
            Classifica finale, modalità {risultato.mode === 'squadre' ? 'Squadre (4 squadre)' : 'Individuale (9 giocatori)'}
          </h2>
          <div className="tabella-scorrevole">
            <table>
              <thead>
                <tr>
                  <th>Pos.</th>
                  <th>Pedina</th>
                  <th>Patrimonio netto</th>
                  <th>Punti patrimonio</th>
                  <th>Risposte corrette</th>
                  <th>Punti ragionamento</th>
                  <th>Punteggio</th>
                </tr>
              </thead>
              <tbody>
                {risultato.classifica.map((r) => (
                  <tr key={r.seatId}>
                    <td>{r.position}°</td>
                    <td>{r.name}</td>
                    <td>{euro(r.netWorth)}</td>
                    <td>{numero(r.wealthPoints)}</td>
                    <td>
                      {r.correct} su {r.asked}
                    </td>
                    <td>{numero(r.answerPoints)}</td>
                    <td className="totale">{numero(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="nota">
            Durata stimata: {Math.round(risultato.minuti)} minuti. Round giocati: {risultato.round}. Giri della
            pedina più avanti: {risultato.giri}. Fine partita: {risultato.fine ? FINE[risultato.fine] : ''}.
          </p>
        </section>
      )}
    </main>
  );
}
