// Il collegamento a Supabase. Se le variabili VITE_SUPABASE_* mancano, "supabase" è null
// e l'app funziona solo in locale (modalità Squadre senza database).

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { databaseAttivo, SUPABASE_CHIAVE, SUPABASE_URL } from './config';

export const supabase: SupabaseClient | null = databaseAttivo
  ? createClient(SUPABASE_URL, SUPABASE_CHIAVE, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'citta-in-affari/docente' },
    })
  : null;

/** Il client, per il codice che gira solo quando il database è configurato. */
export function db(): SupabaseClient {
  if (!supabase) throw new Error('Database non configurato');
  return supabase;
}
