// Simula tante partite con i parametri di default e stampa durata e giri stimati.
// Uso: npm run simula            (200 partite per configurazione)
//      npm run simula -- 1000    (numero di partite a scelta)

import { MAZZO_GENERICO, STIMA_TEMPI, regoleDefault } from '../src/content';
import { checkInvariants, ranking, simulateGame } from '../src/game';
import type { Mode, Rules } from '../src/game';

const PARTITE = Number(process.argv[2]) || 200;

function media(v: number[]): number {
  return v.reduce((a, b) => a + b, 0) / v.length;
}

function prova(titolo: string, mode: Mode, pedine: number, modifica: Partial<Rules> = {}): void {
  const rules = { ...regoleDefault(mode), ...modifica };
  const minuti: number[] = [];
  const giriPrimo: number[] = [];
  const giriUltimo: number[] = [];
  const vendute: number[] = [];
  const domande: number[] = [];
  const fine = { giri: 0, tempo: 0, admin: 0 };
  let problemi = 0;

  for (let i = 0; i < PARTITE; i++) {
    const res = simulateGame({ rules, content: MAZZO_GENERICO, seats: pedine, seed: 1000 + i, timing: STIMA_TEMPI[mode] });
    if (res.stuck || checkInvariants(res.state, MAZZO_GENERICO).length > 0) problemi++;
    const laps = res.state.seats.map((s) => s.laps);
    minuti.push(res.minutes);
    giriPrimo.push(Math.max(...laps));
    giriUltimo.push(Math.min(...laps));
    vendute.push(res.state.seats.reduce((n, s) => n + s.businesses.length, 0));
    domande.push(media(res.state.seats.map((s) => s.asked)));
    if (res.state.endReason) fine[res.state.endReason]++;
    if (i === 0) ranking(res.state, MAZZO_GENERICO); // verifica che la classifica si calcoli
  }

  const f = (n: number) => n.toFixed(1).padStart(5);
  console.log(
    `${titolo.padEnd(34)} durata ${f(media(minuti))} min (max ${f(Math.max(...minuti))}) | giri primo ${f(media(giriPrimo))} ultimo ${f(media(giriUltimo))} | ` +
      `attività vendute ${f(media(vendute))}/${MAZZO_GENERICO.businesses.length} | domande a testa ${f(media(domande))} | fine: giri ${fine.giri}, tempo ${fine.tempo} | problemi ${problemi}`,
  );
}

console.log(`\nSimulazione di ${PARTITE} partite per riga, parametri di default\n`);
prova('Squadre, 4 squadre, 2 dadi', 'squadre', 4);
prova('Squadre, 3 squadre, 2 dadi', 'squadre', 3);
prova('Squadre, 2 squadre, 2 dadi', 'squadre', 2);
prova('Squadre, 4 squadre, 1 dado', 'squadre', 4, { diceCount: 1 });
prova('Squadre, 4 squadre, senza limite giri', 'squadre', 4, { maxLaps: 99 });
prova('Individuale, 9 giocatori', 'individuale', 9);
prova('Individuale, 6 giocatori', 'individuale', 6);
prova('Individuale, 3 giocatori', 'individuale', 3);
prova('Individuale, 9, senza limite giri', 'individuale', 9, { maxLaps: 99 });
console.log('');
