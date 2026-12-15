// Verifica della sicurezza del database, sul database LOCALE (npm run db -- avvia).
// I test accendono il server dell'app (server/api.ts) su una porta libera e gli parlano come
// fanno i telefoni e lo schermo del docente. Se il database locale è spento, o l'indirizzo in
// .env.local non è su questo computer, i test si saltano: non toccano mai il database online.

import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { creaApi, type Api } from '../../server/api';
import { regoleDefault } from '../content';
import { ClientDb } from './client';

function leggi(file: string): string {
  try {
    return readFileSync(new URL(file, import.meta.url), 'utf8');
  } catch {
    return '';
  }
}

const url = /^DATABASE_URL=(.*)$/m.exec(leggi('../../.env.local'))?.[1]?.trim() ?? '';
const locale = /^postgres(ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):/.test(url);

/** Le password dei due docenti di prova stanno solo in db/seed.sql (ignorato da git). */
function passwordDiProva(email: string): string | null {
  return new RegExp(`--\\s+${email.replace('.', '\\.')} / (\\S+)`).exec(leggi('../../db/seed.sql'))?.[1] ?? null;
}

const pw1 = passwordDiProva('docente@citta.test');
const pw2 = passwordDiProva('altro@citta.test');
/** Il codice per creare l'account docente, solo per questi test. */
const CODICE = `prova-${Date.now()}-codice`;

async function acceso(): Promise<boolean> {
  if (!locale || !pw1 || !pw2) return false;
  const c = new pg.Client({ connectionString: url, connectionTimeoutMillis: 1500 });
  try {
    await c.connect();
    return true;
  } catch {
    return false;
  } finally {
    await c.end().catch(() => undefined);
  }
}

const pronto = await acceso();
let base = '';
const nuovo = () => new ClientDb(base, null);
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');

