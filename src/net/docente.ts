// Quello che fa il docente (admin): accesso, classi, studenti, partite e sala d'attesa.
// Il database lascia vedere a ogni docente solo i propri dati (regole RLS).

import { useEffect, useState } from 'react';
import type { DomandaArchivio, DomandaNuova, DomandePartita } from '../content';
import type { Mode, Rules } from '../game';
import { clientDb, db, type Sessione } from './client';
import type { Classe, PartitaDb, Preset, StatoPartita, Studente } from './tipi';

// ───────────────────────── Accesso ─────────────────────────

/** La sessione del docente: "undefined" finché non si sa, "null" se non ha fatto l'accesso. */
export function useSessione(): Sessione | null | undefined {
  const [sessione, setSessione] = useState<Sessione | null | undefined>(clientDb ? undefined : null);
  useEffect(() => {
    if (!clientDb) return;
    let vivo = true;
    void clientDb.verificaSessione().then((s) => vivo && setSessione(s));
    const smetti = clientDb.onSessione((nuova) => vivo && setSessione(nuova));
    return () => {
      vivo = false;
      smetti();
    };
  }, []);
  return sessione;
}

export async function accedi(email: string, password: string): Promise<void> {
  const { error } = await db().accedi(email.trim(), password);
  if (error) throw error;
}

export async function esci(): Promise<void> {
  await db().esci();
}

/** Crea l'account docente, o gli dà una password nuova (serve il codice CODICE_DOCENTE del server). */
export async function registraDocente(codice: string, email: string, password: string): Promise<{ nuovo: boolean }> {
  const { data, error } = await db().chiama<{ nuovo: boolean }>('/registrazione', { codice: codice.trim(), email: email.trim(), password });
  if (error) throw error;
  return { nuovo: data?.nuovo ?? false };
}

/** Si può creare l'account docente da questa pagina? Solo se sul server c'è CODICE_DOCENTE. */
export async function registrazioneAperta(): Promise<boolean> {
  try {
    const r = await fetch('/api/stato');
    return ((await r.json()) as { registrazione?: boolean }).registrazione === true;
  } catch {
    return false;
  }
}

/** Un errore del database detto in modo comprensibile. */
export function messaggioDocente(e: unknown): string {
  const testo = typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);
  if (testo.includes('credenziali_errate')) return 'Email o password non corrette.';
  if (testo.includes('troppi_tentativi')) return 'Troppi tentativi: aspetta qualche minuto e riprova.';
  if (testo.includes('codice_errato')) return 'Il codice non è giusto: è quello scritto in CODICE_DOCENTE su Railway.';
  if (testo.includes('registrazione_chiusa')) return 'Per creare l\'account serve la variabile CODICE_DOCENTE sul server.';
  if (testo.includes('password_corta')) return 'La password deve avere almeno 10 caratteri.';
  if (testo.includes('email_non_valida')) return 'Controlla l\'email.';
  if (testo.includes('students_nickname_unico')) return 'In questa classe c\'è già uno studente con questo nickname.';
  if (testo.includes('students_nickname_valido')) return 'Il nickname deve avere da 2 a 16 caratteri: lettere, numeri, spazi.';
  if (testo.includes('classes_nome_unico')) return 'Hai già una classe con questo nome.';
  if (testo.includes('rule_presets_nome_unico')) return 'Hai già un preset con questo nome.';
  if (testo.includes('game_members_game_id_student_id_key')) return 'Questo studente è già nella partita.';
  if (testo.includes('game_seats_personaggio_unico') || testo.includes('pedina_occupata')) return 'Questo personaggio è già di un altro giocatore: scegline un altro.';
  if (testo.includes('domande_troppe')) return 'Hai già 3.000 domande: cancellane qualcuna prima di aggiungerne altre.';
  if (testo.includes('domande_')) return 'Una domanda non rispetta i limiti (testo, risposte o spiegazione troppo lunghi).';
  if (testo.includes('rete_assente') || testo.includes('database_assente')) return 'Non riesco a collegarmi al server. Controlla la connessione.';
  return `Operazione non riuscita: ${testo}`;
}

function esito<T>(risposta: { data: T | null; error: unknown }): T {
  if (risposta.error) throw risposta.error;
  return risposta.data as T;
}

// ───────────────────────── Classi e studenti ─────────────────────────

