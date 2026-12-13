// Traduce una richiesta dell'app ("leggi le classi di questo docente in ordine di nome")
// in una query SQL con i valori separati dal testo, per non dare spazio a nessuna iniezione.
// È la piccola parte di Supabase (PostgREST) che l'app usava: poche operazioni, pochi filtri.
//
// Che cosa si può vedere o cambiare NON lo decide questo file: la query gira con il ruolo
// di chi la chiede (vedi db.ts) e le regole RLS del database fanno il resto.

/** Le tabelle dell'app. Tutto il resto (auth, interno, meta) è fuori portata. */
export const TABELLE = new Set([
  'admins', 'classes', 'students', 'rule_presets', 'games', 'game_seats', 'game_members',
  'game_public', 'blocked_words', 'game_state', 'game_actions', 'seat_results', 'answers', 'domande',
]);

export type Azione = 'select' | 'insert' | 'update' | 'upsert' | 'delete';

export interface Filtro {
  colonna: string;
  op: 'eq' | 'gt' | 'in';
  valore: unknown;
}

export interface RichiestaTabella {
  tabella: string;
  azione: Azione;
  /** "id, name" oppure "*". Nelle modifiche: le colonne da restituire (se ritorna). */
  colonne?: string;
  valori?: Record<string, unknown> | Record<string, unknown>[];
  filtri?: Filtro[];
  ordine?: { colonna: string; crescente: boolean }[];
  limite?: number;
  /** Nelle modifiche: restituire le righe toccate? */
  ritorna?: boolean;
}

export interface Query {
  testo: string;
  valori: unknown[];
}

export class RichiestaNonValida extends Error {}

const NOME = /^[a-z_][a-z0-9_]{0,62}$/;
const MAX_RIGHE = 500;

function nome(n: unknown, cosa: string): string {
  if (typeof n !== 'string' || !NOME.test(n)) throw new RichiestaNonValida(`${cosa} non valido`);
  return `"${n}"`;
}

function colonne(testo: string | undefined): string {
  if (testo === undefined || testo.trim() === '*') return '*';
  const parti = testo.split(',').map((p) => p.trim());
  if (parti.length === 0 || parti.length > 40) throw new RichiestaNonValida('colonne non valide');
  return parti.map((p) => nome(p, 'colonna')).join(', ');
}

