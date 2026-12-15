// Le forme dei dati che arrivano dal database (vedi docs/DATABASE.md).

import type { DomandePartita } from '../content';
import type { GameState, Mode, Regia, Rules, SeatId } from '../game';

export interface Classe {
  id: string;
  name: string;
  created_at: string;
}

/** Nome e cognome li vede solo il docente. */
export interface Studente {
  id: string;
  class_id: string;
  nickname: string;
  first_name: string;
  last_name: string;
}

export type StatoPartita = 'attesa' | 'in_corso' | 'finita';

export interface PartitaDb {
  id: string;
  class_id: string;
  code: string;
  mode: Mode;
  rules: Rules;
  seats_max: number;
  status: StatoPartita;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  /** Le domande scelte alla creazione (solo leggendo una partita sola; null = quelle già pronte). */
  domande?: DomandePartita | null;
}

export interface Preset {
  id: string;
  name: string;
  mode: Mode;
  rules: Rules;
}

/** Una persona in sala d'attesa, come la vedono tutti: solo il nickname. */
export interface MembroPubblico {
  id: string;
  nickname: string;
}

export interface PedinaPubblica {
  id: string;
  posizione: number;
  /** Pedina scelta: personaggio + 9 × colore (0-35). Manca solo nelle sale d'attesa di prima. */
  pedina?: number;
  /** Nome della squadra; vuoto per giocatori e coppie. */
  nome: string;
  membri: MembroPubblico[];
}

/** Quello che il database pubblica mentre si aspetta l'inizio. */
export interface PubblicoAttesa {
  fase: 'attesa';
  modo: Mode;
  pedine: PedinaPubblica[];
}

/** Quello che il database scrive da solo quando la partita cambia stato (prima che pubblichi l'host). */
export interface PubblicoCambio {
  fase: 'in_corso' | 'finita';
  modo: Mode;
}

/**
 * Quello che l'host pubblica durante una partita individuale (e alla fine).
 * "stato" è la vista pubblica dello stato di gioco: vedi src/game/public.ts.
 */
export interface PubblicoGioco {
  fase: 'gioco';
  modo: 'individuale';
  stato: GameState;
  /** Tempo di gioco (ms) al momento della pubblicazione: serve ai conti alla rovescia. */
  trascorso: number;
  /** Chi ha già detto "sono pronto" in questo passo. */
  pronti: SeatId[];
  /** Le pedine che la partita sta aspettando (chi sparisce per un po' non viene più aspettato). */
  attesi: SeatId[];
}

export type Pubblico = PubblicoAttesa | PubblicoCambio | PubblicoGioco;

/** Quello che l'host salva in game_state (lo legge solo il docente). */
export interface SalvataggioHost {
  v: 1;
  regia: Regia;
  /** L'ultima mossa dei giocatori già applicata (id in game_actions). */
  ultimaAzione: number;
}

/** Chi sono in questa partita (lo restituisce il database quando entro). */
export interface Identita {
  game_id: string;
  member_id: string;
  seat_id: string;
  nickname: string;
  modo: Mode;
  stato: StatoPartita;
}

/** Come si chiama una pedina: il nome della squadra, oppure i nickname di chi la muove. */
export function nomePedina(p: PedinaPubblica): string {
  if (p.nome) return p.nome;
  return p.membri.map((m) => m.nickname).join(' + ');
}
