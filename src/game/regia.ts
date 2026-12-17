// La "regia" di una partita su più dispositivi (modalità Individuale).
//
// Il motore sa applicare una mossa; la regia decide quando lo schermo del docente (l'host)
// deve muovere da solo: tirare i dadi quando tutti sono pronti, chiudere una fase a tempo
// scaduto, passare al round dopo. È logica pura come il motore: niente orologio, niente rete.

import { elapsedAt, reduce, undecidedSeats } from './engine';
import type { Action, Content, GameState, SeatId } from './types';

/** Un'azione senza l'orario: lo aggiunge chi la applica. */
type SenzaOrario<T> = T extends unknown ? Omit<T, 'at'> : never;
export type Mossa = SenzaOrario<Action>;

/** "Sono pronto": ho tirato il dado, ho letto il conto del Via, ho letto il riepilogo. */
export interface Pronto {
  type: 'PRONTO';
  seatId: SeatId;
}

/**
 * Il docente toglie un giocatore. Il motore lo toglie solo prima del lancio: fino ad allora la
 * pedina è "in uscita" e la regia non la aspetta più.
 */
export interface Togli {
  type: 'TOGLI';
  seatId: SeatId;
}

export interface Regia {
  v: 1;
  gioco: GameState;
  /** Il passo in corso: round e fase. Quando cambia, "pronti" si svuota. */
  passo: string;
  /** Chi ha detto "sono pronto" in questo passo. */
  pronti: SeatId[];
  /** Tempo di gioco (ms) a cui è iniziato il passo: serve alle durate minime. */
  inizioPasso: number;
  /** Chi ha dato segni di vita in questo round. */
  visti: SeatId[];
  /** Round consecutivi senza segni di vita, per pedina. */
  assenze: Record<SeatId, number>;
  /** Pedine che il docente ha tolto e che usciranno al prossimo lancio (facoltativo: i salvataggi di prima non ce l'hanno). */
  inUscita?: SeatId[];
}

/** Tempi della regia in millisecondi (arrivano dai contenuti). */
export interface TempiRegia {
  /** Dado che rotola. */
  dado: number;
  /** Movimento della pedina: tempo per casella. */
  passoPedina: number;
  /** Tempo massimo per leggere il conto del Via sul telefono. */
  via: number;
  /** Tempo massimo del riepilogo di fine round. */
  riepilogo: number;
  /** Attesa minima prima di chiudere un passo (il tempo di vedere cosa è successo). */
  respiro: number;
  /** Dopo quanti round senza segni di vita una pedina non viene più aspettata. */
  roundDiAssenza: number;
}

function chiave(s: GameState): string {
  return `${s.round}/${s.phase}`;
}

/** Avvolge uno stato del motore. "senzaTelefono": pedine che nessuno muove (non si aspettano mai). */
export function nuovaRegia(gioco: GameState, tempi: TempiRegia, senzaTelefono: SeatId[] = []): Regia {
  const assenze: Record<SeatId, number> = {};
  for (const seat of gioco.seats) assenze[seat.id] = senzaTelefono.includes(seat.id) ? tempi.roundDiAssenza : 0;
  return { v: 1, gioco, passo: chiave(gioco), pronti: [], inizioPasso: gioco.clock.elapsedMs, visti: [], assenze };
}

/** Le pedine che la regia aspetta: quelle che non risultano assenti. */
export function attesi(r: Regia, tempi: TempiRegia): SeatId[] {
  const uscita = r.inUscita ?? [];
  return r.gioco.seats.filter((s) => (r.assenze[s.id] ?? 0) < tempi.roundDiAssenza && !uscita.includes(s.id)).map((s) => s.id);
}

/** Chi deve ancora leggere il conto del Via (fase di movimento). */
function leggonoIlVia(r: Regia, tempi: TempiRegia): SeatId[] {
  const presenti = attesi(r, tempi);
  return presenti.filter((id) => r.gioco.turns[id]?.passedVia && !r.pronti.includes(id));
}

