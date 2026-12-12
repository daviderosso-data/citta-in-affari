// La vista pubblica di una partita (solo nickname e numeri): la leggono i telefoni dei
// giocatori e lo schermo del docente.
//
// Come resta aggiornata:
//   1. si rilegge ogni pochi secondi, così un messaggio perso (rete della scuola, telefono
//      in standby) non lascia nessuno fermo;
//   2. un "campanello" in tempo reale dice a tutti di rileggere subito. Il campanello non
//      porta dati: anche se qualcuno lo suonasse a vuoto, il contenuto arriva solo dal database.

import { useEffect, useState } from 'react';
import { db } from './supabase';

const RILETTURA_MS = 3000;

export async function leggiPubblico<T>(gameId: string): Promise<T | null> {
  const { data, error } = await db().rpc('stato_pubblico', { p_game: gameId });
  if (error) throw error;
  return (data as T | null) ?? null;
}

/**
 * Lo stato pubblico della partita, sempre aggiornato.
 * "undefined" = non ancora letto; "null" = la partita non esiste più.
 * Con "host" (lo schermo del docente) si ascoltano anche i cambiamenti del database e si
 * suona il campanello per i telefoni.
 */
export function usePubblico<T>(gameId: string | null, host = false): T | null | undefined {
  const [stato, setStato] = useState<{ id: string; valore: T | null } | null>(null);

  useEffect(() => {
    if (!gameId) return;
    let vivo = true;
    const rileggi = () =>
      leggiPubblico<T>(gameId).then(
        (valore) => {
          if (vivo) setStato((prima) => (prima && prima.id === gameId && uguali(prima.valore, valore) ? prima : { id: gameId, valore }));
        },
        () => undefined, // rete assente: si riprova al prossimo giro
      );
    void rileggi();
    const timer = setInterval(rileggi, RILETTURA_MS);

    const canale = db().channel(`partita:${gameId}`);
    canale.on('broadcast', { event: 'rileggi' }, () => void rileggi());
    if (host) {
      canale.on('postgres_changes', { event: '*', schema: 'public', table: 'game_public', filter: `game_id=eq.${gameId}` }, () => {
        void rileggi();
        void canale.send({ type: 'broadcast', event: 'rileggi', payload: {} });
      });
    }
    canale.subscribe();

    // Quando il telefono torna dallo standby si rilegge subito.
    const visibile = () => document.visibilityState === 'visible' && void rileggi();
    document.addEventListener('visibilitychange', visibile);

    return () => {
      vivo = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibile);
      void db().removeChannel(canale);
    };
  }, [gameId, host]);

  return stato && stato.id === gameId ? stato.valore : undefined;
}

function uguali(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
