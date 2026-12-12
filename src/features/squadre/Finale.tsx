// Schermata finale: podio, classifica con il dettaglio del calcolo, grafico del patrimonio.
// Il commento personale e il riepilogo di classe arrivano con la tappa e.

import { ranking, seatById } from '../../game';
import { euro, numero } from '../../lib/formato';
import { GraficoPatrimonio } from '../../ui/GraficoPatrimonio';
import { Forma } from '../../ui/identita';
import type { PartitaLocale } from './usePartitaLocale';

const MOTIVO = {
  giri: 'Raggiunto il numero massimo di giri',
  tempo: 'Tempo scaduto',
  admin: 'Terminata dal docente',
};

/** "individuale": tante pedine, quindi niente grafico (sarebbe illeggibile) e parole da giocatori. */
export function Finale({ partita, individuale = false }: { partita: PartitaLocale; individuale?: boolean }) {
  const { state, content } = partita;
  const classifica = ranking(state, content);
  const podio = classifica.slice(0, 3);
  // Sul podio il primo sta al centro: ordine visivo 2°, 1°, 3°.
  const ordinePodio = [podio[1], podio[0], podio[2]].filter((r) => r !== undefined);
  const minuti = Math.round(state.clock.elapsedMs / 60_000);

  const serie = state.seats.map((s) => ({
    nome: s.name,
    indice: s.color,
    perGiro: s.netWorthByLap,
    finale: classifica.find((r) => r.seatId === s.id)?.netWorth ?? 0,
  }));

  return (
    <div className={individuale ? 'finale finale-individuale' : 'finale'}>
      <header className="finale-testa">
        <h1>Classifica finale</h1>
        <p>
          {state.endReason ? MOTIVO[state.endReason] : ''}. Durata: {minuti} {minuti === 1 ? 'minuto' : 'minuti'}, {state.round}{' '}
          round.
        </p>
      </header>

      <section className="podio" aria-label="Podio">
        {ordinePodio.map((r) => {
          const seat = seatById(state, r.seatId);
          return (
            <div key={r.seatId} className={`podio-posto podio-${r.position}`}>
              <Forma indice={seat?.color ?? 0} size={56} />
              <strong className="podio-nome">{r.name}</strong>
              <span className="podio-punti">{numero(r.total)} punti</span>
              <div className="podio-gradino">{r.position}°</div>
            </div>
          );
        })}
      </section>

      <section className="finale-tabella">
        <table>
          <thead>
            <tr>
              <th>Pos.</th>
              <th className="sinistra">{individuale ? 'Giocatore' : 'Squadra'}</th>
              <th>Patrimonio netto</th>
              <th>Punti patrimonio</th>
              <th>Risposte corrette</th>
              <th>Punti ragionamento</th>
              <th>Punteggio</th>
            </tr>
          </thead>
          <tbody>
            {classifica.map((r) => {
              const seat = seatById(state, r.seatId);
              return (
                <tr key={r.seatId}>
                  <td>{r.position}°</td>
                  <td className="sinistra">
                    <span className="con-forma">
                      <Forma indice={seat?.color ?? 0} size={26} />
                      {r.name}
                    </span>
                  </td>
                  <td>{euro(r.netWorth)}</td>
                  <td>{numero(r.wealthPoints)}</td>
                  <td>
                    {r.correct} su {r.asked}
                  </td>
                  <td>{numero(r.answerPoints)}</td>
                  <td className="totale">{numero(r.total)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="finale-formula">
          Punti patrimonio = patrimonio netto ÷ {numero(state.rules.startingCash)} × 100. Punti ragionamento ={' '}
          {state.rules.pointsPerCorrect} per ogni risposta corretta.
        </p>
      </section>

      {!individuale && (
        <section className="finale-grafico">
          <h2>Patrimonio netto giro per giro</h2>
          <GraficoPatrimonio serie={serie} />
        </section>
      )}

      <footer className="finale-azioni">
        {state.endReason === 'admin' && partita.puoAnnullare && (
          <button type="button" className="pulsante secondario" onClick={partita.annulla}>
            Torna alla partita
          </button>
        )}
        <button type="button" className="pulsante primario" onClick={partita.abbandona}>
          {individuale ? 'Torna all\'area docente' : 'Nuova partita'}
        </button>
      </footer>
    </div>
  );
}
