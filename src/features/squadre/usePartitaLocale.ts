// "Host" della modalità Squadre: tiene lo stato della partita sul PC dell'admin,
// applica le azioni con il motore e salva tutto nel browser a ogni mossa.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { contenutoPartita, type DomandePartita } from '../../content';
import { createGame, pushHistory, reduce, resumeSaved, undoLast } from '../../game';
import type { Action, Content, GameState, HistoryEntry, Rules } from '../../game';
import { cancella, carica, salva } from '../../lib/salvataggio';

// La versione cambia quando cambiano le regole salvate dentro lo stato: una partita
// iniziata con le regole vecchie non si può riprendere con quelle nuove.
const CHIAVE = 'citta-in-affari/squadre/v6';
const CHIAVI_VECCHIE = ['citta-in-affari/squadre/v1', 'citta-in-affari/squadre/v2', 'citta-in-affari/squadre/v3', 'citta-in-affari/squadre/v4', 'citta-in-affari/squadre/v5'];

export interface Squadra {
  id: string;
  name: string;
  /** Nickname dei componenti, facoltativi (serviranno per attribuire i risultati ai singoli). */
  members: string;
  /** Pedina scelta nella sala d'attesa (personaggio + 9 × colore). */
  color?: number;
}

interface Salvataggio {
  v: 1;
  state: GameState;
  history: HistoryEntry[];
  squadre: Squadra[];
  /** La partita nel database, se è stata creata dall'area docente (serve a salvare i risultati). */
  gameId?: string;
  /** Le domande scelte dal docente per questa partita (assenti = quelle già pronte). */
  domande?: DomandePartita | null;
}

/** Un'azione senza l'orario: lo aggiunge l'host. */
type SenzaOrario<T> = T extends unknown ? Omit<T, 'at'> : never;
export type Azione = SenzaOrario<Action>;

export interface PartitaLocale {
  state: GameState;
  content: Content;
  squadre: Squadra[];
  gameId: string | null;
  dispatch: (azione: Azione) => void;
  annulla: () => void;
  puoAnnullare: boolean;
  abbandona: () => void;
}

function caricaSalvataggio(): Salvataggio | null {
  CHIAVI_VECCHIE.forEach(cancella);
  const s = carica<Salvataggio>(CHIAVE);
  if (!s || s.v !== 1 || s.state?.version !== 1 || !Array.isArray(s.squadre)) return null;
  // Il tempo passato a pagina chiusa non deve consumare la partita: si riparte in pausa.
  return { ...s, state: resumeSaved(s.state, Date.now()) };
}

export function usePartitaLocale(): {
  partita: PartitaLocale | null;
  nuova: (squadre: Squadra[], regole: Rules, gameId?: string, domande?: DomandePartita | null) => void;
} {
  const [salvataggio, setSalvataggio] = useState<Salvataggio | null>(caricaSalvataggio);

  useEffect(() => {
    if (salvataggio) salva(CHIAVE, salvataggio);
    else cancella(CHIAVE);
  }, [salvataggio]);

  const nuova = useCallback((squadre: Squadra[], regole: Rules, gameId?: string, domande?: DomandePartita | null) => {
    const seme = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
    const state = createGame(
      regole,
      squadre.map((s) => ({ id: s.id, name: s.name, color: s.color })),
      contenutoPartita(regole.deckId, domande),
      seme,
      Date.now(),
    );
    setSalvataggio({ v: 1, state, history: [], squadre, gameId, domande: domande ?? null });
  }, []);

  const dispatch = useCallback((azione: Azione) => {
    const at = Date.now();
    setSalvataggio((prima) => {
      if (!prima) return prima;
      const action = { ...azione, at } as Action;
      const dopo = reduce(prima.state, action, contenutoPartita(prima.state.rules.deckId, prima.domande));
      if (dopo === prima.state) return prima;
      return { ...prima, state: dopo, history: pushHistory(prima.history, prima.state, action.type) };
    });
  }, []);

  const annulla = useCallback(() => {
    const adesso = Date.now();
    setSalvataggio((prima) => {
      if (!prima) return prima;
      const indietro = undoLast(prima.history, adesso);
      return indietro ? { ...prima, ...indietro } : prima;
    });
  }, []);

  const abbandona = useCallback(() => setSalvataggio(null), []);

  const partita = useMemo<PartitaLocale | null>(() => {
    if (!salvataggio) return null;
    return {
      state: salvataggio.state,
      content: contenutoPartita(salvataggio.state.rules.deckId, salvataggio.domande),
      squadre: salvataggio.squadre,
      gameId: salvataggio.gameId ?? null,
      dispatch,
      annulla,
      puoAnnullare: salvataggio.history.length > 0,
      abbandona,
    };
  }, [salvataggio, dispatch, annulla, abbandona]);

  return { partita, nuova };
}

/** L'ora corrente, aggiornata più volte al secondo: serve ai conti alla rovescia. */
export function useAdesso(ogniMs = 250): number {
  const [adesso, setAdesso] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setAdesso(Date.now()), ogniMs);
    return () => clearInterval(id);
  }, [ogniMs]);
  return adesso;
}
