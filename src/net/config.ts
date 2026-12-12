// Il database è configurato? Si capisce dalle variabili VITE_SUPABASE_* (file .env.local in
// locale, variabili di Railway online). Senza, l'app funziona solo a squadre su un solo schermo.
// Sta in un file a parte per non caricare la libreria di Supabase quando non serve.

export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) ?? '';
/** Solo la chiave pubblica "anon": i dati sono protetti dalle regole RLS del database. */
export const SUPABASE_CHIAVE = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '';

export const databaseAttivo = SUPABASE_URL !== '' && SUPABASE_CHIAVE !== '' && !SUPABASE_URL.includes('xxxxxxxx');