/** Oggetti e liste vanno nelle colonne jsonb: Postgres li riceve come testo JSON. */
function valore(v: unknown): unknown {
  if (v === undefined) return null;
  if (v !== null && typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' || v === null) return v;
  throw new RichiestaNonValida('valore non valido');
}

function dove(filtri: Filtro[] | undefined, valori: unknown[]): string {
  if (!filtri || filtri.length === 0) return '';
  if (!Array.isArray(filtri) || filtri.length > 10) throw new RichiestaNonValida('filtri non validi');
  const condizioni = filtri.map((f) => {
    const c = nome(f?.colonna, 'colonna');
    if (f.op === 'eq' || f.op === 'gt') {
      if (f.valore === null || typeof f.valore === 'object') throw new RichiestaNonValida('valore del filtro non valido');
      valori.push(valore(f.valore));
      return `${c} ${f.op === 'eq' ? '=' : '>'} $${valori.length}`;
    }
    if (f.op === 'in') {
      if (!Array.isArray(f.valore) || f.valore.length > MAX_RIGHE) throw new RichiestaNonValida('lista del filtro non valida');
      if (f.valore.length === 0) return 'false';
      if (f.valore.some((x) => typeof x !== 'string' && typeof x !== 'number')) throw new RichiestaNonValida('lista del filtro non valida');
      valori.push(f.valore);
      return `${c} = any($${valori.length})`;
    }
    throw new RichiestaNonValida('filtro non valido');
  });
  return ` where ${condizioni.join(' and ')}`;
}

function righe(v: RichiestaTabella['valori']): Record<string, unknown>[] {
  const lista = Array.isArray(v) ? v : v ? [v] : [];
  if (lista.length === 0 || lista.length > MAX_RIGHE) throw new RichiestaNonValida('righe non valide');
  if (lista.some((r) => r === null || typeof r !== 'object' || Array.isArray(r))) throw new RichiestaNonValida('righe non valide');
  return lista;
}

/**
 * Costruisce la query. "chiavePrimaria" serve solo a "upsert" (inserisci o aggiorna):
 * dice su quali colonne riconoscere una riga che c'è già.
 */
export function sqlTabella(r: RichiestaTabella, chiavePrimaria: string[] = []): Query {
  if (!r || typeof r !== 'object') throw new RichiestaNonValida('richiesta non valida');
  if (typeof r.tabella !== 'string' || !TABELLE.has(r.tabella)) throw new RichiestaNonValida('tabella non valida');
  const tabella = `public."${r.tabella}"`;
  const valori: unknown[] = [];
  const ritorno = r.ritorna ? ` returning ${colonne(r.colonne)}` : '';

  switch (r.azione) {
    case 'select': {
      let testo = `select ${colonne(r.colonne)} from ${tabella}${dove(r.filtri, valori)}`;
      if (r.ordine && r.ordine.length > 0) {
        if (!Array.isArray(r.ordine) || r.ordine.length > 3) throw new RichiestaNonValida('ordine non valido');
        testo += ` order by ${r.ordine.map((o) => `${nome(o?.colonna, 'colonna')} ${o.crescente === false ? 'desc' : 'asc'}`).join(', ')}`;
      }
      if (r.limite !== undefined) {
        if (!Number.isInteger(r.limite) || r.limite < 1 || r.limite > 1000) throw new RichiestaNonValida('limite non valido');
        testo += ` limit ${r.limite}`;
      }
      return { testo, valori };
    }
    case 'insert':
    case 'upsert': {
      const lista = righe(r.valori);
      const chiavi = [...new Set(lista.flatMap((x) => Object.keys(x)))];
      if (chiavi.length === 0) throw new RichiestaNonValida('righe vuote');
      const colonneSql = chiavi.map((k) => nome(k, 'colonna'));
      const gruppi = lista.map(
        (riga) =>
          `(${chiavi
            .map((k) => {
              if (!(k in riga)) return 'default';
              valori.push(valore(riga[k]));
              return `$${valori.length}`;
            })
            .join(', ')})`,
      );
      let testo = `insert into ${tabella} (${colonneSql.join(', ')}) values ${gruppi.join(', ')}`;
      if (r.azione === 'upsert') {
        if (chiavePrimaria.length === 0) throw new RichiestaNonValida('questa tabella non permette di inserire o aggiornare');
        const pk = chiavePrimaria.map((k) => nome(k, 'colonna'));
        const daAggiornare = chiavi.filter((k) => !chiavePrimaria.includes(k)).map((k) => nome(k, 'colonna'));
        testo +=
          ` on conflict (${pk.join(', ')}) ` +
          (daAggiornare.length === 0 ? 'do nothing' : `do update set ${daAggiornare.map((c) => `${c} = excluded.${c}`).join(', ')}`);
      }
      return { testo: testo + ritorno, valori };
    }
    case 'update': {
      const riga = righe(r.valori);
      if (riga.length !== 1) throw new RichiestaNonValida('una sola riga di valori');
      const campi = Object.entries(riga[0]);
      if (campi.length === 0) throw new RichiestaNonValida('niente da cambiare');
      const set = campi.map(([k, v]) => {
        valori.push(valore(v));
        return `${nome(k, 'colonna')} = $${valori.length}`;
      });
      // Mai modifiche "a tappeto": serve almeno un filtro.
      if (!r.filtri || r.filtri.length === 0) throw new RichiestaNonValida('serve un filtro');
      return { testo: `update ${tabella} set ${set.join(', ')}${dove(r.filtri, valori)}${ritorno}`, valori };
    }
    case 'delete': {
      if (!r.filtri || r.filtri.length === 0) throw new RichiestaNonValida('serve un filtro');
      return { testo: `delete from ${tabella}${dove(r.filtri, valori)}${ritorno}`, valori };
    }
    default:
      throw new RichiestaNonValida('azione non valida');
  }
}
