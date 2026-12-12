import type { Content, GameState } from './types';

/**
 * Controlla che "i conti tornino". Restituisce l'elenco dei problemi trovati (vuoto = tutto a posto).
 * Usato dai test e dalla simulazione dopo ogni singola azione.
 */
export function checkInvariants(s: GameState, content: Content): string[] {
  const errors: string[] = [];
  const size = content.board.length;
  const owned = new Map<string, string>();
  let rentPaid = 0;
  let rentReceived = 0;

  for (const seat of s.seats) {
    const who = `[${seat.name}]`;
    if (!Number.isInteger(seat.cash)) errors.push(`${who} contanti non interi: ${seat.cash}`);
    if (seat.cash < 0) errors.push(`${who} contanti negativi: ${seat.cash}`);
    if (seat.debt < 0) errors.push(`${who} debito negativo: ${seat.debt}`);
    if (seat.debt % s.rules.loanStep !== 0) errors.push(`${who} debito non a tagli interi: ${seat.debt}`);
    if (seat.position < 0 || seat.position >= size) errors.push(`${who} posizione fuori dal tabellone: ${seat.position}`);

    // I contanti devono essere spiegati per intero dai movimenti registrati.
    const flowSum = Object.values(seat.flows).reduce((a, b) => a + b, 0);
    if (seat.cash !== s.rules.startingCash + flowSum) {
      errors.push(`${who} contanti ${seat.cash} diversi da capitale iniziale + movimenti (${s.rules.startingCash + flowSum})`);
    }
    // Il debito deve essere uguale a prestiti presi meno rimborsi.
    if (seat.debt !== seat.flows.prestito + seat.flows.rimborso) {
      errors.push(`${who} debito ${seat.debt} diverso da prestiti - rimborsi`);
    }
    if (seat.correct > seat.asked) errors.push(`${who} più risposte corrette che domande`);
    if (seat.supplierDiscountPct < 0 || seat.supplierDiscountPct > 100) errors.push(`${who} sconto del fornitore fuori scala: ${seat.supplierDiscountPct}`);
    if (seat.netWorthByLap.length !== seat.laps + 1) errors.push(`${who} storico del patrimonio non allineato ai giri`);

    for (const id of seat.businesses) {
      if (!content.businesses.some((b) => b.id === id)) errors.push(`${who} possiede un'attività inesistente: ${id}`);
      if (owned.has(id)) errors.push(`L'attività ${id} ha due proprietari`);
      owned.set(id, seat.id);
    }
    rentPaid += seat.flows.scontrinoPagato;
    rentReceived += seat.flows.scontrinoIncassato;
  }

  // Ogni scontrino pagato da qualcuno è incassato da qualcun altro.
  if (rentPaid + rentReceived !== 0) errors.push(`Scontrini pagati (${rentPaid}) e incassati (${rentReceived}) non coincidono`);

  if (s.phase !== 'finita') {
    if (s.active.length === 0) errors.push('Nessuna pedina attiva a partita in corso');
    if (s.rules.mode === 'squadre' && s.active.length !== 1) errors.push('In modalità Squadre deve giocare una pedina alla volta');
  }
  return errors;
}
