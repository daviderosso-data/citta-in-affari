// Quello che può fare un giocatore (senza account): cercare una partita con il codice,
// entrare in sala d'attesa, ritrovare la propria pedina dopo una disconnessione.
// Tutto passa da funzioni del database: il giocatore non legge nessuna tabella,
// tranne la vista pubblica della partita (solo nickname e numeri).

import type { Mode } from '../game';
import { cancella, carica, salva } from '../lib/salvataggio';
import { db } from './client';
import type { Identita, StatoPartita } from './tipi';

/** I motivi per cui il database può rifiutare un ingresso, detti in modo comprensibile. */
const MESSAGGI: Record<string, string> = {
  partita_non_trovata: 'Codice non trovato. Controlla di averlo scritto bene.',
  partita_gia_iniziata: 'La partita è già iniziata: chiedi al docente.',
  partita_senza_posti: 'Non ci sono ancora squadre in questa partita: chiedi al docente.',
  nickname_non_valido: 'Il nickname deve avere da 2 a 16 caratteri: lettere, numeri, spazi.',
  nickname_non_ammesso: 'Questo nickname non va bene. Scegline un altro.',
  nickname_occupato: 'Questo nickname è già entrato nella partita. Se sei tu, chiedi al docente.',
  dati_mancanti: 'Scrivi anche nome e cognome: li vede solo il docente.',
  squadra_non_trovata: 'Questa squadra non c\'è più. Scegline un\'altra.',
  token_non_valido: 'Qualcosa non ha funzionato. Ricarica la pagina e riprova.',
  partita_non_in_corso: 'La partita non è in corso.',
  troppe_azioni: 'Piano! Aspetta un momento e riprova.',
  azione_non_valida: 'Questa mossa non è valida.',
  pedina_occupata: 'Questo personaggio l\'ha appena preso un altro: scegline un altro.',
  pedina_non_valida: 'Questa pedina non esiste.',
};

export function messaggioErrore(e: unknown): string {
  const testo = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : '';
  for (const [codice, messaggio] of Object.entries(MESSAGGI)) if (testo.includes(codice)) return messaggio;
  return 'Non riesco a collegarmi. Controlla la connessione e riprova.';
}

export function codicePulito(codice: string): string {
  return codice.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

// Il token di riconnessione: una stringa casuale che resta solo in questo browser.
// Nel database ne finisce soltanto l'impronta.
const chiaveToken = (codice: string) => `citta-in-affari/token/${codicePulito(codice)}`;

function tokenCasuale(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function tokenSalvato(codice: string): string | null {
  return carica<string>(chiaveToken(codice));
}

export interface PartitaTrovata {
  game_id: string;
  modo: Mode;
  stato: StatoPartita;
}

export async function trovaPartita(codice: string): Promise<PartitaTrovata | null> {
  const { data, error } = await db().rpc('trova_partita', { p_codice: codicePulito(codice) });
  if (error) throw error;
  return (data as PartitaTrovata | null) ?? null;
}

/** "Scegli il tuo nome": solo i nickname di chi è nella classe e non è ancora entrato. */
export async function elencoNickname(codice: string): Promise<string[]> {
  const { data, error } = await db().rpc('elenco_nickname', { p_codice: codicePulito(codice) });
  if (error) throw error;
  return (data as string[] | null) ?? [];
}

export async function entraInPartita(
  codice: string,
  dati: { nickname: string; nome?: string; cognome?: string; pedina?: string },
): Promise<Identita> {
  const token = tokenSalvato(codice) ?? tokenCasuale();
  const { data, error } = await db().rpc('entra_in_partita', {
    p_codice: codicePulito(codice),
    p_nickname: dati.nickname,
    p_nome: dati.nome ?? '',
    p_cognome: dati.cognome ?? '',
    p_token: token,
    p_pedina: dati.pedina ?? null,
  });
  if (error) throw error;
  salva(chiaveToken(codice), token);
  return data as Identita;
}

/** Chi era già entrato da questo browser ritrova la sua pedina (oppure null). */
export async function riprendiPartita(codice: string): Promise<Identita | null> {
  const token = tokenSalvato(codice);
  if (!token) return null;
  const { data, error } = await db().rpc('riprendi_partita', { p_codice: codicePulito(codice), p_token: token });
  if (error) throw error;
  return (data as Identita | null) ?? null;
}

export async function esciDallaPartita(codice: string): Promise<void> {
  const token = tokenSalvato(codice);
  if (token) await db().rpc('esci_dalla_partita', { p_codice: codicePulito(codice), p_token: token });
  cancella(chiaveToken(codice));
}

/** In sala d'attesa (partita individuale) il giocatore sceglie personaggio e colore della sua pedina. */
export async function scegliPedina(codice: string, pedina: number): Promise<void> {
  const token = tokenSalvato(codice);
  if (!token) throw new Error('token_non_valido');
  const { error } = await db().rpc('scegli_pedina', { p_codice: codicePulito(codice), p_token: token, p_pedina: pedina });
  if (error) throw error;
}

export function dimenticaPartita(codice: string): void {
  cancella(chiaveToken(codice));
}

// ───────────────────────── Durante la partita ─────────────────────────

/** Le mosse che un giocatore può mandare dal telefono (la pedina la ricava il database dal token). */
export type MossaGiocatore =
  | { type: 'PRONTO' }
  | { type: 'BUY_DECISION'; buy: boolean }
  | { type: 'ANSWER'; choice: number }
  | { type: 'BANK'; amount: number }
  | { type: 'SET_PRICE'; businessId: string; level: number }
  | { type: 'INVEST'; businessId: string; investmentId: string }
  | { type: 'INVEST_ANSWER'; choice: number }
  | { type: 'BID'; businessId: string; amount: number }
  | { type: 'AUCTION_PASS' }
  | { type: 'RAPID_ANSWER'; choice: number };

/** Lascia una mossa per l'host. Se il database la rifiuta, lancia un errore. */
export async function inviaAzione(codice: string, mossa: MossaGiocatore): Promise<void> {
  const token = tokenSalvato(codice);
  if (!token) throw new Error('token_non_valido');
  const { error } = await db().rpc('invia_azione', { p_codice: codicePulito(codice), p_token: token, p_azione: mossa });
  if (error) throw error;
}

/** Il risultato del giocatore a partita finita: lo vede solo lui, grazie al token nel browser. */
export interface MioRisultato {
  posizione: number;
  pedine: number;
  punteggio: number;
  patrimonio: number;
  puntiPatrimonio: number;
  puntiRisposte: number;
  corrette: number;
  domande: number;
  commento: string[];
  argomenti: { topic: string; domande: number; corrette: number }[];
}

/** Null finché il docente non ha salvato i risultati (o se questo telefono non era in partita). */
export async function mioRisultato(codice: string): Promise<MioRisultato | null> {
  const token = tokenSalvato(codice);
  if (!token) return null;
  const { data, error } = await db().rpc('mio_risultato', { p_codice: codicePulito(codice), p_token: token });
  if (error) throw error;
  return (data as MioRisultato | null) ?? null;
}
