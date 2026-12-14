// L'archivio delle domande del docente (/docente/domande): imprevisti, fornitore e raffica,
// divisi per difficoltà. Si scrivono, si modificano e si cancellano una alla volta, oppure si
// caricano a gruppi da un file JSON (anche scritto da un LLM con le istruzioni da copiare qui).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ARGOMENTI_DOMANDE,
  controllaDomanda,
  DIFFICOLTA,
  DOMANDE_DI_PARTENZA,
  impronta,
  LIMITI_DOMANDA,
  leggiFileDomande,
  MIN_DOMANDE,
  NOME_DIFFICOLTA,
  NOME_TIPO,
  SCONTO_FORNITORE,
  TIPI_DOMANDA,
  type Difficolta,
  type DomandaArchivio,
  type DomandaNuova,
  type TipoDomanda,
} from '../../content';
import type { Topic } from '../../game';
import { ARGOMENTI } from '../../content/commenti';
import { ESEMPIO_JSON, istruzioniLlm } from '../../content/domandeEsempio';
import { aggiornaDomanda, aggiungiDomande, cancellaDomande, elencoDomande, messaggioDocente } from '../../net/docente';
import { Pagina } from './AreaDocente';

const LETTERE = ['A', 'B', 'C', 'D'];
const PLURALE = { facile: 'facili', normale: 'normali', difficile: 'difficili' } as const;

