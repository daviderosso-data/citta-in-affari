import type { Question, SupplierQuestion, Topic } from '../game/types';
import { ARGOMENTI } from './commenti';
import { DOMANDE_FORNITORE } from './domandeFornitore';
import { DOMANDE_IMPREVISTO } from './domandeImprevisto';
import { DOMANDE_RAFFICA } from './domandeRaffica';

// ARCHIVIO DELLE DOMANDE DEL DOCENTE
// Il docente può scrivere, modificare e cancellare le domande di tre tipi (imprevisto, fornitore,
// raffica), divise per difficoltà, o caricarle a gruppi da un file JSON. Qui ci sono i nomi, i
// limiti, il controllo di una domanda, la lettura del file e la scelta delle domande di una partita.
// Le altre domande del gioco (acquisto, investimenti) nascono dai numeri delle attività e non si
// modificano.

export type TipoDomanda = 'imprevisto' | 'fornitore' | 'raffica';
export type Difficolta = 'facile' | 'normale' | 'difficile';

export const TIPI_DOMANDA: TipoDomanda[] = ['imprevisto', 'fornitore', 'raffica'];
export const DIFFICOLTA: Difficolta[] = ['facile', 'normale', 'difficile'];

export const NOME_TIPO: Record<TipoDomanda, { nome: string; spiegazione: string }> = {
  imprevisto: { nome: 'Imprevisto', spiegazione: 'Una situazione e un calcolo a più passaggi. Giusta: premio. Sbagliata: penale.' },
  fornitore: { nome: 'Fornitore', spiegazione: 'Confronto di offerte e sconti. Giusta: forniture scontate fino al prossimo Via.' },
  raffica: { nome: 'Raffica', spiegazione: 'Calcolo veloce dopo un\'asta vinta. Ogni risposta giusta abbassa il prezzo.' },
};

export const NOME_DIFFICOLTA: Record<Difficolta, string> = { facile: 'Facile', normale: 'Normale', difficile: 'Difficile' };

/** Gli argomenti che il docente può dare a una domanda (gli investimenti hanno domande loro). */
export const ARGOMENTI_DOMANDE: Topic[] = ['percentuali', 'sconti', 'ricavi-costi-utile', 'tasse', 'prestiti', 'proporzioni'];

/** Sconto del fornitore per chi risponde bene: più la domanda è difficile, più è alto. */
export const SCONTO_FORNITORE: Record<Difficolta, number> = { facile: 10, normale: 20, difficile: 30 };

/**
 * Sotto questo numero di domande proprie di un tipo, la partita usa anche quelle già pronte.
 * Vale anche per il livello scelto: se ce ne sono meno, si prendono tutti i livelli di quel tipo.
 */
export const MIN_DOMANDE: Record<TipoDomanda, number> = { imprevisto: 4, fornitore: 4, raffica: 10 };

/** Gli stessi limiti stanno nel database (migrazione dell'archivio domande). */
export const LIMITI_DOMANDA = {
  testoMin: 5,
  testo: { imprevisto: 210, fornitore: 210, raffica: 80 } as Record<TipoDomanda, number>,
  risposta: 24,
  risposteMin: 2,
  risposteMax: 4,
  spiegazione: 200,
  /** Domande al massimo in un solo file. */
  perFile: 500,
};

/** Una domanda dell'archivio, come la scrive il docente. */
export interface DomandaNuova {
  tipo: TipoDomanda;
  difficolta: Difficolta;
  argomento: Topic;
  testo: string;
  opzioni: string[];
  /** Posizione della risposta giusta dentro "opzioni" (0 = la prima). */
  corretta: number;
  spiegazione: string;
}

export interface DomandaArchivio extends DomandaNuova {
  id: string;
}

/** Le domande scelte per una partita, nella forma del motore. Si salvano con la partita. */
export interface DomandePartita {
  imprevisto: Question[];
  fornitore: SupplierQuestion[];
  raffica: Question[];
}

// ───────────────────────── Domande già pronte ─────────────────────────

/** Imprevisti che si risolvono in due passaggi semplici: "normali". Gli altri sono "difficili". */
const IMPREVISTI_NORMALI = new Set(['imp-03', 'imp-05', 'imp-06', 'imp-12', 'imp-16']);
/** Raffica: le tabelle dei conti più immediati sono "facili", il resto "normale". */
const RAFFICA_FACILI = ['raf-pct-', 'raf-meta-', 'raf-doppio-', 'raf-quarto-', 'raf-pezzo-'];

function daQuestion(tipo: TipoDomanda, q: Question, difficolta: Difficolta): DomandaArchivio {
  return {
    id: q.id,
    tipo,
    difficolta,
    argomento: q.topic,
    testo: q.text,
    opzioni: [...q.options],
    corretta: q.correct,
    spiegazione: q.explanation,
  };
}