/** Aggiorna i dati della regia dopo un cambio di stato del motore. */
function conGioco(r: Regia, gioco: GameState, visto: SeatId | null): Regia {
  // Chi è uscito davvero non è più "in uscita".
  if (r.inUscita?.some((id) => !gioco.seats.some((x) => x.id === id))) {
    r = { ...r, inUscita: r.inUscita.filter((id) => gioco.seats.some((x) => x.id === id)) };
  }
  let visti = visto !== null && !r.visti.includes(visto) ? [...r.visti, visto] : r.visti;
  let assenze = r.assenze;
  // Chi si fa vivo torna subito tra i presenti.
  if (visto !== null && (assenze[visto] ?? 0) > 0) assenze = { ...assenze, [visto]: 0 };
  if (gioco === r.gioco && visti === r.visti && assenze === r.assenze) return r;

  const passo = chiave(gioco);
  if (passo === r.passo) return { ...r, gioco, visti, assenze };

  if (gioco.round !== r.gioco.round) {
    // Round finito: chi non si è mai fatto vivo accumula un'assenza.
    const nuove: Record<SeatId, number> = {};
    for (const seat of gioco.seats) nuove[seat.id] = visti.includes(seat.id) ? 0 : (assenze[seat.id] ?? 0) + 1;
    assenze = nuove;
    visti = [];
  }
  return { ...r, gioco, passo, pronti: [], inizioPasso: gioco.clock.elapsedMs, visti, assenze };
}

/**
 * Applica una mossa. "daGiocatore" = arriva da un telefono: vale come segno di vita della
 * pedina (le mosse del docente e quelle automatiche no).
 * Se non cambia niente restituisce lo stesso oggetto.
 */
export function muovi(r: Regia, mossa: Mossa | Pronto | Togli, at: number, content: Content, daGiocatore = false): Regia {
  if (mossa.type === 'TOGLI') {
    const g = r.gioco;
    const uscita = r.inUscita ?? [];
    // Resta sempre almeno un giocatore; un comando ripetuto non cambia niente.
    if (daGiocatore || !g.seats.some((x) => x.id === mossa.seatId) || uscita.includes(mossa.seatId)) return r;
    if (g.seats.length - uscita.length <= 1) return r;
    const conUscita = { ...r, inUscita: [...uscita, mossa.seatId] };
    // Prima del lancio (anche in pausa) esce subito; altrimenti al prossimo lancio, con prossima().
    const gioco = reduce(g, { type: 'REMOVE_SEAT', seatId: mossa.seatId, at }, content);
    return gioco === g ? conUscita : conGioco(conUscita, gioco, null);
  }
  const chi = daGiocatore && 'seatId' in mossa ? mossa.seatId : null;
  if (mossa.type === 'PRONTO') {
    const g = r.gioco;
    const valido =
      !g.clock.paused &&
      g.seats.some((s) => s.id === mossa.seatId) &&
      (g.phase === 'lancio' || g.phase === 'movimento' || g.phase === 'riepilogo') &&
      !r.pronti.includes(mossa.seatId);
    const dopo = conGioco(r, g, chi !== null && g.seats.some((s) => s.id === chi) ? chi : null);
    return valido ? { ...dopo, pronti: [...dopo.pronti, mossa.seatId] } : dopo;
  }
  const gioco = reduce(r.gioco, { ...mossa, at } as Action, content);
  // Una mossa rifiutata dal motore è comunque un segno di vita (un tocco arrivato tardi).
  return conGioco(r, gioco, chi !== null && r.gioco.seats.some((s) => s.id === chi) ? chi : null);
}

/**
 * La prossima mossa che l'host deve fare da solo, e a che tempo di gioco (ms).
 * null = niente da fare (pausa, partita finita).
 */
