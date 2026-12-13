// Il collegamento al nostro server (cartella server/), che sta allo stesso indirizzo del sito.
// Ha la stessa forma della piccola parte di Supabase che l'app usava, così il resto del
// codice è rimasto quasi uguale:
//   db().from('classes').select('id, name').eq('id', x).single()
//   db().rpc('trova_partita', { p_codice })
// Ogni chiamata restituisce { data, error }: non lancia eccezioni.

import { databaseAttivo } from './config';

export interface ErroreDb {
  message: string;
  code?: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Risposta<T = any> {
  data: T | null;
  error: ErroreDb | null;
}

/** La sessione del docente: il gettone resta solo in questo browser. */
export interface Sessione {
  token: string;
  user: { id: string; email: string };
}

/** Dove tenere la sessione (nel browser: localStorage; nei test: da nessuna parte). */
export interface Archivio {
  leggi(): string | null;
  scrivi(valore: string | null): void;
}

const CHIAVE_SESSIONE = 'citta-in-affari/docente';

function archivioBrowser(): Archivio | null {
  if (typeof localStorage === 'undefined') return null;
  return {
    leggi: () => localStorage.getItem(CHIAVE_SESSIONE),
    scrivi: (v) => (v === null ? localStorage.removeItem(CHIAVE_SESSIONE) : localStorage.setItem(CHIAVE_SESSIONE, v)),
  };
}

type Filtro = { colonna: string; op: 'eq' | 'gt' | 'in'; valore: unknown };

interface Richiesta {
  tabella: string;
  azione: 'select' | 'insert' | 'update' | 'upsert' | 'delete';
  colonne?: string;
  valori?: unknown;
  filtri: Filtro[];
  ordine: { colonna: string; crescente: boolean }[];
  limite?: number;
  ritorna?: boolean;
}

/** Una lettura o modifica di una tabella, costruita un pezzo alla volta e spedita con "await". */
export class Interrogazione implements PromiseLike<Risposta> {
  private r: Richiesta;
  private uno: 'esatto' | 'forse' | null = null;

  constructor(
    private client: ClientDb,
    tabella: string,
  ) {
    this.r = { tabella, azione: 'select', filtri: [], ordine: [] };
  }

  /** In una lettura: le colonne. Dopo una modifica: restituisci le righe toccate. */
  select(colonne = '*'): this {
    if (this.r.azione !== 'select') this.r.ritorna = true;
    this.r.colonne = colonne;
    return this;
  }
  insert(valori: object | object[]): this {
    return this.modifica('insert', valori);
  }
  upsert(valori: object | object[]): this {
    return this.modifica('upsert', valori);
  }
  update(valori: object): this {
    return this.modifica('update', valori);
  }
  delete(): this {
    this.r.azione = 'delete';
    return this;
  }
  eq(colonna: string, valore: string | number | boolean): this {
    this.r.filtri.push({ colonna, op: 'eq', valore });
    return this;
  }
  gt(colonna: string, valore: string | number): this {
    this.r.filtri.push({ colonna, op: 'gt', valore });
    return this;
  }
  in(colonna: string, valori: readonly (string | number)[]): this {
    this.r.filtri.push({ colonna, op: 'in', valore: valori });
    return this;
  }
  order(colonna: string, opzioni: { ascending?: boolean } = {}): this {
    this.r.ordine.push({ colonna, crescente: opzioni.ascending !== false });
    return this;
  }
  limit(quante: number): this {
    this.r.limite = quante;
    return this;
  }
  /** Esattamente una riga (altrimenti errore). */
  single(): this {
    this.uno = 'esatto';
    return this;
  }
  /** Una riga oppure null. */
  maybeSingle(): this {
    this.uno = 'forse';
    return this;
  }