/** Le domande che il gioco ha già, con la loro difficoltà: il docente può copiarle nel suo archivio. */
export const DOMANDE_DI_PARTENZA: DomandaArchivio[] = [
  ...DOMANDE_IMPREVISTO.map((q) => daQuestion('imprevisto', q, IMPREVISTI_NORMALI.has(q.id) ? 'normale' : 'difficile')),
  ...DOMANDE_FORNITORE.map((q) =>
    daQuestion('fornitore', q, (Object.keys(SCONTO_FORNITORE) as Difficolta[]).find((d) => SCONTO_FORNITORE[d] === q.discountPct) ?? 'normale'),
  ),
  ...DOMANDE_RAFFICA.map((q) => daQuestion('raffica', q, RAFFICA_FACILI.some((p) => q.id.startsWith(p)) ? 'facile' : 'normale')),
];

// ───────────────────────── Controllo di una domanda ─────────────────────────

/** Spazi doppi e a capo diventano uno spazio; lo spazio fisso di "5 €" resta (non va a capo). */
const spazi = (s: string) => s.replace(/[ \t\r\n]+/g, ' ').trim();
/** Per confrontare due testi: senza maiuscole, accenti e differenze di spazi. */
const chiave = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Parole che il docente (o un LLM) può usare al posto dei nomi esatti. */
const SINONIMI_DIFFICOLTA: Record<string, Difficolta> = {
  facile: 'facile', facili: 'facile', semplice: 'facile', base: 'facile',
  normale: 'normale', normali: 'normale', media: 'normale', medio: 'normale', intermedia: 'normale',
  difficile: 'difficile', difficili: 'difficile', avanzata: 'difficile', avanzato: 'difficile',
};
const SINONIMI_ARGOMENTO: Record<string, Topic> = {
  percentuale: 'percentuali', sconto: 'sconti', ricavi: 'ricavi-costi-utile', costi: 'ricavi-costi-utile',
  utile: 'ricavi-costi-utile', 'ricavi e costi': 'ricavi-costi-utile', tassa: 'tasse', imposte: 'tasse',
  prestito: 'prestiti', interessi: 'prestiti', proporzione: 'proporzioni',
};

function argomentoDa(v: unknown): Topic | null {
  if (typeof v !== 'string') return null;
  const k = chiave(v);
  for (const t of ARGOMENTI_DOMANDE) if (k === t || k === chiave(ARGOMENTI[t])) return t;
  return SINONIMI_ARGOMENTO[k] ?? null;
}

function tipoDa(v: unknown): TipoDomanda | null {
  if (typeof v !== 'string') return null;
  const k = chiave(v);
  if (k === 'imprevisto' || k === 'imprevisti') return 'imprevisto';
  if (k === 'fornitore' || k === 'fornitori') return 'fornitore';
  if (k === 'raffica' || k === 'quiz a raffica') return 'raffica';
  return null;
}

/**
 * Controlla una domanda scritta nella pagina o arrivata da un file. Accetta i nomi del file JSON
 * ("risposte", "giusta") e quelli dell'archivio ("opzioni", "corretta"). "giusta" può essere il
 * testo della risposta giusta oppure il suo numero contando da 1.
 */
export function controllaDomanda(grezza: unknown): { domanda: DomandaNuova } | { errore: string } {
  if (typeof grezza !== 'object' || grezza === null || Array.isArray(grezza)) return { errore: 'non è una domanda' };
  const g = grezza as Record<string, unknown>;
  const tipo = tipoDa(g.tipo);
  if (!tipo) return { errore: 'il tipo deve essere imprevisto, fornitore o raffica' };
  const difficolta = typeof (g.difficolta ?? g['difficoltà']) === 'string' ? SINONIMI_DIFFICOLTA[chiave(String(g.difficolta ?? g['difficoltà']))] : undefined;
  if (!difficolta) return { errore: 'la difficoltà deve essere facile, normale o difficile' };
  const argomento = argomentoDa(g.argomento);
  if (!argomento) return { errore: `l'argomento deve essere uno di questi: ${ARGOMENTI_DOMANDE.join(', ')}` };

  const testo = typeof g.testo === 'string' ? spazi(g.testo) : '';
  if (testo.length < LIMITI_DOMANDA.testoMin) return { errore: 'manca il testo della domanda' };
  if (testo.length > LIMITI_DOMANDA.testo[tipo]) return { errore: `il testo è lungo ${testo.length} caratteri: per ${NOME_TIPO[tipo].nome.toLowerCase()} al massimo ${LIMITI_DOMANDA.testo[tipo]}` };

  const lista = g.risposte ?? g.opzioni;
  if (!Array.isArray(lista)) return { errore: 'mancano le risposte (una lista fra parentesi quadre)' };
  const opzioni = lista.map((r) => (typeof r === 'string' || typeof r === 'number' ? spazi(String(r)) : ''));
  if (opzioni.length < LIMITI_DOMANDA.risposteMin || opzioni.length > LIMITI_DOMANDA.risposteMax) {
    return { errore: `servono da ${LIMITI_DOMANDA.risposteMin} a ${LIMITI_DOMANDA.risposteMax} risposte` };
  }
  if (opzioni.some((o) => o === '')) return { errore: 'c\'è una risposta vuota' };
  const lunga = opzioni.find((o) => o.length > LIMITI_DOMANDA.risposta);
  if (lunga) return { errore: `la risposta "${lunga}" è troppo lunga (al massimo ${LIMITI_DOMANDA.risposta} caratteri)` };
  if (new Set(opzioni.map(chiave)).size !== opzioni.length) return { errore: 'due risposte sono uguali' };

  let corretta = -1;
  const giusta = g.giusta ?? g.corretta;
  if (typeof giusta === 'string' && giusta.trim() !== '') corretta = opzioni.findIndex((o) => chiave(o) === chiave(giusta));
  // "giusta" conta da 1, come lo direbbe una persona; "corretta" (archivio) conta da 0.
  else if (typeof giusta === 'number' && Number.isInteger(giusta)) corretta = 'giusta' in g ? giusta - 1 : giusta;
  if (corretta < 0 || corretta >= opzioni.length) return { errore: 'la risposta giusta deve essere una delle risposte' };

  const spiegazione = typeof g.spiegazione === 'string' ? spazi(g.spiegazione) : '';
  if (spiegazione.length > LIMITI_DOMANDA.spiegazione) return { errore: `la spiegazione è troppo lunga (al massimo ${LIMITI_DOMANDA.spiegazione} caratteri)` };

  return { domanda: { tipo, difficolta, argomento, testo, opzioni, corretta, spiegazione } };
}