export async function elencoClassi(): Promise<Classe[]> {
  return esito(await db().from('classes').select('id, name, created_at').order('name'));
}

export async function creaClasse(name: string): Promise<Classe> {
  return esito(await db().from('classes').insert({ name: name.trim() }).select('id, name, created_at').single());
}

export async function rinominaClasse(id: string, name: string): Promise<void> {
  esito(await db().from('classes').update({ name: name.trim() }).eq('id', id).select('id'));
}

/** Cancellazione definitiva: studenti, partite e risultati della classe spariscono con lei. */
export async function cancellaClasse(id: string): Promise<void> {
  esito(await db().from('classes').delete().eq('id', id).select('id'));
}

const CAMPI_STUDENTE = 'id, class_id, nickname, first_name, last_name';

export async function elencoStudenti(classId: string): Promise<Studente[]> {
  return esito(await db().from('students').select(CAMPI_STUDENTE).eq('class_id', classId).order('nickname'));
}

export async function aggiungiStudente(
  classId: string,
  dati: { nickname: string; first_name: string; last_name: string },
): Promise<Studente> {
  return esito(
    await db()
      .from('students')
      .insert({ class_id: classId, nickname: pulito(dati.nickname), first_name: pulito(dati.first_name), last_name: pulito(dati.last_name) })
      .select(CAMPI_STUDENTE)
      .single(),
  );
}

export async function aggiornaStudente(
  id: string,
  dati: Partial<{ nickname: string; first_name: string; last_name: string }>,
): Promise<void> {
  const puliti = Object.fromEntries(Object.entries(dati).map(([k, v]) => [k, pulito(v)]));
  esito(await db().from('students').update(puliti).eq('id', id).select('id'));
}

/** Cancellazione definitiva dello studente, con partecipazioni e risultati. */
export async function cancellaStudente(id: string): Promise<void> {
  esito(await db().from('students').delete().eq('id', id).select('id'));
}

function pulito(testo: string): string {
  return testo.replace(/\s+/g, ' ').trim();
}

// ───────────────────────── Preset di regole ─────────────────────────

export async function elencoPreset(mode: Mode): Promise<Preset[]> {
  return esito(await db().from('rule_presets').select('id, name, mode, rules').eq('mode', mode).order('name'));
}

export async function salvaPreset(name: string, mode: Mode, rules: Rules): Promise<Preset> {
  return esito(await db().from('rule_presets').insert({ name: name.trim(), mode, rules }).select('id, name, mode, rules').single());
}

export async function cancellaPreset(id: string): Promise<void> {
  esito(await db().from('rule_presets').delete().eq('id', id).select('id'));
}

// ───────────────────────── Partite ─────────────────────────

const CAMPI_PARTITA = 'id, class_id, code, mode, rules, seats_max, status, created_at, started_at, ended_at';

export async function elencoPartite(): Promise<PartitaDb[]> {
  return esito(await db().from('games').select(CAMPI_PARTITA).order('created_at', { ascending: false }).limit(30));
}

/** Una partita sola, con le domande scelte (nell'elenco non servono e peserebbero troppo). */
export async function leggiPartita(id: string): Promise<PartitaDb | null> {
  return esito(await db().from('games').select(`${CAMPI_PARTITA}, domande`).eq('id', id).maybeSingle());
}

/**
 * Crea la partita e apre la sala d'attesa. In Squadre le squadre nascono subito, con il loro
 * nome; in Individuale le pedine nascono quando i giocatori entrano.
 */
export async function creaPartita(dati: {
  classId: string;
  mode: Mode;
  rules: Rules;
  seatsMax: number;
  squadre?: string[];
  domande?: DomandePartita;
}): Promise<PartitaDb> {
  const partita: PartitaDb = esito(
    await db()
      .from('games')
      .insert({ class_id: dati.classId, mode: dati.mode, rules: dati.rules, seats_max: dati.seatsMax, domande: dati.domande ?? null })
      .select(CAMPI_PARTITA)
      .single(),
  );
  if (dati.mode === 'squadre' && dati.squadre) {
    esito(
      await db()
        .from('game_seats')
        .insert(dati.squadre.map((name, position) => ({ game_id: partita.id, position, name })))
        .select('id'),
    );
  }
  return partita;
}