  then<A = Risposta, B = never>(
    ok?: ((v: Risposta) => A | PromiseLike<A>) | null,
    ko?: ((motivo: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.esegui().then(ok, ko);
  }

  private modifica(azione: Richiesta['azione'], valori: unknown): this {
    this.r.azione = azione;
    this.r.valori = valori;
    return this;
  }

  private async esegui(): Promise<Risposta> {
    const risposta = await this.client.chiama<unknown[]>('/tabella', this.r);
    if (risposta.error || this.uno === null) return risposta;
    const righe = risposta.data ?? [];
    if (righe.length === 1) return { data: righe[0], error: null };
    if (righe.length === 0 && this.uno === 'forse') return { data: null, error: null };
    return { data: null, error: { message: `attesa una riga, arrivate ${righe.length}`, code: 'righe_inattese' } };
  }
}

export class ClientDb {
  private sessione: Sessione | null = null;
  private ascoltatori = new Set<(s: Sessione | null) => void>();

  /**
   * "base" è l'indirizzo del server: vuoto nel browser (stesso indirizzo del sito),
   * per esempio http://127.0.0.1:5173 negli script e nei test.
   */
  constructor(
    private base = '',
    private archivio: Archivio | null = archivioBrowser(),
  ) {
    try {
      const salvata = archivio?.leggi();
      const s = salvata ? (JSON.parse(salvata) as Sessione) : null;
      if (s && typeof s.token === 'string' && s.user) this.sessione = s;
    } catch {
      this.sessione = null;
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async chiama<T = any>(percorso: string, corpo?: unknown): Promise<Risposta<T>> {
    const intestazioni: Record<string, string> = {};
    if (corpo !== undefined) intestazioni['content-type'] = 'application/json';
    if (this.sessione) intestazioni.authorization = `Bearer ${this.sessione.token}`;
    let r: Response;
    try {
      r = await fetch(`${this.base}/api${percorso}`, {
        method: corpo === undefined ? 'GET' : 'POST',
        headers: intestazioni,
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      return { data: null, error: { message: 'rete_assente' } };
    }
    let json: { data?: T; error?: ErroreDb } | null = null;
    try {
      json = await r.json();
    } catch {
      json = null;
    }
    // Sessione scaduta o chiusa da un'altra parte: si torna alla pagina di accesso.
    if (r.status === 401 && this.sessione) this.impostaSessione(null);
    if (!r.ok) return { data: null, error: json?.error ?? { message: `errore_${r.status}` } };
    return { data: (json?.data ?? null) as T | null, error: null };
  }

  from(tabella: string): Interrogazione {
    return new Interrogazione(this, tabella);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rpc<T = any>(funzione: string, argomenti: Record<string, unknown> = {}): Promise<Risposta<T>> {
    return this.chiama<T>(`/rpc/${funzione}`, argomenti);
  }

  /**
   * Il campanello: "quando" viene chiamata ogni volta che il server dice di rileggere.
   * Restituisce la funzione per smettere di ascoltare. Dove non c'è EventSource (script)
   * non fa niente: si rilegge comunque ogni pochi secondi.
   */
  ascolta(canale: string, quando: () => void): () => void {
    if (typeof EventSource === 'undefined') return () => undefined;
    const sorgente = new EventSource(`${this.base}/api/eventi?canale=${encodeURIComponent(canale)}`);
    sorgente.onmessage = () => quando();
    return () => sorgente.close();
  }

  // ── Accesso del docente

  get sessioneAttuale(): Sessione | null {
    return this.sessione;
  }

  /** Chiede al server se la sessione salvata vale ancora. Senza rete la tiene per buona. */
  async verificaSessione(): Promise<Sessione | null> {
    if (!this.sessione) return null;
    const r = await this.chiama<{ user: Sessione['user'] }>('/sessione');
    if (r.data) this.impostaSessione({ token: this.sessione!.token, user: r.data.user });
    return this.sessione;
  }

  onSessione(quando: (s: Sessione | null) => void): () => void {
    this.ascoltatori.add(quando);
    return () => this.ascoltatori.delete(quando);
  }

  async accedi(email: string, password: string): Promise<Risposta<Sessione>> {
    const r = await this.chiama<Sessione>('/accesso', { email, password });
    if (r.data) this.impostaSessione(r.data);
    return r;
  }

  async esci(): Promise<void> {
    if (this.sessione) await this.chiama('/esci', {});
    this.impostaSessione(null);
  }

  private impostaSessione(s: Sessione | null): void {
    this.sessione = s;
    this.archivio?.scrivi(s ? JSON.stringify(s) : null);
    for (const a of this.ascoltatori) a(s);
  }
}

/** Il client dell'app. null quando il sito gira senza database (si vede solo un avviso). */
export const clientDb: ClientDb | null = databaseAttivo ? new ClientDb() : null;

/** Il client, per il codice che gira solo quando il database c'è. */
export function db(): ClientDb {
  if (!clientDb) throw new Error('Database non configurato');
  return clientDb;
}