/**
 * Legge il file JSON con le domande (una lista, oppure { "domande": [...] }). Toglie i segni
 * ```json che gli LLM mettono spesso intorno. Le domande buone si caricano, le altre si elencano.
 */
export function leggiFileDomande(testo: string): { buone: DomandaNuova[]; errori: string[] } {
  const pulito = testo.trim().replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '');
  if (pulito === '') return { buone: [], errori: ['Il testo è vuoto.'] };
  let dati: unknown;
  try {
    dati = JSON.parse(pulito);
  } catch {
    return { buone: [], errori: ['Non è un JSON valido: controlla virgole, virgolette e parentesi.'] };
  }
  const lista = Array.isArray(dati) ? dati : (dati as { domande?: unknown })?.domande;
  if (!Array.isArray(lista)) return { buone: [], errori: ['Mi aspetto una lista di domande, fra parentesi quadre [ ].'] };
  if (lista.length > LIMITI_DOMANDA.perFile) return { buone: [], errori: [`Ci sono ${lista.length} domande: al massimo ${LIMITI_DOMANDA.perFile} per volta.`] };
  const buone: DomandaNuova[] = [];
  const errori: string[] = [];
  lista.forEach((g, i) => {
    const esito = controllaDomanda(g);
    if ('domanda' in esito) buone.push(esito.domanda);
    else errori.push(`Domanda ${i + 1}: ${esito.errore}.`);
  });
  return { buone, errori };
}

/** La stessa domanda (stesso tipo, testo e risposte), per non caricarla due volte. */
export function impronta(d: DomandaNuova): string {
  return [d.tipo, chiave(d.testo), ...d.opzioni.map(chiave)].join('|');
}

// ───────────────────────── Domande di una partita ─────────────────────────

function verso(d: DomandaArchivio): Question {
  return {
    id: d.id,
    topic: d.argomento,
    text: d.testo,
    options: [...d.opzioni],
    correct: d.corretta,
    explanation: d.spiegazione || `Risposta giusta: ${d.opzioni[d.corretta]}.`,
  };
}

/**
 * Sceglie le domande di una partita: quelle del docente con i livelli scelti. Per ogni tipo,
 * se il docente ne ha meno di MIN_DOMANDE si aggiungono quelle già pronte; se del livello scelto
 * ce ne sono meno di MIN_DOMANDE, si prendono tutti i livelli di quel tipo.
 */
export function domandePartita(archivio: DomandaArchivio[], livelli: Difficolta[]): DomandePartita {
  const scegli = (tipo: TipoDomanda): DomandaArchivio[] => {
    const proprie = archivio.filter((d) => d.tipo === tipo);
    const base = proprie.length >= MIN_DOMANDE[tipo] ? proprie : [...proprie, ...DOMANDE_DI_PARTENZA.filter((d) => d.tipo === tipo)];
    const delLivello = base.filter((d) => livelli.includes(d.difficolta));
    return delLivello.length >= MIN_DOMANDE[tipo] ? delLivello : base;
  };
  return {
    imprevisto: scegli('imprevisto').map(verso),
    fornitore: scegli('fornitore').map((d) => ({ ...verso(d), discountPct: SCONTO_FORNITORE[d.difficolta] })),
    raffica: scegli('raffica').map(verso),
  };
}
