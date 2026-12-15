// Quello che serve allo schermo del docente per condurre una partita individuale ("host"):
// leggere le mosse lasciate dai giocatori, salvare lo stato completo, pubblicare la vista
// per i telefoni. Tutto con l'accesso del docente: i giocatori non arrivano a queste tabelle.

import type { SeatId } from '../game';
import { db } from './client';
import type { PubblicoGioco, SalvataggioHost } from './tipi';

function esito<T>(risposta: { data: T | null; error: { message: string } | null }): T {
  if (risposta.error) throw new Error(risposta.error.message);
  return risposta.data as T;
}

/** Una pedina pronta a giocare: chi la muove (solo nickname) e se ha almeno un telefono. */
export interface PedinaHost {
  id: SeatId;
  nome: string;
  conTelefono: boolean;
  /** Pedina scelta (personaggio + 9 × colore). */
  pedina: number;
}

/** Le pedine di una partita, in ordine, con il nome da mostrare a tutti (solo nickname). */
export async function pedineDellaPartita(gameId: string): Promise<PedinaHost[]> {
  const pedine: Array<{ id: string; position: number; name: string; pedina: number | null }> = esito(
    await db().from('game_seats').select('id, position, name, pedina').eq('game_id', gameId).order('position'),
  );
  const membri: Array<{ seat_id: string; student_id: string; token_hash: string | null }> = esito(
    await db().from('game_members').select('seat_id, student_id, token_hash, joined_at').eq('game_id', gameId).order('joined_at'),
  );
  const studenti: Array<{ id: string; nickname: string }> =
    membri.length === 0
      ? []
      : esito(
          await db()
            .from('students')
            .select('id, nickname')
            .in(
              'id',
              membri.map((m) => m.student_id),
            ),
        );
  const nickname = (id: string) => studenti.find((s) => s.id === id)?.nickname ?? '?';
  return pedine
    .map((p) => {
      const suoi = membri.filter((m) => m.seat_id === p.id);
      return {
        id: p.id,
        quanti: suoi.length,
        nome: p.name || suoi.map((m) => nickname(m.student_id)).join(' + '),
        conTelefono: suoi.some((m) => m.token_hash !== null),
        pedina: p.pedina ?? p.position,
      };
    })
    .filter((p) => p.quanti > 0)
    .map(({ id, nome, conTelefono, pedina }) => ({ id, nome, conTelefono, pedina }));
}

export async function leggiSalvataggio(gameId: string): Promise<SalvataggioHost | null> {
  const riga: { state: SalvataggioHost } | null = esito(
    await db().from('game_state').select('state').eq('game_id', gameId).maybeSingle(),
  );
  return riga && riga.state?.v === 1 ? riga.state : null;
}

/** Questa scheda diventa quella che conduce la partita (un'altra scheda aperta si fermerà). */
export async function prendiConduzione(gameId: string, hostId: string, salvataggio: SalvataggioHost): Promise<void> {
  esito(await db().from('game_state').upsert({ game_id: gameId, state: salvataggio, host_id: hostId }).select('game_id'));
}

/** Salva lo stato. Restituisce false se nel frattempo la partita è passata a un'altra scheda. */
export async function salvaStato(gameId: string, hostId: string, salvataggio: SalvataggioHost): Promise<boolean> {
  const righe: unknown[] = esito(
    await db()
      .from('game_state')
      .update({ state: salvataggio, updated_at: new Date().toISOString() })
      .eq('game_id', gameId)
      .eq('host_id', hostId)
      .select('game_id'),
  );
  return righe.length > 0;
}

/** Quale scheda sta conducendo la partita adesso (stringa vuota se nessuna). */
export async function chiConduce(gameId: string): Promise<string> {
  const righe: { host_id: string }[] = esito(await db().from('game_state').select('host_id').eq('game_id', gameId));
  return righe[0]?.host_id ?? '';
}

export async function pubblica(gameId: string, pubblico: PubblicoGioco): Promise<void> {
  esito(await db().from('game_public').update({ state: pubblico }).eq('game_id', gameId).select('game_id'));
}

export interface AzioneRicevuta {
  id: number;
  seat_id: SeatId;
  action: Record<string, unknown>;
}

/** Le mosse dei giocatori arrivate dopo l'ultima già applicata, in ordine. */
export async function leggiAzioni(gameId: string, dopo: number): Promise<AzioneRicevuta[]> {
  return esito(
    await db().from('game_actions').select('id, seat_id, action').eq('game_id', gameId).gt('id', dopo).order('id').limit(200),
  );
}

/** A partita finita le mosse non servono più. */
export async function pulisciAzioni(gameId: string): Promise<void> {
  esito(await db().from('game_actions').delete().eq('game_id', gameId).select('id'));
}
