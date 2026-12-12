// Risultati delle partite nel database: salvataggio a fine partita, lettura per il docente,
// classifiche della classe. Vedi docs/DATABASE.md.

import { risultatiCommentati } from '../feedback';
import type { DettagliRisultato } from '../feedback';
import type { Content, GameState, Mode, Topic } from '../game';
import { db } from './supabase';

function esito<T>(risposta: { data: T | null; error: unknown }): T {
  if (risposta.error) throw risposta.error;
  return risposta.data as T;
}

/**
 * Salva i risultati della partita e la segna come finita. Si può richiamare: riscrive tutto.
 * "voi" per le pedine con più persone (squadre e coppie), "tu" per chi ha giocato da solo.
 */
export async function salvaRisultati(gameId: string, state: GameState, content: Content): Promise<void> {
  const membri: { seat_id: string }[] = esito(await db().from('game_members').select('seat_id').eq('game_id', gameId));
  const persone = new Map<string, number>();
  for (const m of membri) persone.set(m.seat_id, (persone.get(m.seat_id) ?? 0) + 1);
  const squadre = state.rules.mode === 'squadre';
  const risultati = risultatiCommentati(state, content, (seatId) => (squadre || (persone.get(seatId) ?? 1) > 1 ? 'voi' : 'tu'));

  esito(
    await db().rpc('salva_risultati', {
      p_game: gameId,
      p_pedine: risultati.pedine.map((p) => ({
        seat_id: p.seatId,
        position: p.position,
        score: p.score,
        net_worth: p.netWorth,
        wealth_points: p.wealthPoints,
        answer_points: p.answerPoints,
        correct: p.correct,
        asked: p.asked,
        details: p.details,
        comment: p.comment,
      })),
      p_risposte: risultati.risposte.map((a) => ({
        seat_id: a.seatId,
        round: a.round,
        source: a.source,
        question_id: a.questionId,
        topic: a.topic,
        answered: a.answered,
        correct: a.correct,
        ms: Math.round(a.ms),
      })),
    }),
  );
}

/** Una persona dietro una pedina. Nome e cognome servono solo al docente (esportazione). */
export interface PersonaRisultato {
  nickname: string;
  first_name: string;
  last_name: string;
}

export interface RigaRisultato {
  seat_id: string;
  /** Posizione della pedina in sala d'attesa: decide colore e forma. */
  indice: number;
  /** Nome della squadra, vuoto per giocatori e coppie. */
  nome: string;
  persone: PersonaRisultato[];
  position: number;
  score: number;
  net_worth: number;
  wealth_points: number;
  answer_points: number;
  correct: number;
  asked: number;
  details: DettagliRisultato;
  comment: string[];
}

/** I risultati di una partita finita, in ordine di classifica. Vuoto se non sono stati salvati. */
export async function leggiRisultati(gameId: string): Promise<RigaRisultato[]> {
  const [risultati, pedine, membri] = await Promise.all([
    db()
      .from('seat_results')
      .select('seat_id, position, score, net_worth, wealth_points, answer_points, correct, asked, details, comment')
      .eq('game_id', gameId)
      .order('position'),
    db().from('game_seats').select('id, position, name').eq('game_id', gameId),
    db().from('game_members').select('seat_id, student_id').eq('game_id', gameId),
  ]);
  const righe: Omit<RigaRisultato, 'indice' | 'nome' | 'persone'>[] = esito(risultati);
  const sedie: { id: string; position: number; name: string | null }[] = esito(pedine);
  const dietro: { seat_id: string; student_id: string }[] = esito(membri);
  const ids = dietro.map((m) => m.student_id);
  const studenti: { id: string; nickname: string; first_name: string; last_name: string }[] =
    ids.length > 0 ? esito(await db().from('students').select('id, nickname, first_name, last_name').in('id', ids)) : [];

  return righe.map((r) => {
    const sedia = sedie.find((s) => s.id === r.seat_id);
    const persone = dietro
      .filter((m) => m.seat_id === r.seat_id)
      .map((m) => studenti.find((s) => s.id === m.student_id))
      .filter((s) => s !== undefined)
      .map((s) => ({ nickname: s.nickname, first_name: s.first_name, last_name: s.last_name }))
      .sort((a, b) => a.nickname.localeCompare(b.nickname, 'it'));
    return { ...r, indice: sedia?.position ?? 0, nome: sedia?.name ?? '', persone };
  });
}

export interface RigaClassifica {
  student_id: string;
  nickname: string;
  partite: number;
  punti_totali: number;
  punti_medi: number;
  migliore: number;
  vittorie: number;
  corrette: number;
  domande: number;
}

/** Classifica cumulativa della classe (solo nickname). "modo" null = tutte le partite. */
export async function classificaClasse(classId: string, modo: Mode | null): Promise<RigaClassifica[]> {
  const righe: RigaClassifica[] = esito(await db().rpc('classifica_classe', { p_class: classId, p_modo: modo }));
  // I numeri grandi e i decimali arrivano dal database come testo: qui tornano numeri.
  return righe.map((r) => ({
    ...r,
    partite: Number(r.partite),
    punti_totali: Number(r.punti_totali),
    punti_medi: Number(r.punti_medi),
    vittorie: Number(r.vittorie),
    corrette: Number(r.corrette),
    domande: Number(r.domande),
  }));
}

export interface RigaArgomento {
  topic: Topic;
  domande: number;
  corrette: number;
}

/** Risposte per argomento: di una partita, oppure di tutte le partite della classe. */
export async function argomentiClasse(classId: string, gameId: string | null = null): Promise<RigaArgomento[]> {
  const righe: RigaArgomento[] = esito(await db().rpc('argomenti_classe', { p_class: classId, p_game: gameId }));
  return righe.map((r) => ({ ...r, domande: Number(r.domande), corrette: Number(r.corrette) }));
}