describe.skipIf(!pronto)('database: sicurezza e sala d\'attesa (database locale)', () => {
  let api: Api;
  let server: Server;
  let anon: ClientDb;
  let docente: ClientDb;
  let altro: ClientDb;
  let classe: string;

  async function partita(mode: 'squadre' | 'individuale', seatsMax: number, squadre: string[] = []) {
    const { data, error } = await docente
      .from('games')
      .insert({ class_id: classe, mode, rules: regoleDefault(mode), seats_max: seatsMax })
      .select('id, code, status')
      .single();
    expect(error).toBeNull();
    if (squadre.length > 0) {
      const r = await docente.from('game_seats').insert(squadre.map((name, position) => ({ game_id: data!.id, position, name })));
      expect(r.error).toBeNull();
    }
    return data as { id: string; code: string; status: string };
  }

  const entra = (codice: string, nickname: string, t: string, extra: Record<string, unknown> = {}) =>
    anon.rpc('entra_in_partita', { p_codice: codice, p_nickname: nickname, p_nome: '', p_cognome: '', p_token: t, ...extra });

  beforeAll(async () => {
    api = await creaApi({ databaseUrl: url, codiceDocente: CODICE, log: () => undefined });
    server = createServer((req, res) => void api.gestisci(req, res).then((fatto) => fatto || res.writeHead(404).end()));
    await new Promise<void>((fatto) => server.listen(0, '127.0.0.1', fatto));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    anon = nuovo();
    docente = nuovo();
    altro = nuovo();
    expect((await docente.accedi('docente@citta.test', pw1!)).error).toBeNull();
    expect((await altro.accedi('altro@citta.test', pw2!)).error).toBeNull();
    // Una classe nuova a ogni esecuzione: i test non dipendono da quelli precedenti.
    const nome = `Test ${Date.now()}`;
    const c = await docente.from('classes').insert({ name: nome }).select('id').single();
    expect(c.error).toBeNull();
    classe = c.data!.id;
    const s = await docente.from('students').insert([
      { class_id: classe, nickname: 'Leo', first_name: 'Leonardo', last_name: 'Segretissimo' },
      { class_id: classe, nickname: 'Sara', first_name: 'Sara', last_name: 'Riservatini' },
      { class_id: classe, nickname: 'Mati', first_name: 'Matilde', last_name: 'Nascostelli' },
    ]);
    expect(s.error).toBeNull();
  });

  it('chi non ha fatto l\'accesso non legge e non scrive nessuna tabella', async () => {
    for (const tabella of [
      'admins', 'classes', 'students', 'rule_presets', 'games', 'game_seats', 'game_members',
      'game_public', 'blocked_words', 'game_state', 'game_actions', 'seat_results', 'answers', 'domande',
    ]) {
      const { data, error } = await anon.from(tabella).select('*').limit(5);
      expect(error !== null || (data ?? []).length === 0, `lettura di ${tabella}`).toBe(true);
    }
    expect((await anon.from('students').insert({ class_id: classe, nickname: 'Intruso', first_name: 'x', last_name: 'y' })).error).not.toBeNull();
    expect((await anon.from('classes').insert({ name: 'Intrusa' })).error).not.toBeNull();
    const cancellati = await anon.from('students').delete().eq('class_id', classe).select('id');
    expect(cancellati.error !== null || (cancellati.data ?? []).length === 0).toBe(true);
    expect((await docente.from('students').select('id').eq('class_id', classe)).data).toHaveLength(3);
  });

  it('non ci si può registrare da soli come docente: serve il codice del server', async () => {
    const email = `intruso${Date.now()}@citta.test`;
    const senza = await nuovo().chiama('/registrazione', { codice: 'indovino', email, password: token() });
    expect(senza.error?.message).toBe('codice_errato');
    expect((await nuovo().accedi(email, 'qualsiasi-cosa')).error?.message).toBe('credenziali_errate');
    // Con il codice giusto l'account nasce, e con lo stesso codice si può cambiare la password.
    const io = nuovo();
    expect((await io.chiama('/registrazione', { codice: CODICE, email, password: 'corta' })).error?.message).toBe('password_corta');
    expect((await io.chiama('/registrazione', { codice: CODICE, email, password: 'una-password-lunga' })).data).toEqual({ ok: true, nuovo: true });
    expect((await io.accedi(email, 'una-password-lunga')).error).toBeNull();
    expect((await io.from('classes').select('id')).data).toEqual([]);
    expect((await io.chiama('/registrazione', { codice: CODICE, email, password: 'unaltra-password' })).data).toEqual({ ok: true, nuovo: false });
    // La vecchia sessione si chiude; la vecchia password non vale più.
    expect((await io.from('classes').select('id')).error?.message).toBe('sessione_scaduta');
    expect(io.sessioneAttuale).toBeNull();
    expect((await nuovo().accedi(email, 'una-password-lunga')).error?.message).toBe('credenziali_errate');
    expect((await nuovo().accedi(email.toUpperCase(), 'unaltra-password')).error).toBeNull();
  });

  it('password sbagliata, gettone inventato, tabelle interne: niente da fare', async () => {
    expect((await nuovo().accedi('docente@citta.test', 'sbagliata')).error?.message).toBe('credenziali_errate');
    const falso = new ClientDb(base, { leggi: () => JSON.stringify({ token: token(), user: { id: 'x', email: 'x' } }), scrivi: () => undefined });
    expect((await falso.from('classes').select('id')).error?.message).toBe('sessione_scaduta');
    for (const tabella of ['users', 'auth.users', 'sessioni', 'interno.sessioni', 'migrazioni']) {
      expect((await docente.from(tabella).select('*')).error?.message, tabella).toBe('tabella non valida');
    }
    // Le funzioni interne non si chiamano, quelle del docente non le chiama un giocatore.
    expect((await anon.rpc('nuovo_admin')).error).not.toBeNull();
    expect((await anon.rpc('classifica_classe', { p_class: classe, p_modo: 'squadre' })).error?.message).toContain('permission denied');
    expect((await docente.rpc('pg_sleep', { seconds: 1 })).error).not.toBeNull();
  });

  it('il campanello si apre solo su canali di partita', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    const ac = new AbortController();
    const r = await fetch(`${base}/api/eventi?canale=partita:${g.id}`, { signal: ac.signal });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    // Cambia la vista pubblica (si rinomina una squadra): il campanello suona.
    const lettore = r.body!.getReader();
    const primo = await lettore.read(); // "retry: 3000"
    expect(new TextDecoder().decode(primo.value)).toContain('retry');
    const sedia = (await docente.from('game_seats').select('id').eq('game_id', g.id).limit(1)).data![0].id;
    await docente.from('game_seats').update({ name: 'Verdi' }).eq('id', sedia).select('id');
    const suono = await lettore.read();
    expect(new TextDecoder().decode(suono.value)).toContain('data: rileggi');
    ac.abort();
    expect((await fetch(`${base}/api/eventi?canale=tutto`)).status).toBe(400);
  });

  it('un docente non vede e non tocca i dati di un altro docente', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    expect((await altro.from('classes').select('id').eq('id', classe)).data).toHaveLength(0);
    expect((await altro.from('students').select('id').eq('class_id', classe)).data).toHaveLength(0);
    expect((await altro.from('games').select('id').eq('id', g.id)).data).toHaveLength(0);
    expect((await altro.from('game_public').select('game_id').eq('game_id', g.id)).data).toHaveLength(0);
    expect((await altro.from('game_seats').select('id').eq('game_id', g.id)).data).toHaveLength(0);
    // Non può nemmeno creare una partita sulla classe di un altro, né aggiungerci studenti.
    expect((await altro.from('games').insert({ class_id: classe, mode: 'squadre', rules: {}, seats_max: 2 })).error).not.toBeNull();
    expect((await altro.from('students').insert({ class_id: classe, nickname: 'Spia', first_name: 'a', last_name: 'b' })).error).not.toBeNull();
    expect((await altro.from('classes').update({ name: 'Rubata' }).eq('id', classe).select('id')).data).toHaveLength(0);
    expect((await altro.from('students').delete().eq('class_id', classe).select('id')).data).toHaveLength(0);
  });

  it('archivio domande: ognuno vede e cambia solo le sue, e il database controlla i limiti', async () => {
    const domanda = {
      tipo: 'raffica', difficolta: 'facile', argomento: 'percentuali', testo: `Quanto è il 10% di 70 €? (${Date.now()})`,
      opzioni: ['7 €', '10 €', '17 €', '63 €'], corretta: 0, spiegazione: '70 ÷ 10 = 7.',
    };
    const mia = await docente.from('domande').insert(domanda).select('id, n').single();
    expect(mia.error).toBeNull();
    const id = mia.data!.id as string;
    expect((await anon.from('domande').select('id').eq('id', id)).data ?? []).toHaveLength(0);
    expect((await anon.from('domande').insert(domanda)).error).not.toBeNull();
    expect((await altro.from('domande').select('id').eq('id', id)).data).toHaveLength(0);
    expect((await altro.from('domande').update({ testo: 'Rubata?' }).eq('id', id).select('id')).data).toHaveLength(0);
    expect((await altro.from('domande').delete().eq('id', id).select('id')).data).toHaveLength(0);
    // Limiti: testo della raffica, numero e lunghezza delle risposte, risposta giusta che esiste.
    const sbagliate = [
      { testo: 'x'.repeat(81) },
      { opzioni: ['7 €'] },
      { opzioni: ['7 €', 'una risposta lunghissima, troppo'] },
      { opzioni: ['7 €', ''] },
      { corretta: 4 },
      { argomento: 'storia' },
      { difficolta: 'media' },
    ];
    for (const x of sbagliate) expect((await docente.from('domande').insert({ ...domanda, ...x })).error, JSON.stringify(x)).not.toBeNull();
    const lunga = await docente.from('domande').insert({ ...domanda, tipo: 'imprevisto', testo: 'x'.repeat(200) }).select('id').single();
    expect(lunga.error).toBeNull();
    // La domanda di prova non resta nell'archivio del docente di prova (finirebbe nelle sue partite).
    expect((await docente.from('domande').delete().eq('id', lunga.data!.id).select('id')).data).toHaveLength(1);
    // Le domande scelte si salvano con la partita e le legge solo il suo docente.
    const g = await docente
      .from('games')
      .insert({ class_id: classe, mode: 'individuale', rules: regoleDefault('individuale'), seats_max: 9, domande: { imprevisto: [], fornitore: [], raffica: [{ id }] } })
      .select('id, domande')
      .single();
    expect(g.error).toBeNull();
    expect(g.data!.domande).toEqual({ imprevisto: [], fornitore: [], raffica: [{ id }] });
    expect((await altro.from('games').select('domande').eq('id', g.data!.id)).data).toHaveLength(0);
    expect((await docente.from('domande').delete().eq('id', id).select('id')).data).toHaveLength(1);
  });

  it('il codice della partita lo sceglie il database: 6 caratteri senza lettere ambigue', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    expect(g.code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(g.status).toBe('attesa');
    expect((await anon.rpc('trova_partita', { p_codice: 'ZZZZZZ' })).data).toBeNull();
    const trovata = await anon.rpc('trova_partita', { p_codice: ` ${g.code.toLowerCase()} ` });
    expect(trovata.data).toEqual({ game_id: g.id, modo: 'squadre', stato: 'attesa' });
  });

  it('"scegli il tuo nome" mostra solo i nickname; la vista pubblica non contiene nomi e cognomi', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    const elenco = await anon.rpc('elenco_nickname', { p_codice: g.code });
    expect(elenco.data).toEqual(['Leo', 'Mati', 'Sara']);

    const t = token();
    const io = await entra(g.code, 'leo', t);
    expect(io.error).toBeNull();
    expect(io.data).toMatchObject({ game_id: g.id, nickname: 'Leo', modo: 'squadre', stato: 'attesa' });
    expect(Object.keys(io.data).sort()).toEqual(['game_id', 'member_id', 'modo', 'nickname', 'seat_id', 'stato']);

    // Chi è entrato sparisce dall'elenco dei nomi da scegliere.
    expect((await anon.rpc('elenco_nickname', { p_codice: g.code })).data).toEqual(['Mati', 'Sara']);

    const pubblico = await anon.rpc('stato_pubblico', { p_game: g.id });
    const testo = JSON.stringify(pubblico.data);
    expect(testo).toContain('Leo');
    for (const riservato of ['Leonardo', 'Segretissimo', 'Riservatini', 'Nascostelli', t]) expect(testo).not.toContain(riservato);
    expect(pubblico.data.fase).toBe('attesa');
    expect(pubblico.data.pedine.map((p: { nome: string }) => p.nome)).toEqual(['Rossi', 'Blu']);
    // Senza l'identificativo giusto non si legge niente.
    expect((await anon.rpc('stato_pubblico', { p_game: crypto.randomUUID() })).data).toBeNull();
  });

  it('nel database finisce solo l\'impronta del token; con il token si ritrova la pedina', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    const t = token();
    const io = await entra(g.code, 'Sara', t);
    const righe = await docente.from('game_members').select('token_hash').eq('id', io.data.member_id);
    expect(righe.data![0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(righe.data![0].token_hash).not.toBe(t);

    // Stesso telefono: stessa pedina, anche riprovando a entrare.
    expect((await entra(g.code, 'Sara', t)).data.member_id).toBe(io.data.member_id);
    expect((await anon.rpc('riprendi_partita', { p_codice: g.code, p_token: t })).data.member_id).toBe(io.data.member_id);
    expect((await anon.rpc('riprendi_partita', { p_codice: g.code, p_token: token() })).data).toBeNull();
    // Un altro telefono non può prendere lo stesso nickname.
    expect((await entra(g.code, 'Sara', token())).error?.message).toContain('nickname_occupato');
    // Token troppo corto.
    expect((await entra(g.code, 'Mati', 'corto')).error?.message).toContain('token_non_valido');
  });

  it('chi è nuovo deve scrivere nome e cognome; il nickname viene controllato', async () => {
    const g = await partita('individuale', 9);
    expect((await entra(g.code, 'Nuovo', token())).error?.message).toContain('dati_mancanti');
    expect((await entra(g.code, 'x', token())).error?.message).toContain('nickname_non_valido');
    expect((await entra(g.code, 'troppo lungo per un nickname', token())).error?.message).toContain('nickname_non_valido');
    expect((await entra(g.code, '<b>ciao</b>', token())).error?.message).toContain('nickname_non_valido');
    expect((await entra(g.code, 'M3rd4', token(), { p_nome: 'A', p_cognome: 'B' })).error?.message).toContain('nickname_non_ammesso');
    expect((await entra('ZZZZZZ', 'Leo', token())).error?.message).toContain('partita_non_trovata');

    const io = await entra(g.code, '  Pippo   99 ', token(), { p_nome: ' Filippo ', p_cognome: 'Inventato' });
    expect(io.error).toBeNull();
    expect(io.data.nickname).toBe('Pippo 99');
    // Il docente vede nome e cognome; lo studente resta nella classe per le prossime partite.
    const studente = await docente.from('students').select('nickname, first_name, last_name').eq('class_id', classe).eq('nickname', 'Pippo 99');
    expect(studente.data).toEqual([{ nickname: 'Pippo 99', first_name: 'Filippo', last_name: 'Inventato' }]);
    await docente.from('students').delete().eq('class_id', classe).eq('nickname', 'Pippo 99');
  });

  it('Individuale: una pedina a testa, poi ci si mette in coppia', async () => {
    const g = await partita('individuale', 2);
    const a = await entra(g.code, 'Leo', token());
    const b = await entra(g.code, 'Sara', token());
    const c = await entra(g.code, 'Mati', token());
    expect(new Set([a.data.seat_id, b.data.seat_id]).size).toBe(2);
    expect([a.data.seat_id, b.data.seat_id]).toContain(c.data.seat_id);
    const pubblico = (await anon.rpc('stato_pubblico', { p_game: g.id })).data;
    expect(pubblico.pedine).toHaveLength(2);
    expect(pubblico.pedine.map((p: { membri: unknown[] }) => p.membri.length).sort()).toEqual([1, 2]);
  });

  it('Individuale: ognuno sceglie la sua pedina, ma un personaggio preso non si può prendere', async () => {
    const g = await partita('individuale', 9);
    const tLeo = token();
    const tSara = token();
    await entra(g.code, 'Leo', tLeo);
    await entra(g.code, 'Sara', tSara);
    const scegli = (t: string, pedina: number) => anon.rpc('scegli_pedina', { p_codice: g.code, p_token: t, p_pedina: pedina });
    const pedine = async () => (await anon.rpc('stato_pubblico', { p_game: g.id })).data.pedine as Array<{ pedina: number; membri: Array<{ nickname: string }> }>;
    // Senza scelta: il primo personaggio libero, nel colore di base.
    expect((await pedine()).map((p) => p.pedina)).toEqual([0, 1]);

    // Leo prende la stella (4) nel terzo colore: 4 + 9 × 2 = 22.
    expect((await scegli(tLeo, 22)).error).toBeNull();
    // Sara non può prendere la stella, in nessun colore; un altro personaggio sì.
    expect((await scegli(tSara, 4)).error?.message).toContain('pedina_occupata');
    expect((await scegli(tSara, 31)).error?.message).toContain('pedina_occupata');
    expect((await scegli(tSara, 8)).error).toBeNull();
    const dopo = await pedine();
    expect(dopo.find((p) => p.membri[0].nickname === 'Leo')!.pedina).toBe(22);
    expect(dopo.find((p) => p.membri[0].nickname === 'Sara')!.pedina).toBe(8);

    // Numeri inventati, token sbagliato, partita già iniziata: niente da fare.
    expect((await scegli(tLeo, 36)).error?.message).toContain('pedina_non_valida');
    expect((await scegli(token(), 3)).error?.message).toContain('partita_non_trovata');
    // Un nuovo arrivato riceve il primo personaggio ancora libero.
    await entra(g.code, 'Mati', token());
    expect((await pedine()).map((p) => p.pedina % 9).sort()).toEqual([0, 4, 8]);
    // Anche il docente non può dare a due pedine lo stesso personaggio.
    const seats = (await docente.from('game_seats').select('id, pedina').eq('game_id', g.id)).data as Array<{ id: string; pedina: number }>;
    const altra = seats.find((s) => s.pedina !== 22)!;
    expect((await docente.from('game_seats').update({ pedina: 13 }).eq('id', altra.id).select('id')).error?.message).toContain('game_seats_personaggio_unico');

    await docente.from('games').update({ status: 'in_corso' }).eq('id', g.id);
    expect((await scegli(tLeo, 5)).error?.message).toContain('partita_non_trovata');
  });

  it('Squadre: si entra nella squadra scelta, e solo in una squadra di questa partita', async () => {
    const g = await partita('squadre', 3, ['Rossi', 'Blu', 'Verdi']);
    const altra = await partita('squadre', 2, ['Gialli', 'Viola']);
    const pedine = (await anon.rpc('stato_pubblico', { p_game: g.id })).data.pedine as Array<{ id: string; nome: string }>;
    const verdi = pedine.find((p) => p.nome === 'Verdi')!.id;
    expect((await entra(g.code, 'Leo', token(), { p_pedina: verdi })).data.seat_id).toBe(verdi);
    const estranea = (await anon.rpc('stato_pubblico', { p_game: altra.id })).data.pedine[0].id;
    expect((await entra(g.code, 'Sara', token(), { p_pedina: estranea })).error?.message).toContain('squadra_non_trovata');
    // Senza scelta: la squadra con meno persone.
    const sara = await entra(g.code, 'Sara', token());
    expect(sara.data.seat_id).not.toBe(verdi);
  });

  it('il docente rinomina, sposta ed espelle: la sala d\'attesa si aggiorna', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    const pedine = (await anon.rpc('stato_pubblico', { p_game: g.id })).data.pedine as Array<{ id: string }>;
    const t = token();
    const io = await entra(g.code, 'Leo', t, { p_pedina: pedine[0].id });
    const nick = async () => JSON.stringify((await anon.rpc('stato_pubblico', { p_game: g.id })).data);

    const membro = await docente.from('game_members').select('student_id').eq('id', io.data.member_id).single();
    expect((await docente.from('students').update({ nickname: 'Leone' }).eq('id', membro.data!.student_id)).error).toBeNull();
    expect(await nick()).toContain('Leone');
    // Un nickname offensivo o non valido è rifiutato anche se lo scrive il docente? Quello non valido sì.
    expect((await docente.from('students').update({ nickname: '!' }).eq('id', membro.data!.student_id)).error).not.toBeNull();

    expect((await docente.from('game_members').update({ seat_id: pedine[1].id }).eq('id', io.data.member_id)).error).toBeNull();
    const dopo = (await anon.rpc('stato_pubblico', { p_game: g.id })).data.pedine as Array<{ id: string; membri: unknown[] }>;
    expect(dopo.find((p) => p.id === pedine[1].id)!.membri).toHaveLength(1);

    expect((await docente.from('game_members').delete().eq('id', io.data.member_id)).error).toBeNull();
    expect(await nick()).not.toContain('Leone');
    expect((await anon.rpc('riprendi_partita', { p_codice: g.code, p_token: t })).data).toBeNull();
    await docente.from('students').update({ nickname: 'Leo' }).eq('id', membro.data!.student_id);
  });

  it('a partita iniziata non si entra più, ma chi era dentro ritrova la sua pedina', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    const t = token();
    const io = await entra(g.code, 'Leo', t);
    const fuori = token();
    await entra(g.code, 'Sara', fuori);
    expect((await anon.rpc('esci_dalla_partita', { p_codice: g.code, p_token: fuori })).data).toBe(true);
    expect((await anon.rpc('elenco_nickname', { p_codice: g.code })).data).toEqual(['Mati', 'Sara']);

    expect((await docente.from('games').update({ status: 'in_corso', started_at: new Date().toISOString() }).eq('id', g.id)).error).toBeNull();
    expect((await anon.rpc('stato_pubblico', { p_game: g.id })).data).toEqual({ fase: 'in_corso', modo: 'squadre' });
    expect((await entra(g.code, 'Mati', token())).error?.message).toContain('partita_gia_iniziata');
    expect((await anon.rpc('elenco_nickname', { p_codice: g.code })).data).toEqual([]);
    expect((await anon.rpc('riprendi_partita', { p_codice: g.code, p_token: t })).data).toMatchObject({ member_id: io.data.member_id, stato: 'in_corso' });
    expect((await anon.rpc('esci_dalla_partita', { p_codice: g.code, p_token: t })).data).toBe(false);
  });

  it('un giocatore non può essere messo in una partita di un\'altra classe', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    const pedina = (await docente.from('game_seats').select('id').eq('game_id', g.id).limit(1)).data![0].id;
    const altraClasse = await docente.from('classes').insert({ name: `Altra ${Date.now()}` }).select('id').single();
    const estraneo = await docente.from('students').insert({ class_id: altraClasse.data!.id, nickname: 'Fuori', first_name: 'a', last_name: 'b' }).select('id').single();
    expect((await docente.from('game_members').insert({ game_id: g.id, seat_id: pedina, student_id: estraneo.data!.id })).error).not.toBeNull();
    await docente.from('classes').delete().eq('id', altraClasse.data!.id);
  });

  // ───────────── Tappa d: partita individuale su più dispositivi ─────────────

  async function individualeAvviata() {
    const g = await partita('individuale', 3);
    const tLeo = token();
    const tSara = token();
    const leo = (await entra(g.code, 'Leo', tLeo)).data as { seat_id: string };
    const sara = (await entra(g.code, 'Sara', tSara)).data as { seat_id: string };
    return { g, tLeo, tSara, leo, sara };
  }
  const avvia = (id: string) => docente.from('games').update({ status: 'in_corso', started_at: new Date().toISOString() }).eq('id', id);
  const invia = (codice: string, t: string, azione: unknown) => anon.rpc('invia_azione', { p_codice: codice, p_token: t, p_azione: azione });

  it('le mosse dei giocatori arrivano all\'host con la pedina ricavata dal token, non da quello che scrivono', async () => {
    const { g, tLeo, leo, sara } = await individualeAvviata();
    // Prima dell'inizio non si gioca.
    expect((await invia(g.code, tLeo, { type: 'PRONTO' })).error?.message).toContain('partita_non_in_corso');
    expect((await avvia(g.id)).error).toBeNull();

    // Leo prova a muovere per Sara e a scegliersi l'orario: non conta.
    const r = await invia(g.code, tLeo, { type: 'ANSWER', choice: 2, seatId: sara.seat_id, at: 1 });
    expect(r.error).toBeNull();
    const righe = (await docente.from('game_actions').select('id, seat_id, action').eq('game_id', g.id)).data!;
    expect(righe).toHaveLength(1);
    expect(righe[0].seat_id).toBe(leo.seat_id);
    expect(righe[0].action).toEqual({ type: 'ANSWER', choice: 2 });
    expect(r.data).toBe(righe[0].id);
  });

  it('dal telefono passano solo le mosse da giocatore: niente comandi del docente, niente dati strani', async () => {
    const { g, tLeo } = await individualeAvviata();
    await avvia(g.id);
    for (const azione of [
      { type: 'END_NOW' },
      { type: 'ADJUST_CASH', seatId: 'x', delta: 5000 },
      { type: 'PAUSE' },
      { type: 'ROLL' },
      { type: 'TIMEOUT' },
      { type: 'NEXT' },
      { type: 'SKIP_TURN' },
      {},
      'PRONTO',
      ['PRONTO'],
      null,
      { type: 'ANSWER', choice: 0, zavorra: 'x'.repeat(5000) },
    ]) {
      expect((await invia(g.code, tLeo, azione)).error?.message, JSON.stringify(azione).slice(0, 40)).toContain('azione_non_valida');
    }
    // Token sbagliato, o troppo corto.
    expect((await invia(g.code, token(), { type: 'PRONTO' })).error?.message).toContain('partita_non_in_corso');
    expect((await invia(g.code, 'abc', { type: 'PRONTO' })).error?.message).toContain('token_non_valido');
    expect((await docente.from('game_actions').select('id').eq('game_id', g.id)).data).toHaveLength(0);
  });

  it('un giocatore non può mandare mosse a raffica', async () => {
    const { g, tLeo, tSara } = await individualeAvviata();
    await avvia(g.id);
    const esiti = [];
    for (let i = 0; i < 14; i++) esiti.push(await invia(g.code, tLeo, { type: 'RAPID_ANSWER', choice: i % 4 }));
    expect(esiti.filter((e) => e.error === null)).toHaveLength(12);
    expect(esiti[13].error?.message).toContain('troppe_azioni');
    // Il freno è per pedina: gli altri giocano normalmente.
    expect((await invia(g.code, tSara, { type: 'PRONTO' })).error).toBeNull();
  });

  it('mosse e stato completo li vede solo il docente della partita', async () => {
    const { g, tLeo } = await individualeAvviata();
    await avvia(g.id);
    await invia(g.code, tLeo, { type: 'PRONTO' });
    const stato = { v: 1, segreto: 'risposta giusta: B' };
    expect((await docente.from('game_state').upsert({ game_id: g.id, state: stato, host_id: 'scheda-1' })).error).toBeNull();

    for (const estraneo of [anon, altro]) {
      expect((await estraneo.from('game_state').select('*').eq('game_id', g.id)).data ?? []).toHaveLength(0);
      expect((await estraneo.from('game_actions').select('*').eq('game_id', g.id)).data ?? []).toHaveLength(0);
      expect((await estraneo.from('game_state').upsert({ game_id: g.id, state: { v: 1 }, host_id: 'x' })).error).not.toBeNull();
      const tolte = await estraneo.from('game_actions').delete().eq('game_id', g.id).select('id');
      expect(tolte.data ?? []).toHaveLength(0);
    }
    // Nemmeno il docente scrive mosse a mano: passano solo dalla funzione.
    const pedina = (await docente.from('game_seats').select('id').eq('game_id', g.id).limit(1)).data![0].id;
    expect((await docente.from('game_actions').insert({ game_id: g.id, seat_id: pedina, action: { type: 'PRONTO' } })).error).not.toBeNull();
    expect((await docente.from('game_state').select('state').eq('game_id', g.id).single()).data!.state).toEqual(stato);
    expect((await docente.from('game_actions').select('id').eq('game_id', g.id)).data).toHaveLength(1);

    // Se la partita passa a un'altra scheda, la prima non salva più.
    const vecchia = await docente.from('game_state').update({ state: { v: 2 } }).eq('game_id', g.id).eq('host_id', 'scheda-2').select('game_id');
    expect(vecchia.data).toHaveLength(0);
  });

  it('la vista pubblica ha un numero di versione e la può scrivere solo il docente', async () => {
    const { g, tLeo } = await individualeAvviata();
    await avvia(g.id);
    const prima = (await anon.rpc('vista_pubblica', { p_game: g.id, p_dopo: null })).data as { v: number; stato: unknown; eta: number };
    expect(prima.stato).toEqual({ fase: 'in_corso', modo: 'individuale' });
    expect(prima.eta).toBeGreaterThanOrEqual(0);
    // Niente di nuovo: torna solo la versione.
    expect((await anon.rpc('vista_pubblica', { p_game: g.id, p_dopo: prima.v })).data).toEqual({ v: prima.v });

    for (const estraneo of [anon, altro]) {
      await estraneo.from('game_public').update({ state: { fase: 'gioco', truccata: true } }).eq('game_id', g.id);
    }
    expect((await anon.rpc('vista_pubblica', { p_game: g.id, p_dopo: prima.v })).data).toEqual({ v: prima.v });

    const gioco = { fase: 'gioco', modo: 'individuale', pronti: [] };
    expect((await docente.from('game_public').update({ state: gioco }).eq('game_id', g.id)).error).toBeNull();
    const dopo = (await anon.rpc('vista_pubblica', { p_game: g.id, p_dopo: prima.v })).data as { v: number; stato: unknown };
    expect(dopo.v).toBe(prima.v + 1);
    expect(dopo.stato).toEqual(gioco);
    expect((await anon.rpc('vista_pubblica', { p_game: crypto.randomUUID(), p_dopo: null })).data).toBeNull();

    // A partita finita non si mandano più mosse.
    expect((await docente.from('games').update({ status: 'finita', ended_at: new Date().toISOString() }).eq('id', g.id)).error).toBeNull();
    expect((await invia(g.code, tLeo, { type: 'PRONTO' })).error?.message).toContain('partita_non_in_corso');
  });

  // ───────────── Tappa e: risultati, commento, classifiche ─────────────

  const riga = (seat: string, position: number, score: number, extra: Record<string, unknown> = {}) => ({
    seat_id: seat,
    position,
    score,
    net_worth: score * 100,
    wealth_points: score - 10,
    answer_points: 10,
    correct: 1,
    asked: 2,
    details: { colore: position - 1, argomenti: [{ topic: 'sconti', domande: 2, corrette: 1 }] },
    comment: [`Commento del ${position}° posto.`],
    ...extra,
  });
  const risposta = (seat: string, topic: string, correct: boolean) => ({
    seat_id: seat, round: 1, source: 'imprevisto', question_id: 'q1', topic, answered: true, correct, ms: 4200,
  });
  const salva = (chi: ClientDb, game: string, pedine: unknown, risposte: unknown = []) =>
    chi.rpc('salva_risultati', { p_game: game, p_pedine: pedine, p_risposte: risposte });

  it('i risultati li salva solo il docente della partita, e la partita diventa finita', async () => {
    const { g, leo, sara } = await individualeAvviata();
    await avvia(g.id);
    const pedine = [riga(leo.seat_id, 1, 150), riga(sara.seat_id, 2, 120)];
    const risposte = [risposta(leo.seat_id, 'sconti', true), risposta(leo.seat_id, 'sconti', false), risposta(sara.seat_id, 'tasse', false)];

    // Un altro docente e un giocatore non possono: per loro la partita non esiste.
    expect((await salva(altro, g.id, pedine, risposte)).error?.message).toContain('partita_non_trovata');
    expect((await salva(anon, g.id, pedine, risposte)).error).not.toBeNull();
    expect((await docente.from('seat_results').select('seat_id').eq('game_id', g.id)).data).toHaveLength(0);

    // Una pedina di un'altra partita viene scartata.
    const altra = await individualeAvviata();
    const r = await salva(docente, g.id, [...pedine, riga(altra.leo.seat_id, 3, 999)], risposte);
    expect(r.error).toBeNull();
    expect(r.data).toBe(2);
    expect((await docente.from('games').select('status, ended_at').eq('id', g.id).single()).data).toMatchObject({ status: 'finita' });
    expect((await docente.from('answers').select('id').eq('game_id', g.id)).data).toHaveLength(3);

    // Salvare di nuovo riscrive, non raddoppia.
    expect((await salva(docente, g.id, [riga(leo.seat_id, 1, 160), riga(sara.seat_id, 2, 120)], risposte)).error).toBeNull();
    const salvati = (await docente.from('seat_results').select('seat_id, score, comment').eq('game_id', g.id).order('position')).data!;
    expect(salvati).toHaveLength(2);
    expect(salvati[0]).toMatchObject({ seat_id: leo.seat_id, score: 160, comment: ['Commento del 1° posto.'] });
    expect((await docente.from('answers').select('id').eq('game_id', g.id)).data).toHaveLength(3);

    // Due salvataggi partiti insieme non si pestano i piedi.
    const insieme = await Promise.all([salva(docente, g.id, pedine, risposte), salva(docente, g.id, [riga(leo.seat_id, 1, 160), riga(sara.seat_id, 2, 120)], risposte)]);
    expect(insieme.map((x) => x.error)).toEqual([null, null]);
    await salva(docente, g.id, [riga(leo.seat_id, 1, 160), riga(sara.seat_id, 2, 120)], risposte);

    // Nessun altro legge le tabelle; il docente non le modifica a mano.
    for (const estraneo of [anon, altro]) {
      expect((await estraneo.from('seat_results').select('*').eq('game_id', g.id)).data ?? []).toHaveLength(0);
      expect((await estraneo.from('answers').select('*').eq('game_id', g.id)).data ?? []).toHaveLength(0);
    }
    await docente.from('seat_results').update({ score: 9999 }).eq('game_id', g.id);
    expect((await docente.from('seat_results').select('score').eq('game_id', g.id).order('position')).data![0].score).toBe(160);
  });

  it('ogni giocatore legge solo il proprio risultato, con il suo token', async () => {
    const { g, tLeo, tSara, leo, sara } = await individualeAvviata();
    await avvia(g.id);
    const mio = (t: string) => anon.rpc('mio_risultato', { p_codice: g.code, p_token: t });
    // Prima del salvataggio non c'è niente.
    expect((await mio(tLeo)).data).toBeNull();
    await salva(docente, g.id, [riga(leo.seat_id, 1, 150), riga(sara.seat_id, 2, 120)]);

    expect((await mio(tLeo)).data).toMatchObject({ posizione: 1, pedine: 2, punteggio: 150, commento: ['Commento del 1° posto.'] });
    expect((await mio(tSara)).data).toMatchObject({ posizione: 2, punteggio: 120, commento: ['Commento del 2° posto.'] });
    expect(JSON.stringify((await mio(tSara)).data)).not.toContain('1° posto');
    // Token sconosciuto o troppo corto: niente.
    expect((await mio(token())).data).toBeNull();
    expect((await mio('abc')).data).toBeNull();
  });

  it('la classifica della classe somma le partite e mostra solo i nickname', async () => {
    const prima = await individualeAvviata();
    await avvia(prima.g.id);
    await salva(docente, prima.g.id, [riga(prima.leo.seat_id, 1, 150), riga(prima.sara.seat_id, 2, 120)], [
      risposta(prima.leo.seat_id, 'sconti', true),
      risposta(prima.sara.seat_id, 'sconti', false),
    ]);
    // Seconda partita, a squadre: Leo e Mati insieme, Sara da sola.
    const g2 = await partita('squadre', 2, ['Rossi', 'Blu']);
    const sedie = (await docente.from('game_seats').select('id, name').eq('game_id', g2.id)).data!;
    const rossi = sedie.find((x: { name: string }) => x.name === 'Rossi')!.id;
    const blu = sedie.find((x: { name: string }) => x.name === 'Blu')!.id;
    await entra(g2.code, 'Leo', token(), { p_pedina: rossi });
    await entra(g2.code, 'Mati', token(), { p_pedina: rossi });
    await entra(g2.code, 'Sara', token(), { p_pedina: blu });
    await avvia(g2.id);
    await salva(docente, g2.id, [riga(blu, 1, 200), riga(rossi, 2, 100)], [risposta(rossi, 'tasse', true)]);

    // A squadre i telefoni vengono a sapere che la partita è finita, e ognuno legge il risultato della sua squadra.
    expect((await anon.rpc('stato_pubblico', { p_game: g2.id })).data).toEqual({ fase: 'finita', modo: 'squadre' });

    const tutte = (await docente.rpc('classifica_classe', { p_class: classe, p_modo: null })).data as Array<Record<string, unknown>>;
    const di = (nick: string) => tutte.find((r) => r.nickname === nick)!;
    expect(Number(di('Sara').punti_totali)).toBeGreaterThanOrEqual(320);
    expect(Number(di('Leo').partite)).toBeGreaterThanOrEqual(2);
    expect(Number(di('Mati').partite)).toBeGreaterThanOrEqual(1);
    // Solo nickname e numeri: mai nome e cognome.
    expect(Object.keys(tutte[0]).sort()).toEqual(
      ['corrette', 'domande', 'migliore', 'nickname', 'partite', 'punti_medi', 'punti_totali', 'student_id', 'vittorie'].sort(),
    );
    const soloSquadre = (await docente.rpc('classifica_classe', { p_class: classe, p_modo: 'squadre' })).data as Array<Record<string, unknown>>;
    expect(soloSquadre.every((r) => Number(r.partite) >= 1)).toBe(true);
    expect(Number(soloSquadre.find((r) => r.nickname === 'Mati')!.punti_totali)).toBe(100);

    const argomenti = (await docente.rpc('argomenti_classe', { p_class: classe, p_game: prima.g.id })).data as Array<Record<string, unknown>>;
    expect(argomenti).toEqual([{ topic: 'sconti', domande: 2, corrette: 1 }]);

    // Un altro docente non vede niente; un giocatore non può nemmeno chiamarle.
    expect((await altro.rpc('classifica_classe', { p_class: classe, p_modo: null })).data ?? []).toHaveLength(0);
    expect((await altro.rpc('argomenti_classe', { p_class: classe, p_game: null })).data ?? []).toHaveLength(0);
    expect((await anon.rpc('classifica_classe', { p_class: classe, p_modo: null })).error).not.toBeNull();
  });

  it('eliminare uno studente cancella anche i suoi risultati e toglie il nickname dalle partite finite', async () => {
    const nuovo = await docente.from('students').insert({ class_id: classe, nickname: 'Zeno', first_name: 'Zeno', last_name: 'Prova' }).select('id').single();
    const g = await partita('individuale', 3);
    const tZeno = token();
    const zeno = (await entra(g.code, 'Zeno', tZeno)).data as { seat_id: string };
    const leo = (await entra(g.code, 'Leo', token())).data as { seat_id: string };
    await avvia(g.id);
    await docente.from('game_state').upsert({ game_id: g.id, state: { v: 1, nomi: ['Zeno', 'Leo'] }, host_id: 'scheda' });
    await docente.from('game_public').update({ state: { fase: 'gioco', nomi: ['Zeno', 'Leo'] } }).eq('game_id', g.id);
    await salva(docente, g.id, [riga(zeno.seat_id, 1, 150), riga(leo.seat_id, 2, 120)], [risposta(zeno.seat_id, 'sconti', true), risposta(leo.seat_id, 'tasse', true)]);

    expect((await docente.from('students').delete().eq('id', nuovo.data!.id).select('id')).data).toHaveLength(1);

    const rimasti = (await docente.from('seat_results').select('seat_id').eq('game_id', g.id)).data!;
    expect(rimasti.map((r: { seat_id: string }) => r.seat_id)).toEqual([leo.seat_id]);
    expect((await docente.from('answers').select('seat_id').eq('game_id', g.id)).data!.map((r: { seat_id: string }) => r.seat_id)).toEqual([leo.seat_id]);
    expect((await docente.from('game_state').select('game_id').eq('game_id', g.id)).data).toHaveLength(0);
    expect((await anon.rpc('stato_pubblico', { p_game: g.id })).data).toEqual({ fase: 'finita', modo: 'individuale' });
    expect((await anon.rpc('mio_risultato', { p_codice: g.code, p_token: tZeno })).data).toBeNull();
    const classifica = (await docente.rpc('classifica_classe', { p_class: classe, p_modo: null })).data as Array<{ nickname: string }>;
    expect(classifica.map((r) => r.nickname)).not.toContain('Zeno');
  });

  it('cancellare la classe cancella per sempre studenti, partite e sala d\'attesa', async () => {
    const g = await partita('squadre', 2, ['Rossi', 'Blu']);
    await entra(g.code, 'Leo', token());
    const partite = (await docente.from('games').select('id').eq('class_id', classe)).data!.map((x: { id: string }) => x.id);
    // Tra le partite della classe ce ne sono con stato salvato e mosse (dai test qui sopra).
    expect((await docente.from('game_state').select('game_id').in('game_id', partite)).data!.length).toBeGreaterThan(0);
    expect((await docente.from('game_actions').select('id').in('game_id', partite)).data!.length).toBeGreaterThan(0);
    expect((await docente.from('classes').delete().eq('id', classe).select('id')).data).toHaveLength(1);
    expect((await docente.from('students').select('id').eq('class_id', classe)).data).toHaveLength(0);
    expect((await docente.from('games').select('id').eq('class_id', classe)).data).toHaveLength(0);
    expect((await docente.from('game_members').select('id').eq('game_id', g.id)).data).toHaveLength(0);
    expect((await docente.from('game_state').select('game_id').in('game_id', partite)).data).toHaveLength(0);
    expect((await docente.from('game_actions').select('id').in('game_id', partite)).data).toHaveLength(0);
    expect((await docente.from('seat_results').select('seat_id').in('game_id', partite)).data).toHaveLength(0);
    expect((await docente.from('answers').select('id').in('game_id', partite)).data).toHaveLength(0);
    expect((await anon.rpc('stato_pubblico', { p_game: g.id })).data).toBeNull();
    expect((await anon.rpc('trova_partita', { p_codice: g.code })).data).toBeNull();
  });

  afterAll(async () => {
    await new Promise((fatto) => server.close(fatto));
    await api.chiudi();
  });
});
