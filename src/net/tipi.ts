// Le forme dei dati che arrivano dal database (vedi docs/DATABASE.md).

import type { Mode, Rules } from '../game';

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