export function prossima(r: Regia, tempi: TempiRegia): { mossa: Mossa; quando: number } | null {
  const g = r.gioco;
  if (g.clock.paused || g.phase === 'finita') return null;
  // Chi il docente ha tolto esce appena si torna al lancio.
  const esce = g.phase === 'lancio' ? (r.inUscita ?? []).find((id) => g.seats.some((x) => x.id === id)) : undefined;
  if (esce) return { mossa: { type: 'REMOVE_SEAT', seatId: esce }, quando: g.clock.elapsedMs };
  const fase = mossaDiFase(r, tempi);
  // Una domanda d'investimento scaduta si chiude come "non risposta" (per il motore una
  // risposta arrivata a tempo scaduto vale così), senza aspettare la fine del round.
  let prima = fase;
  for (const [seatId, inv] of Object.entries(g.investing)) {
    if (inv.answer !== null) continue;
    const quando = inv.deadlineMs + 1;
    if (!prima || quando < prima.quando) prima = { mossa: { type: 'INVEST_ANSWER', seatId, choice: 0 }, quando };
  }
  return prima;
}

function mossaDiFase(r: Regia, tempi: TempiRegia): { mossa: Mossa; quando: number } | null {
  const g = r.gioco;
  const presenti = attesi(r, tempi);
  const tuttiPronti = presenti.length > 0 && presenti.every((id) => r.pronti.includes(id));
  const minimo = r.inizioPasso + tempi.respiro;

  switch (g.phase) {
    case 'lancio': {
      if (tuttiPronti) return { mossa: { type: 'ROLL' }, quando: minimo };
      // Nessun presente: non si resta fermi tutto il tempo del turno.
      if (presenti.length === 0) return { mossa: { type: 'ROLL' }, quando: r.inizioPasso + tempi.riepilogo };
      return g.turnDeadlineMs === null ? null : { mossa: { type: 'TIMEOUT' }, quando: g.turnDeadlineMs };
    }
    case 'movimento': {
      const passi = Math.max(0, ...g.active.map((id) => (g.turns[id]?.dice ?? []).reduce((a, b) => a + b, 0)));
      const animazione = r.inizioPasso + tempi.dado + passi * tempi.passoPedina + tempi.respiro;
      const quando = leggonoIlVia(r, tempi).length > 0 ? r.inizioPasso + tempi.via : animazione;
      return { mossa: { type: 'ARRIVE' }, quando: Math.max(animazione, quando) };
    }
    case 'decisione': {
      // Se chi deve ancora decidere è assente, non si aspetta la scadenza.
      const aperti = undecidedSeats(g);
      const soloAssenti = aperti.every((id) => !presenti.includes(id));
      const scadenza = g.decisionDeadlineMs ?? minimo;
      return { mossa: { type: 'TIMEOUT' }, quando: soloAssenti ? Math.min(scadenza, minimo) : scadenza };
    }
    case 'asta': {
      if (!g.auction) return null;
      const mancano = g.seats.filter((s) => !g.auction!.done.includes(s.id)).map((s) => s.id);
      const soloAssenti = g.auction.kind === 'busta' && mancano.every((id) => !presenti.includes(id));
      if (soloAssenti) return { mossa: { type: 'AUCTION_END' }, quando: Math.min(g.auction.deadlineMs, minimo) };
      return { mossa: { type: 'TIMEOUT' }, quando: g.auction.deadlineMs };
    }
    case 'raffica':
      return g.auction ? { mossa: { type: 'TIMEOUT' }, quando: g.auction.deadlineMs } : null;
    case 'riepilogo':
      return { mossa: { type: 'NEXT' }, quando: tuttiPronti ? minimo : r.inizioPasso + tempi.riepilogo };
  }
  return null;
}

/** Fra quanti millisecondi reali va fatta la prossima mossa automatica (0 = subito). */
export function attesaProssima(r: Regia, tempi: TempiRegia, now: number): { mossa: Mossa; tra: number } | null {
  const p = prossima(r, tempi);
  return p ? { mossa: p.mossa, tra: Math.max(0, p.quando - elapsedAt(r.gioco, now)) } : null;
}

/** Dopo aver ricaricato la pagina dell'host: il passo riparte da adesso (la partita è in pausa). */
export function ripresa(r: Regia): Regia {
  return { ...r, inizioPasso: r.gioco.clock.elapsedMs };
}
