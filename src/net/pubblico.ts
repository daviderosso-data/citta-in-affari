// La vista pubblica di una partita (solo nickname e numeri): la leggono i telefoni dei
// giocatori e lo schermo del docente.
//
// Come resta aggiornata:
//   1. si rilegge ogni pochi secondi, così un messaggio perso (rete della scuola, telefono
//      in standby) non lascia nessuno fermo. Ogni pubblicazione ha un numero di versione:
//      se non è cambiato niente la risposta è di pochi byte;
//   2. un "campanello" in tempo reale dice a tutti di rileggere subito: lo suona il database
//      ogni volta che la vista cambia (server/eventi.ts). Il campanello non porta dati: il
//      contenuto arriva solo dalla funzione vista_pubblica.

import { useEffect, useState } from 'react';
import { db } from './client';

const RILETTURA_MS = 3000;

export interface Vista<T> {
  /** Numero di versione: cresce a ogni pubblicazione. */
  v: number;
  stato: T;
  /** Quando è stata pubblicata, sull'orologio di questo dispositivo (Date.now()). */
  pubblicataAlle: number;
}

interface Risposta<T> {
  v: number;
  stato?: T;
  eta?: number;
}

async function leggiVista<T>(gameId: string, dopo: number | null): Promise<Risposta<T> | null> {
  const { data, error } = await db().rpc('vista_pubblica', { p_game: gameId, p_dopo: dopo });
  if (error) throw error;
  return (data as Risposta<T> | null) ?? null;
}

/** Il canale del campanello di una partita. */
export function nomeCanale(gameId: string): string {
  return `partita:${gameId}`;
}

/**
 * La vista pubblica della partita, sempre aggiornata.
 * "undefined" = non ancora letta; "null" = la partita non esiste più.
 */
export function useVista<T>(gameId: string | null): Vista<T> | null | undefined {
  const [letta, setLetta] = useState<{ id: string; vista: Vista<T> | null } | null>(null);

  useEffect(() => {
    if (!gameId) return;
    let vivo = true;
    let versione: number | null = null;
    let inCorso = false;
    let ancora = false;
    const rileggi = async () => {
      // Una lettura alla volta: se nel frattempo suona il campanello, se ne fa un'altra subito dopo.
      if (inCorso) {
        ancora = true;
        return;
      }
      inCorso = true;
      try {
        const r = await leggiVista<T>(gameId, versione);
        if (!vivo) return;
        if (r === null) {
          versione = null;
          setLetta({ id: gameId, vista: null });
        } else if (r.stato !== undefined) {
          versione = r.v;
          setLetta({ id: gameId, vista: { v: r.v, stato: r.stato, pubblicataAlle: Date.now() - (r.eta ?? 0) } });
        }
      } catch {
        // rete assente: si riprova al prossimo giro
      } finally {
        inCorso = false;
        if (ancora && vivo) {
          ancora = false;
          void rileggi();
        }
      }
    };
    void rileggi();
    const timer = setInterval(() => void rileggi(), RILETTURA_MS);

    const smetti = db().ascolta(nomeCanale(gameId), () => void rileggi());

    // Quando il telefono torna dallo standby si rilegge subito.
    const visibile = () => document.visibilityState === 'visible' && void rileggi();
    document.addEventListener('visibilitychange', visibile);

    return () => {
      vivo = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibile);
      smetti();
    };
  }, [gameId]);

  return letta && letta.id === gameId ? letta.vista : undefined;
}

/** Come useVista, ma restituisce solo il contenuto. */
export function usePubblico<T>(gameId: string | null): T | null | undefined {
  const vista = useVista<T>(gameId);
  return vista ? vista.stato : vista;
}
