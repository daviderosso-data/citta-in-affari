// Fa entrare dei giocatori finti in una sala d'attesa, per provare senza tanti telefoni.
// Funziona SOLO sul database locale (npm run db -- avvia, con npm run dev acceso): si rifiuta di toccare quello online.
//
//   npm run finti -- CODICE 12          entrano e restano fermi
//   npm run finti -- CODICE 8 gioca     entrano e poi giocano da soli (partita individuale):
//                                       rispondono a caso, fanno offerte, tirano il dado
//
// I giocatori finti usano i nickname della classe ancora liberi; se non bastano ne creano di nuovi.

import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { ClientDb } from '../src/net/client';

function variabili(): Record<string, string> {
  try {
    const testo = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
    return Object.fromEntries([...testo.matchAll(/^(\w+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
  } catch {
    return {};
  }
}

// I giocatori finti parlano al server di "npm run dev", come farebbero i telefoni.
const env = variabili();
/** Se Vite parte su un'altra porta (5173 occupata): SITO=http://127.0.0.1:5174 npm run finti -- … */
const SITO = (process.env.SITO ?? 'http://127.0.0.1:5173').replace(/\/+$/, '');
if (!/^postgres(ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):/.test(env.DATABASE_URL ?? '')) {
  console.error('Questo script funziona solo con il database locale: "npm run db -- avvia" e poi "npm run dev".');
  process.exit(1);
}

const [codice, quantiTesto, modo] = process.argv.slice(2);
const quanti = Number(quantiTesto ?? 9);
if (!codice || !Number.isInteger(quanti) || quanti < 1 || quanti > 40) {
  console.error('Uso: npm run finti -- CODICE [quanti, da 1 a 40] [gioca]');
  process.exit(1);
}

const NOMI = ['Ambra', 'Bruno', 'Carla', 'Dario', 'Elisa', 'Fabio', 'Greta', 'Ivan', 'Jasmine', 'Karim', 'Lia', 'Marco',
  'Noemi', 'Oscar', 'Perla', 'Rocco', 'Sofia', 'Tito', 'Viola', 'Zeno'];

const db = new ClientDb(SITO, null);
if ((await db.rpc('trova_partita', { p_codice: 'ZZZZZZ' })).error) {
  console.error(`Il server non risponde su ${SITO}: avvia "npm run dev" in un altro terminale.`);
  process.exit(1);
}
const liberi = ((await db.rpc('elenco_nickname', { p_codice: codice })).data as string[] | null) ?? [];

interface Finto {
  nickname: string;
  token: string;
  seatId: string;
  gameId: string;
  /** L'ultima situazione a cui ha già reagito, e quando reagirà alla prossima. */
  visto: string;
  quando: number;
}
const finti: Finto[] = [];

let entrati = 0;
for (let i = 0; i < quanti; i++) {
  const esistente = liberi[i];
  const nickname = esistente ?? `${NOMI[i % NOMI.length]}${Math.floor(Math.random() * 90 + 10)}`;
  const token = randomBytes(32).toString('hex');
  const { data, error } = await db.rpc('entra_in_partita', {
    p_codice: codice,
    p_nickname: nickname,
    p_nome: esistente ? '' : 'Finto',
    p_cognome: esistente ? '' : 'Giocatore',
    p_token: token,
  });
  if (error) console.error(`  ${nickname}: ${error.message}`);
  else {
    entrati++;
    const io = data as { nickname: string; seat_id: string; game_id: string };
    finti.push({ nickname: io.nickname, token, seatId: io.seat_id, gameId: io.game_id, visto: '', quando: 0 });
    console.log(`  ${io.nickname} è entrato`);
  }
}
console.log(`${entrati} giocatori finti entrati nella partita ${codice.toUpperCase()}.`);

if (modo === 'gioca' && finti.length > 0) await gioca();

// ───────────────────────── I finti giocano ─────────────────────────

/** La parte della vista pubblica che serve ai finti (vedi src/net/tipi.ts e src/game/types.ts). */
interface Domanda {
  id: string;
  options: string[];
}
interface Vista {
  fase: string;
  pronti?: string[];
  stato?: {
    phase: string;
    round: number;
    clock: { paused: boolean };
    rules: { auctionStep: number; loanMax: number };
    seats: Array<{ id: string; cash: number; debt: number; businesses: string[] }>;
    turns: Record<string, { passedVia: boolean; pending: { kind: string; stage: string; question: Domanda | null } | null }>;
    investing: Record<string, { question: Domanda; answer: unknown }>;
    auction: {
      done: string[];
      lots: Array<{ businessId: string; base: number; quiz: { seatId: string; done: boolean; correct: number; wrong: number; question: Domanda | null } | null }>;
    } | null;
  };
}

function aCaso(n: number): number {
  return Math.floor(Math.random() * n);
}

/** Che cosa farebbe adesso un giocatore: la situazione (per non ripetersi), la mossa e quanto ci pensa. */
function mossaDi(f: Finto, v: Vista): { chiave: string; mossa: Record<string, unknown>; pensa: [number, number] } | null {
  const s = v.stato;
  if (!s || s.clock.paused || s.phase === 'finita') return null;
  const io = s.seats.find((x) => x.id === f.seatId);
  if (!io) return null;
  const passo = `${s.round}/${s.phase}`;
  const pronto = (v.pronti ?? []).includes(f.seatId);

  const inv = s.investing[f.seatId];
  if (inv && inv.answer === null) {
    return { chiave: `inv/${inv.question.id}`, mossa: { type: 'INVEST_ANSWER', choice: aCaso(inv.question.options.length) }, pensa: [4, 12] };
  }
  switch (s.phase) {
    case 'lancio':
      return pronto ? null : { chiave: passo, mossa: { type: 'PRONTO' }, pensa: [1, 6] };
    case 'movimento':
      return s.turns[f.seatId]?.passedVia && !pronto ? { chiave: passo, mossa: { type: 'PRONTO' }, pensa: [5, 12] } : null;
    case 'decisione': {
      const p = s.turns[f.seatId]?.pending;
      if (!p || p.stage === 'fatto') return null;
      if (p.stage === 'offerta') return { chiave: `${passo}/offerta`, mossa: { type: 'BUY_DECISION', buy: Math.random() < 0.7 }, pensa: [3, 10] };
      if (!p.question) return null;
      return { chiave: `${passo}/${p.question.id}`, mossa: { type: 'ANSWER', choice: aCaso(p.question.options.length) }, pensa: [6, 22] };
    }
    case 'asta': {
      if (!s.auction || s.auction.done.includes(f.seatId)) return null;
      const limite = io.cash + Math.max(0, s.rules.loanMax - io.debt);
      const possibili = s.auction.lots.filter((l) => l.base <= limite);
      if (possibili.length === 0 || Math.random() < 0.3) return { chiave: passo, mossa: { type: 'AUCTION_PASS' }, pensa: [2, 6] };
      const lotto = possibili[aCaso(possibili.length)];
      const scalini = Math.min(aCaso(6), Math.floor((limite - lotto.base) / s.rules.auctionStep));
      return {
        chiave: passo,
        mossa: { type: 'BID', businessId: lotto.businessId, amount: lotto.base + scalini * s.rules.auctionStep },
        pensa: [5, 14],
      };
    }
    case 'raffica': {
      const quiz = s.auction?.lots.find((l) => l.quiz?.seatId === f.seatId && !l.quiz.done)?.quiz;
      if (!quiz?.question) return null;
      return {
        chiave: `${passo}/${quiz.correct + quiz.wrong}/${quiz.question.id}`,
        mossa: { type: 'RAPID_ANSWER', choice: aCaso(quiz.question.options.length) },
        pensa: [3, 7],
      };
    }
    case 'riepilogo':
      return pronto ? null : { chiave: passo, mossa: { type: 'PRONTO' }, pensa: [2, 6] };
    default:
      return null;
  }
}

async function gioca(): Promise<void> {
  const gameId = finti[0].gameId;
  console.log('I finti aspettano l\'inizio e poi giocano. Ctrl+C per fermarli.');
  let versione: number | null = null;
  let vista: Vista | null = null;
  for (;;) {
    await new Promise((fatto) => setTimeout(fatto, 500));
    const { data } = await db.rpc('vista_pubblica', { p_game: gameId, p_dopo: versione });
    const letta = data as { v: number; stato?: Vista } | null;
    if (letta === null) {
      console.log('La partita non c\'è più.');
      return;
    }
    if (letta.stato) {
      versione = letta.v;
      vista = letta.stato;
    }
    if (!vista) continue;
    if (vista.fase === 'finita' || vista.stato?.phase === 'finita') {
      console.log('Partita finita.');
      return;
    }
    const adesso = Date.now();
    for (const f of finti) {
      const m = mossaDi(f, vista);
      if (!m) continue;
      if (f.visto !== m.chiave) {
        // Situazione nuova: ci pensa un po', come una persona.
        f.visto = m.chiave;
        f.quando = adesso + (m.pensa[0] + Math.random() * (m.pensa[1] - m.pensa[0])) * 1000;
        continue;
      }
      if (f.quando === 0 || adesso < f.quando) continue;
      f.quando = 0;
      const { error } = await db.rpc('invia_azione', { p_codice: codice, p_token: f.token, p_azione: m.mossa });
      if (error) console.error(`  ${f.nickname}: ${error.message}`);
    }
  }
}