export function PaginaDomande() {
  const [domande, setDomande] = useState<DomandaArchivio[] | null>(null);
  const [tipo, setTipo] = useState<TipoDomanda>('imprevisto');
  const [cerca, setCerca] = useState('');
  const [filtroArgomento, setFiltroArgomento] = useState<Topic | 'tutti'>('tutti');
  const [filtroDifficolta, setFiltroDifficolta] = useState<Difficolta | 'tutte'>('tutte');
  /** La domanda che si sta scrivendo: "nuova" o l'id di quella da modificare. */
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [daCancellare, setDaCancellare] = useState<string | null>(null);
  const [errore, setErrore] = useState('');
  const [messaggio, setMessaggio] = useState('');
  const [occupato, setOccupato] = useState(false);

  const carica = useCallback(async () => {
    try {
      setDomande(await elencoDomande());
    } catch (e) {
      setErrore(messaggioDocente(e));
    }
  }, []);
  useEffect(() => void carica(), [carica]);

  /** Esegue un'operazione, ricarica l'elenco e dice com'è andata (true = riuscita). */
  const prova = async (azione: () => Promise<string | void>): Promise<boolean> => {
    setErrore('');
    setMessaggio('');
    setOccupato(true);
    try {
      const fatto = await azione();
      await carica();
      if (fatto) setMessaggio(fatto);
      return true;
    } catch (e) {
      setErrore(messaggioDocente(e));
      await carica();
      return false;
    } finally {
      setOccupato(false);
    }
  };

  const delTipo = useMemo(() => (domande ?? []).filter((d) => d.tipo === tipo), [domande, tipo]);
  /** Le domande del tipo che corrispondono alla ricerca; i due filtri si applicano dopo. */
  const cercate = useMemo(() => {
    const k = cerca.trim().toLowerCase();
    return k ? delTipo.filter((d) => d.testo.toLowerCase().includes(k) || d.opzioni.some((o) => o.toLowerCase().includes(k))) : delTipo;
  }, [delTipo, cerca]);
  const conArgomento = (a: Topic | 'tutti') => cercate.filter((d) => a === 'tutti' || d.argomento === a);
  const conDifficolta = (l: Difficolta | 'tutte') => cercate.filter((d) => l === 'tutte' || d.difficolta === l);
  const mostrate = conArgomento(filtroArgomento).filter((d) => filtroDifficolta === 'tutte' || d.difficolta === filtroDifficolta);
  const filtriAttivi = filtroArgomento !== 'tutti' || filtroDifficolta !== 'tutte' || cerca.trim() !== '';
  const conta = (t: TipoDomanda) => (domande ?? []).filter((d) => d.tipo === t).length;
  const giaPresenti = useMemo(() => new Set((domande ?? []).map(impronta)), [domande]);
  /** Domande già pronte che il docente non ha ancora (per esempio quelle aggiunte al gioco dopo). */
  const mancanti = useMemo(
    () => (domande === null || domande.length === 0 ? [] : DOMANDE_DI_PARTENZA.filter((d) => !giaPresenti.has(impronta(d)))),
    [domande, giaPresenti],
  );
  /** Domande copiate dalle già pronte, a cui il gioco ha poi cambiato la difficoltà. */
  const daAggiornare = useMemo(() => {
    const pronte = new Map(DOMANDE_DI_PARTENZA.map((d) => [impronta(d), d.difficolta]));
    return (domande ?? []).flatMap((d) => {
      const nuova = pronte.get(impronta(d));
      return nuova && nuova !== d.difficolta ? [{ ...d, difficolta: nuova }] : [];
    });
  }, [domande]);
  const riassunto = (lista: DomandaNuova[]) =>
    TIPI_DOMANDA.map((t) => [t, lista.filter((d) => d.tipo === t)] as const)
      .filter(([, l]) => l.length > 0)
      .map(([t, l]) => {
        const livelli = DIFFICOLTA.map((d) => [d, l.filter((x) => x.difficolta === d).length] as const).filter(([, n]) => n > 0);
        return `${NOME_TIPO[t].nome}: ${livelli.map(([d, n]) => `${n} ${n === 1 ? NOME_DIFFICOLTA[d].toLowerCase() : PLURALE[d]}`).join(', ')}`;
      })
      .join('. ');

  const salva = (d: DomandaNuova) =>
    prova(async () => {
      if (inModifica && inModifica !== 'nuova') await aggiornaDomanda(inModifica, d);
      else await aggiungiDomande([d]);
      setInModifica(null);
      setTipo(d.tipo);
      return inModifica === 'nuova' ? 'Domanda aggiunta.' : 'Domanda salvata.';
    });

  return (
    <Pagina titolo="Domande" indietro={{ testo: 'Area docente', percorso: '/docente' }}>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}
      {messaggio && (
        <p className="avviso neutro" role="status">
          {messaggio}
        </p>
      )}

      {domande !== null && domande.length === 0 && (
        <section className="foglio">
          <h2>Il tuo archivio è vuoto</h2>
          <p>
            In partita si usano le {DOMANDE_DI_PARTENZA.length} domande già pronte del gioco. Copiale qui se vuoi modificarle o
            cancellarne qualcuna, oppure aggiungi le tue.
          </p>
          <div className="riga-azioni">
            <button
              type="button"
              className="pulsante primario"
              disabled={occupato}
              onClick={() =>
                void prova(async () => {
                  const n = await aggiungiDomande(DOMANDE_DI_PARTENZA.map(({ id: _, ...d }) => d));
                  return `Copiate ${n} domande.`;
                })
              }
            >
              Copia le domande già pronte
            </button>
          </div>
        </section>
      )}

      {mancanti.length > 0 && (
        <section className="foglio">
          <h2>Ci sono domande già pronte che non hai</h2>
          <p>{riassunto(mancanti)}. Se le avevi cancellate apposta, ignora questo riquadro.</p>
          <div className="riga-azioni">
            <button
              type="button"
              className="pulsante primario"
              disabled={occupato}
              onClick={() =>
                void prova(async () => {
                  const n = await aggiungiDomande(mancanti.map(({ id: _, ...d }) => d));
                  return `Aggiunte ${n} domande.`;
                })
              }
            >
              Aggiungi le {mancanti.length} domande che mancano
            </button>
          </div>
        </section>
      )}

      {daAggiornare.length > 0 && (
        <section className="foglio">
          <h2>Difficoltà aggiornate nel gioco</h2>
          <p>
            Il gioco ha cambiato la difficoltà di {daAggiornare.length} domande già pronte che hai copiato. Diventerebbero: {riassunto(daAggiornare)}. Se
            le avevi cambiate tu, ignora questo riquadro.
          </p>
          <div className="riga-azioni">
            <button
              type="button"
              className="pulsante"
              disabled={occupato}
              onClick={() =>
                void prova(async () => {
                  for (const { id, ...d } of daAggiornare) await aggiornaDomanda(id, d);
                  return `Aggiornate ${daAggiornare.length} domande.`;
                })
              }
            >
              Aggiorna la difficoltà
            </button>
          </div>
        </section>
      )}

      <section className="foglio">
        <div className="schede-tipo" role="tablist" aria-label="Tipo di domanda">
          {TIPI_DOMANDA.map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={t === tipo}
              className={t === tipo ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
              onClick={() => {
                setTipo(t);
                setDaCancellare(null);
              }}
            >
              {NOME_TIPO[t].nome} <span className="conta">{domande === null ? '…' : conta(t)}</span>
            </button>
          ))}
        </div>
        <p>{NOME_TIPO[tipo].spiegazione}</p>
        {tipo === 'fornitore' && (
          <p className="nota">
            Sconto per chi risponde bene: {DIFFICOLTA.map((d) => `${NOME_DIFFICOLTA[d].toLowerCase()} ${SCONTO_FORNITORE[d]}%`).join(', ')}.
          </p>
        )}
        {domande !== null && delTipo.length < MIN_DOMANDE[tipo] && (
          <p className="avviso neutro">
            Ne hai {delTipo.length}: finché sono meno di {MIN_DOMANDE[tipo]}, in partita si usano anche quelle già pronte.
          </p>
        )}
        <div className="riga-modulo">
          <label>
            <span className="etichetta">Cerca nel testo</span>
            <input type="text" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="es. sconto" />
          </label>
          <button type="button" className="pulsante primario" disabled={occupato} onClick={() => setInModifica('nuova')}>
            Nuova domanda
          </button>
        </div>

        <div className="filtri">
          <div className="filtro-riga" role="group" aria-label="Filtra per argomento">
            <span className="etichetta">Argomento</span>
            {(['tutti', ...ARGOMENTI_DOMANDE] as const).map((a) => {
              // Il numero accanto tiene conto della difficoltà scelta.
              const n = conArgomento(a).filter((d) => filtroDifficolta === 'tutte' || d.difficolta === filtroDifficolta).length;
              return (
                <button
                  key={a}
                  type="button"
                  className={a === filtroArgomento ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                  aria-pressed={a === filtroArgomento}
                  onClick={() => setFiltroArgomento(a)}
                >
                  {a === 'tutti' ? 'Tutti' : ARGOMENTI[a]} <span className="conta">{n}</span>
                </button>
              );
            })}
          </div>
          <div className="filtro-riga" role="group" aria-label="Filtra per difficoltà">
            <span className="etichetta">Difficoltà</span>
            {(['tutte', ...DIFFICOLTA] as const).map((l) => {
              const n = conDifficolta(l).filter((d) => filtroArgomento === 'tutti' || d.argomento === filtroArgomento).length;
              return (
                <button
                  key={l}
                  type="button"
                  className={l === filtroDifficolta ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                  aria-pressed={l === filtroDifficolta}
                  onClick={() => setFiltroDifficolta(l)}
                >
                  {l === 'tutte' ? 'Tutte' : NOME_DIFFICOLTA[l]} <span className="conta">{n}</span>
                </button>
              );
            })}
          </div>
          {filtriAttivi && (
            <p className="filtro-esito">
              {mostrate.length} di {delTipo.length} domande {NOME_TIPO[tipo].nome}.{' '}
              <button
                type="button"
                className="collegamento"
                onClick={() => {
                  setFiltroArgomento('tutti');
                  setFiltroDifficolta('tutte');
                  setCerca('');
                }}
              >
                Togli i filtri
              </button>
            </p>
          )}
        </div>

        {inModifica === 'nuova' && <Editor tipoIniziale={tipo} occupato={occupato} onSalva={salva} onAnnulla={() => setInModifica(null)} />}

        {domande === null ? (
          <p>Carico…</p>
        ) : (
          DIFFICOLTA.filter((l) => filtroDifficolta === 'tutte' || l === filtroDifficolta).map((livello) => {
            const qui = mostrate.filter((d) => d.difficolta === livello);
            return (
              <div key={livello} className="gruppo-domande">
                <h3>
                  {NOME_DIFFICOLTA[livello]} <span className="conta">{qui.length}</span>
                </h3>
                {qui.length === 0 && (
                  <p className="vuoto">
                    Nessuna domanda {NOME_DIFFICOLTA[livello].toLowerCase()}
                    {filtroArgomento !== 'tutti' ? ` su ${ARGOMENTI[filtroArgomento].toLowerCase()}` : ''}.
                  </p>
                )}
                <ol className="elenco-domande">
                  {qui.map((d) =>
                    inModifica === d.id ? (
                      <li key={d.id}>
                        <Editor iniziale={d} tipoIniziale={d.tipo} occupato={occupato} onSalva={salva} onAnnulla={() => setInModifica(null)} />
                      </li>
                    ) : (
                      <li key={d.id} className="scheda-domanda">
                        <p className="scheda-testo">{d.testo}</p>
                        <ul className="scheda-risposte">
                          {d.opzioni.map((o, i) => (
                            <li key={i} className={i === d.corretta ? 'giusta' : undefined}>
                              <span className="risposta-lettera">{LETTERE[i]}</span> {o}
                              {i === d.corretta && <strong> ✓ giusta</strong>}
                            </li>
                          ))}
                        </ul>
                        {d.spiegazione && <p className="nota">{d.spiegazione}</p>}
                        <div className="scheda-piede">
                          <span className="dettaglio">{ARGOMENTI[d.argomento]}</span>
                          {daCancellare === d.id ? (
                            <div className="riga-azioni">
                              <button
                                type="button"
                                className="pulsante pericolo"
                                disabled={occupato}
                                onClick={() => void prova(() => cancellaDomande([d.id]).then(() => setDaCancellare(null)))}
                              >
                                Elimina per sempre
                              </button>
                              <button type="button" className="pulsante" onClick={() => setDaCancellare(null)}>
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <div className="riga-azioni">
                              <button type="button" className="pulsante" onClick={() => setInModifica(d.id)}>
                                Modifica
                              </button>
                              <button type="button" className="pulsante pulsante-elimina" onClick={() => setDaCancellare(d.id)}>
                                Elimina
                              </button>
                            </div>
                          )}
                        </div>
                      </li>
                    ),
                  )}
                </ol>
              </div>
            );
          })
        )}

        {delTipo.length > 0 && (
          <div className="riga-azioni">
            {daCancellare === `tutte-${tipo}` ? (
              <>
                <button
                  type="button"
                  className="pulsante pericolo"
                  disabled={occupato}
                  onClick={() =>
                    void prova(async () => {
                      await cancellaDomande(delTipo.map((d) => d.id));
                      setDaCancellare(null);
                      return `Eliminate ${delTipo.length} domande.`;
                    })
                  }
                >
                  Elimina per sempre tutte le {delTipo.length} domande {NOME_TIPO[tipo].nome}
                </button>
                <button type="button" className="pulsante" onClick={() => setDaCancellare(null)}>
                  Annulla
                </button>
              </>
            ) : (
              <button type="button" className="pulsante discreto" onClick={() => setDaCancellare(`tutte-${tipo}`)}>
                Elimina tutte le domande {NOME_TIPO[tipo].nome}
              </button>
            )}
          </div>
        )}
      </section>

      <CaricaJson
        giaPresenti={giaPresenti}
        occupato={occupato}
        onAggiungi={(nuove) =>
          prova(async () => {
            const n = await aggiungiDomande(nuove);
            return `Aggiunte ${n} domande.`;
          })
        }
      />
    </Pagina>
  );
}