export async function cambiaStato(id: string, status: StatoPartita): Promise<void> {
  const quando = new Date().toISOString();
  const campi =
    status === 'in_corso' ? { status, started_at: quando } : status === 'finita' ? { status, ended_at: quando } : { status };
  esito(await db().from('games').update(campi).eq('id', id).select('id'));
}

export async function cancellaPartita(id: string): Promise<void> {
  esito(await db().from('games').delete().eq('id', id).select('id'));
}

// ───────────────────────── Archivio delle domande ─────────────────────────

const CAMPI_DOMANDA = 'id, tipo, difficolta, argomento, testo, opzioni, corretta, spiegazione';
/** Quante domande per richiesta (il server ne accetta al massimo 500). */
const BLOCCO_DOMANDE = 200;

export async function elencoDomande(): Promise<DomandaArchivio[]> {
  const tutte: DomandaArchivio[] = [];
  // Il server restituisce al massimo 500 righe per volta: si leggono a pagine, in ordine di inserimento.
  for (let dopo = 0; ; ) {
    const pagina: (DomandaArchivio & { n: number })[] = esito(
      await db().from('domande').select(`${CAMPI_DOMANDA}, n`).gt('n', dopo).order('n').limit(500),
    );
    tutte.push(...pagina.map(({ n: _, ...d }) => d));
    if (pagina.length < 500) return tutte;
    dopo = Number(pagina[pagina.length - 1].n);
  }
}

/** Aggiunge domande già controllate, a blocchi. Restituisce quante ne ha aggiunte. */
export async function aggiungiDomande(domande: DomandaNuova[], fatto?: (n: number) => void): Promise<number> {
  let n = 0;
  for (let i = 0; i < domande.length; i += BLOCCO_DOMANDE) {
    const blocco = domande.slice(i, i + BLOCCO_DOMANDE);
    esito(await db().from('domande').insert(blocco).select('id'));
    n += blocco.length;
    fatto?.(n);
  }
  return n;
}

export async function aggiornaDomanda(id: string, d: DomandaNuova): Promise<void> {
  esito(await db().from('domande').update({ ...d }).eq('id', id).select('id'));
}

export async function cancellaDomande(ids: string[]): Promise<void> {
  for (let i = 0; i < ids.length; i += BLOCCO_DOMANDE) {
    esito(await db().from('domande').delete().in('id', ids.slice(i, i + BLOCCO_DOMANDE)).select('id'));
  }
}

// ───────────────────────── Sala d'attesa ─────────────────────────

/** Una persona in sala d'attesa, come la vede il docente. */
export interface MembroDocente {
  id: string;
  seat_id: string;
  student_id: string;
  /** false per chi è stato aggiunto dal docente e non usa un telefono. */
  conTelefono: boolean;
}

export async function elencoMembri(gameId: string): Promise<MembroDocente[]> {
  const righe: Array<{ id: string; seat_id: string; student_id: string; token_hash: string | null }> = esito(
    await db().from('game_members').select('id, seat_id, student_id, token_hash').eq('game_id', gameId),
  );
  return righe.map((r) => ({ id: r.id, seat_id: r.seat_id, student_id: r.student_id, conTelefono: r.token_hash !== null }));
}

/** Toglie una persona dalla sala d'attesa (lo studente resta nella classe). */
export async function espelliMembro(memberId: string): Promise<void> {
  esito(await db().from('game_members').delete().eq('id', memberId).select('id'));
}

export async function spostaMembro(memberId: string, seatId: string): Promise<void> {
  esito(await db().from('game_members').update({ seat_id: seatId }).eq('id', memberId).select('id'));
}

/** Il docente aggiunge a una squadra uno studente che non usa il telefono. */
export async function aggiungiMembro(gameId: string, seatId: string, studentId: string): Promise<void> {
  esito(await db().from('game_members').insert({ game_id: gameId, seat_id: seatId, student_id: studentId }).select('id'));
}

/** Il docente cambia personaggio e colore di una pedina (personaggio + 9 × colore). */
export async function cambiaPedina(seatId: string, pedina: number): Promise<void> {
  esito(await db().from('game_seats').update({ pedina }).eq('id', seatId).select('id'));
}

export async function rinominaPedina(seatId: string, name: string): Promise<void> {
  esito(await db().from('game_seats').update({ name: name.trim().slice(0, 18) }).eq('id', seatId).select('id'));
}
