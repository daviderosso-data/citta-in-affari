// Schermata finale: podio, classifica con il dettaglio del calcolo, grafico del patrimonio,
// commento di ogni squadra. Se la partita viene dall'area docente, i risultati vanno nel database.

import { useEffect, useMemo, useState } from 'react';
import { risultatiCommentati } from '../../feedback';
import { ranking, seatById } from '../../game';
import { euro, numero } from '../../lib/formato';
import { GraficoPatrimonio } from '../../ui/GraficoPatrimonio';
import { Personaggio } from '../../ui/identita';
import { Podio } from '../../ui/Podio';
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
  const salvataggio = useSalvataggio(partita, individuale);
  const [commenti, setCommenti] = useState(false);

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

      <Podio
        posti={ordinePodio.map((r) => ({
          seatId: r.seatId,
          posizione: r.position,
          indice: seatById(state, r.seatId)?.color ?? 0,
          nome: r.name,
          punti: `${numero(r.total)} punti`,
        }))}
        piano={ordinePodio.map((r) => {
          const seat = seatById(state, r.seatId);
          return (
            <div key={r.seatId} className={`podio-posto podio-${r.position}`}>
              <Personaggio indice={seat?.color ?? 0} size={56} umore={r.position === 1 ? 'felice' : 'sereno'} />
              <strong className="podio-nome">{r.name}</strong>
              <span className="podio-punti">{numero(r.total)} punti</span>
              <div className="podio-gradino">{r.position}°</div>
            </div>
          );
        })}
      />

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
                      <Personaggio indice={seat?.color ?? 0} size={26} />
                      {r.name}
                    </span>
                  </td>
                  <td>{euro(r.netWorth)}</td>
                  <td>{numero(r.wealthPoints)}</td>
                  <td>{r.asked > 0 ? `${r.correct} su ${r.asked}` : '—'}</td>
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
        {salvataggio.esito !== 'nessuno' && (
          <p className={salvataggio.esito === 'errore' ? 'finale-salvataggio errore' : 'finale-salvataggio'} role="status">
            {salvataggio.esito === 'salvo' && 'Salvo i risultati…'}
            {salvataggio.esito === 'fatto' && '✓ Risultati salvati nell\'area docente'}
            {salvataggio.esito === 'errore' && '! Risultati non salvati: controlla la connessione'}
          </p>
        )}
        {salvataggio.esito === 'errore' && (
          <button type="button" className="pulsante secondario" onClick={salvataggio.riprova}>
            Riprova
          </button>
        )}
        {state.endReason === 'admin' && partita.puoAnnullare && (
          <button type="button" className="pulsante secondario" onClick={partita.annulla}>
            Annulla la fine e torna a giocare
          </button>
        )}
        <button type="button" className="pulsante secondario" onClick={() => setCommenti(true)}>
          {individuale ? 'Commenti dei giocatori' : 'Commenti delle squadre'}
        </button>
        <button type="button" className="pulsante primario" onClick={partita.abbandona}>
          {partita.gameId ? 'Vai ai risultati' : 'Nuova partita'}
        </button>
      </footer>

      {commenti && <Commenti partita={partita} individuale={individuale} onChiudi={() => setCommenti(false)} />}
    </div>
  );
}

/**
 * Le partite create dall'area docente salvano i risultati nel database appena finiscono.
 * In Individuale ci pensa già lo schermo che conduce la partita (useHost).
 */
function useSalvataggio(partita: PartitaLocale, individuale: boolean): { esito: 'nessuno' | 'salvo' | 'fatto' | 'errore'; riprova: () => void } {
  const { gameId, state, content } = partita;
  const daSalvare = gameId !== null && !individuale;
  const [esito, setEsito] = useState<'nessuno' | 'salvo' | 'fatto' | 'errore'>(daSalvare ? 'salvo' : 'nessuno');
  const [giro, setGiro] = useState(0);
  useEffect(() => {
    if (!daSalvare || gameId === null) return;
    let vivo = true;
    setEsito('salvo');
    // Il codice del database si scarica solo qui: la lavagna a squadre non ne ha bisogno prima.
    import('../../net/risultati')
      .then((m) => m.salvaRisultati(gameId, state, content))
      .then(
        () => vivo && setEsito('fatto'),
        () => vivo && setEsito('errore'),
      );
    return () => {
      vivo = false;
    };
  }, [daSalvare, gameId, state, content, giro]);
  return { esito, riprova: () => setGiro((n) => n + 1) };
}

/** Il commento finale di ogni squadra, da leggere insieme alla lavagna. */
function Commenti({ partita, individuale, onChiudi }: { partita: PartitaLocale; individuale: boolean; onChiudi: () => void }) {
  const { state, content } = partita;
  const risultati = useMemo(() => risultatiCommentati(state, content, () => (individuale ? 'tu' : 'voi')), [state, content, individuale]);
  const [scelta, setScelta] = useState(risultati.pedine[0]?.seatId ?? '');
  const r = risultati.pedine.find((p) => p.seatId === scelta) ?? risultati.pedine[0];
  if (!r) return null;
  return (
    <div className="velo">
      <div className="dialogo dialogo-commenti">
        <h2>Com'è andata</h2>
        <div className="scelta-squadra">
          {risultati.pedine.map((p) => {
            const seat = seatById(state, p.seatId);
            return (
              <button
                key={p.seatId}
                type="button"
                className={p.seatId === r.seatId ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                aria-pressed={p.seatId === r.seatId}
                onClick={() => setScelta(p.seatId)}
              >
                <Personaggio indice={seat?.color ?? 0} size={30} />
                {seat?.name}
              </button>
            );
          })}
        </div>
        <ul className="commento-lavagna">
          {r.comment.map((frase, i) => (
            <li key={i}>{frase}</li>
          ))}
        </ul>
        <div className="dialogo-azioni">
          <button type="button" className="pulsante primario" onClick={onChiudi}>
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