// ───────────────────────── Scrivere o modificare una domanda ─────────────────────────

function Editor({
  iniziale,
  tipoIniziale,
  occupato,
  onSalva,
  onAnnulla,
}: {
  iniziale?: DomandaNuova;
  tipoIniziale: TipoDomanda;
  occupato: boolean;
  onSalva: (d: DomandaNuova) => void;
  onAnnulla: () => void;
}) {
  const [tipo, setTipo] = useState<TipoDomanda>(iniziale?.tipo ?? tipoIniziale);
  const [difficolta, setDifficolta] = useState(iniziale?.difficolta ?? 'normale');
  const [argomento, setArgomento] = useState(iniziale?.argomento ?? ARGOMENTI_DOMANDE[0]);
  const [testo, setTesto] = useState(iniziale?.testo ?? '');
  const [risposte, setRisposte] = useState<string[]>(() =>
    Array.from({ length: LIMITI_DOMANDA.risposteMax }, (_, i) => iniziale?.opzioni[i] ?? ''),
  );
  const [giusta, setGiusta] = useState(iniziale?.corretta ?? 0);
  const [spiegazione, setSpiegazione] = useState(iniziale?.spiegazione ?? '');
  const [errore, setErrore] = useState('');
  const limite = LIMITI_DOMANDA.testo[tipo];

  return (
    <form
      className="editor-domanda"
      onSubmit={(e) => {
        e.preventDefault();
        // Le risposte lasciate vuote non contano: la giusta va ricontata fra quelle scritte.
        const scritte = risposte.map((r, i) => ({ r: r.trim(), i })).filter((x) => x.r !== '');
        const esito = controllaDomanda({
          tipo,
          difficolta,
          argomento,
          testo,
          opzioni: scritte.map((x) => x.r),
          corretta: scritte.findIndex((x) => x.i === giusta),
          spiegazione,
        });
        if ('errore' in esito) setErrore(`Controlla: ${esito.errore}.`);
        else onSalva(esito.domanda);
      }}
    >
      <h3>{iniziale ? 'Modifica la domanda' : 'Nuova domanda'}</h3>
      <div className="editor-riga">
        <label>
          <span className="etichetta">Tipo</span>
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoDomanda)}>
            {TIPI_DOMANDA.map((t) => (
              <option key={t} value={t}>
                {NOME_TIPO[t].nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="etichetta">Difficoltà</span>
          <select value={difficolta} onChange={(e) => setDifficolta(e.target.value as DomandaNuova['difficolta'])}>
            {DIFFICOLTA.map((d) => (
              <option key={d} value={d}>
                {NOME_DIFFICOLTA[d]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="etichetta">Argomento</span>
          <select value={argomento} onChange={(e) => setArgomento(e.target.value as DomandaNuova['argomento'])}>
            {ARGOMENTI_DOMANDE.map((a) => (
              <option key={a} value={a}>
                {ARGOMENTI[a]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        <span className="etichetta">
          Testo della domanda ({testo.trim().length} di {limite} caratteri)
        </span>
        <textarea rows={3} value={testo} maxLength={limite} onChange={(e) => setTesto(e.target.value)} />
      </label>
      <fieldset className="editor-risposte">
        <legend className="etichetta">Risposte (almeno 2, al massimo {LIMITI_DOMANDA.risposta} caratteri): segna quella giusta</legend>
        {risposte.map((r, i) => (
          <div key={i} className="editor-risposta">
            <label className="editor-giusta">
              <input type="radio" name="giusta" checked={giusta === i} onChange={() => setGiusta(i)} />
              <span>{giusta === i ? '✓ giusta' : 'giusta?'}</span>
            </label>
            <span className="risposta-lettera">{LETTERE[i]}</span>
            <input
              type="text"
              value={r}
              maxLength={LIMITI_DOMANDA.risposta}
              aria-label={`Risposta ${LETTERE[i]}`}
              onChange={(e) => setRisposte(risposte.map((x, j) => (j === i ? e.target.value : x)))}
            />
          </div>
        ))}
      </fieldset>
      <label>
        <span className="etichetta">Spiegazione, dopo la risposta (facoltativa, al massimo {LIMITI_DOMANDA.spiegazione} caratteri)</span>
        <textarea rows={2} value={spiegazione} maxLength={LIMITI_DOMANDA.spiegazione} onChange={(e) => setSpiegazione(e.target.value)} />
      </label>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}
      <div className="riga-azioni">
        <button type="submit" className="pulsante primario" disabled={occupato}>
          Salva la domanda
        </button>
        <button type="button" className="pulsante" onClick={onAnnulla}>
          Annulla
        </button>
      </div>
    </form>
  );
}

// ───────────────────────── Caricare un file JSON ─────────────────────────

async function copia(testo: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(testo);
    return true;
  } catch {
    return false;
  }
}

function scarica(nome: string, testo: string): void {
  const url = URL.createObjectURL(new Blob([testo], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CaricaJson({
  giaPresenti,
  occupato,
  onAggiungi,
}: {
  giaPresenti: Set<string>;
  occupato: boolean;
  onAggiungi: (nuove: DomandaNuova[]) => Promise<boolean>;
}) {
  const [testo, setTesto] = useState('');
  const [esito, setEsito] = useState<{ nuove: DomandaNuova[]; doppie: number; errori: string[] } | null>(null);
  const [copiato, setCopiato] = useState('');
  const [istruzioni, setIstruzioni] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const controlla = (t: string) => {
    const { buone, errori } = leggiFileDomande(t);
    const viste = new Set(giaPresenti);
    const nuove: DomandaNuova[] = [];
    for (const d of buone) {
      const k = impronta(d);
      if (!viste.has(k)) nuove.push(d);
      viste.add(k);
    }
    setEsito({ nuove, doppie: buone.length - nuove.length, errori });
  };

  const perTipo = (lista: DomandaNuova[]) =>
    TIPI_DOMANDA.map((t) => [t, lista.filter((d) => d.tipo === t).length] as const)
      .filter(([, n]) => n > 0)
      .map(([t, n]) => `${n} ${NOME_TIPO[t].nome.toLowerCase()}`)
      .join(', ');

  return (
    <section className="foglio">
      <h2>Aggiungi tante domande insieme (JSON)</h2>
      <ol className="passi-json">
        <li>
          Copia le istruzioni e incollale in un LLM (ChatGPT, Claude, Gemini…). Cambia la prima riga: quante domande, di che tipo,
          difficoltà e argomento.
          <div className="riga-azioni">
            <button
              type="button"
              className="pulsante"
              onClick={async () => setCopiato((await copia(istruzioniLlm())) ? 'Istruzioni copiate.' : 'Non riesco a copiare: aprile e selezionale a mano.')}
            >
              Copia le istruzioni per l'LLM
            </button>
            <button type="button" className="pulsante" onClick={() => setIstruzioni(!istruzioni)}>
              {istruzioni ? 'Nascondi le istruzioni' : 'Leggi le istruzioni'}
            </button>
            <button type="button" className="pulsante" onClick={() => scarica('domande-esempio.json', `${ESEMPIO_JSON}\n`)}>
              Scarica l'esempio JSON
            </button>
          </div>
          {copiato && <p className="nota">{copiato}</p>}
          {istruzioni && <pre className="testo-istruzioni">{istruzioniLlm()}</pre>}
        </li>
        <li>
          Incolla qui la risposta dell'LLM, oppure apri un file .json.
          <textarea
            rows={8}
            value={testo}
            spellCheck={false}
            placeholder={'[\n  { "tipo": "raffica", "difficolta": "facile", ... }\n]'}
            onChange={(e) => {
              setTesto(e.target.value);
              setEsito(null);
            }}
          />
          <div className="riga-azioni">
            <button type="button" className="pulsante primario" disabled={!testo.trim()} onClick={() => controlla(testo)}>
              Controlla
            </button>
            <button type="button" className="pulsante" onClick={() => file.current?.click()}>
              Apri un file .json
            </button>
            <input
              ref={file}
              type="file"
              accept=".json,application/json,text/plain"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                const t = await f.text();
                setTesto(t);
                controlla(t);
              }}
            />
          </div>
        </li>
        <li>
          Controlla il risultato e aggiungi.
          {esito && (
            <div className="esito-json">
              <p>
                <strong>{esito.nuove.length}</strong> domande pronte{esito.nuove.length > 0 ? ` (${perTipo(esito.nuove)})` : ''}.
                {esito.doppie > 0 && ` ${esito.doppie} c'erano già: le salto.`}
              </p>
              {esito.errori.length > 0 && (
                <div className="avviso">
                  {esito.errori.length} da correggere (non vengono aggiunte):
                  <ul>
                    {esito.errori.slice(0, 20).map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                    {esito.errori.length > 20 && <li>… e altre {esito.errori.length - 20}.</li>}
                  </ul>
                </div>
              )}
              {esito.nuove.length > 0 && (
                <button
                  type="button"
                  className="pulsante primario"
                  disabled={occupato}
                  onClick={() =>
                    void onAggiungi(esito.nuove).then((riuscita) => {
                      if (!riuscita) return;
                      setTesto('');
                      setEsito(null);
                    })
                  }
                >
                  Aggiungi {esito.nuove.length} domande
                </button>
              )}
            </div>
          )}
        </li>
      </ol>
    </section>
  );
}
