// Area docente: i risultati di una partita finita e la classifica cumulativa di una classe.
// Sullo schermo compaiono solo i nickname (queste pagine si possono proiettare); nome e
// cognome finiscono solo nel file esportato, che resta al docente.

import { useEffect, useState } from 'react';
import { ARGOMENTI } from '../../content/commenti';
import type { Mode } from '../../game';
import { euro, numero } from '../../lib/formato';
import { vai } from '../../lib/percorso';
import { elencoClassi, elencoPartite, leggiPartita, messaggioDocente } from '../../net/docente';
import { argomentiClasse, classificaClasse, leggiRisultati } from '../../net/risultati';
import type { RigaArgomento, RigaClassifica, RigaRisultato } from '../../net/risultati';
import type { Classe, PartitaDb } from '../../net/tipi';
import { Personaggio } from '../../ui/identita';
import { Barra } from '../giocatore/Risultato';
import { Pagina } from './AreaDocente';

const MODO = { squadre: 'Squadre', individuale: 'Individuale' } as const;

function giorno(iso: string | null): string {
  // Anche l'ora: due partite dello stesso giorno devono potersi distinguere.
  return iso
    ? new Date(iso).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : '';
}

/** Chi c'è dietro una pedina, con i soli nickname. */
function nomi(r: RigaRisultato): { titolo: string; sotto: string } {
  const nick = r.persone.map((p) => p.nickname).join(', ');
  if (r.nome) return { titolo: r.nome, sotto: nick };
  return { titolo: nick || 'Giocatore non più in elenco', sotto: '' };
}

function Argomenti({ righe }: { righe: RigaArgomento[] }) {
  if (righe.length === 0) return <p className="nota">Ancora nessuna risposta registrata.</p>;
  return (
    <ul className="argomenti">
      {righe.map((a) => (
        <li key={a.topic}>
          <span>{ARGOMENTI[a.topic] ?? a.topic}</span>
          <strong>
            {numero(a.corrette)} su {numero(a.domande)}
          </strong>
          <Barra parte={a.corrette} tutto={a.domande} />
        </li>
      ))}
    </ul>
  );
}

// ───────────────────────── Una partita ─────────────────────────

export function RisultatiPartita({ id }: { id: string }) {
  const [partita, setPartita] = useState<PartitaDb | null | undefined>(undefined);
  const [classe, setClasse] = useState<Classe | null>(null);
  const [righe, setRighe] = useState<RigaRisultato[]>([]);
  const [argomenti, setArgomenti] = useState<RigaArgomento[]>([]);
  const [aperta, setAperta] = useState<string | null>(null);
  const [errore, setErrore] = useState('');

  useEffect(() => {
    let vivo = true;
    (async () => {
      const p = await leggiPartita(id);
      if (!vivo) return;
      setPartita(p);
      if (!p) return;
      const [classi, r, a] = await Promise.all([elencoClassi(), leggiRisultati(id), argomentiClasse(p.class_id, id)]);
      if (!vivo) return;
      setClasse(classi.find((c) => c.id === p.class_id) ?? null);
      setRighe(r);
      setArgomenti(a);
    })().catch((e) => vivo && setErrore(messaggioDocente(e)));
    return () => {
      vivo = false;
    };
  }, [id]);

  const indietro = { testo: 'Area docente', percorso: '/docente' };
  if (partita === undefined) return <Pagina titolo="Risultati">{<p>{errore || 'Carico…'}</p>}</Pagina>;
  if (partita === null)
    return (
      <Pagina titolo="Partita non trovata" indietro={indietro}>
        <p>Questa partita non esiste più.</p>
      </Pagina>
    );

  const squadre = partita.mode === 'squadre';
  return (
    <Pagina titolo="Risultati" indietro={indietro}>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}
      <p className="sottotitolo">
        {classe?.name ?? ''}, {MODO[partita.mode]}. {giorno(partita.ended_at ?? partita.created_at)}
      </p>

      <section className="foglio">
        <h2>Classifica</h2>
        {righe.length === 0 ? (
          <p className="nota">
            {partita.status === 'finita'
              ? 'Per questa partita non ci sono risultati salvati.'
              : 'La partita non è ancora finita: i risultati compaiono alla fine.'}
          </p>
        ) : (
          <ul className="risultati">
            {righe.map((r) => {
              const n = nomi(r);
              const d = r.details;
              const espansa = aperta === r.seat_id;
              return (
                <li key={r.seat_id}>
                  <div className="risultato-riga">
                    <span className="risultato-posto">{r.position}°</span>
                    <Personaggio indice={d.colore ?? r.indice} size={30} />
                    <span className="risultato-nome">
                      <strong>{n.titolo}</strong>
                      {n.sotto && <span className="dettaglio">{n.sotto}</span>}
                    </span>
                    <span className="risultato-punti">
                      <strong>{numero(r.score)}</strong> punti
                    </span>
                    <button type="button" className="pulsante" aria-expanded={espansa} onClick={() => setAperta(espansa ? null : r.seat_id)}>
                      {espansa ? 'Chiudi' : 'Dettagli'}
                    </button>
                  </div>
                  {espansa && (
                    <div className="risultato-dettagli">
                      <ul className="commento">
                        {r.comment.map((frase, i) => (
                          <li key={i}>{frase}</li>
                        ))}
                      </ul>
                      <dl className="cifre">
                        <div>
                          <dt>Patrimonio netto</dt>
                          <dd>{euro(r.net_worth)}</dd>
                        </div>
                        <div>
                          <dt>Punti patrimonio</dt>
                          <dd>{numero(r.wealth_points)}</dd>
                        </div>
                        <div>
                          <dt>Risposte corrette</dt>
                          <dd>{r.asked > 0 ? `${r.correct} su ${r.asked}` : '—'}</dd>
                        </div>
                        <div>
                          <dt>Punti ragionamento</dt>
                          <dd>{numero(r.answer_points)}</dd>
                        </div>
                        <div>
                          <dt>Contanti</dt>
                          <dd>{euro(d.contanti)}</dd>
                        </div>
                        <div>
                          <dt>Prestiti da restituire</dt>
                          <dd>{euro(d.prestiti)}</dd>
                        </div>
                        <div>
                          <dt>Tasse versate</dt>
                          <dd>{euro(d.tasse)}</dd>
                        </div>
                        <div>
                          <dt>Interessi pagati</dt>
                          <dd>{euro(d.interessi)}</dd>
                        </div>
                      </dl>
                      <p className="nota">
                        {d.attivita.length > 0 ? `Attività: ${d.attivita.join(', ')}.` : 'Nessuna attività.'} Giri completati: {d.giri}.
                      </p>
                      {d.argomenti.length > 0 && <Argomenti righe={d.argomenti} />}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="foglio">
        <h2>Risposte per argomento</h2>
        <p className="nota">
          Tutta la classe, in questa partita. {squadre ? 'Ogni squadra conta una volta.' : 'Una coppia conta una volta.'}
        </p>
        <Argomenti righe={argomenti} />
      </section>

      <section className="foglio">
        <h2>Altro</h2>
        <div className="riga-azioni">
          <button type="button" className="pulsante" onClick={() => vai(`/docente/classe/${partita.class_id}/classifica`)}>
            Classifica della classe
          </button>
          <button type="button" className="pulsante" disabled={righe.length === 0} onClick={() => esporta(classe?.name ?? 'classe', partita, righe)}>
            Esporta i risultati (CSV)
          </button>
        </div>
        <p className="nota">Il file esportato contiene nomi e cognomi: tienilo per te.</p>
      </section>
    </Pagina>
  );
}

/** Una riga per studente, con nome e cognome: è il file per il registro del docente. */
function esporta(classe: string, partita: PartitaDb, righe: RigaRisultato[]): void {
  const cella = (t: string | number) => `"${String(t).replace(/"/g, '""')}"`;
  const tabella: (string | number)[][] = [
    ['Posizione', 'Squadra', 'Nickname', 'Nome', 'Cognome', 'Punteggio', 'Patrimonio netto', 'Risposte corrette', 'Domande', 'Commento'],
  ];
  for (const r of righe) {
    const persone = r.persone.length > 0 ? r.persone : [{ nickname: '', first_name: '', last_name: '' }];
    for (const p of persone)
      tabella.push([r.position, r.nome, p.nickname, p.first_name, p.last_name, r.score, r.net_worth, r.correct, r.asked, r.comment.join(' ')]);
  }
  const testo = '﻿' + tabella.map((r) => r.map(cella).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([testo], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  const data = (partita.ended_at ?? partita.created_at).slice(0, 10);
  a.download = `${classe.replace(/[^\p{L}\p{N}]+/gu, '-')}-risultati-${data}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ───────────────────────── Tutta la classe ─────────────────────────

type Ordine = 'totale' | 'media';

export function ClassificaClasse({ id }: { id: string }) {
  const [classe, setClasse] = useState<Classe | null | undefined>(undefined);
  const [modo, setModo] = useState<Mode | null>(null);
  const [ordine, setOrdine] = useState<Ordine>('totale');
  const [righe, setRighe] = useState<RigaClassifica[] | null>(null);
  const [argomenti, setArgomenti] = useState<RigaArgomento[]>([]);
  const [partite, setPartite] = useState<PartitaDb[]>([]);
  const [errore, setErrore] = useState('');

  useEffect(() => {
    let vivo = true;
    Promise.all([elencoClassi(), argomentiClasse(id), elencoPartite()])
      .then(([classi, a, p]) => {
        if (!vivo) return;
        setClasse(classi.find((c) => c.id === id) ?? null);
        setArgomenti(a);
        setPartite(p.filter((x) => x.class_id === id && x.status === 'finita'));
      })
      .catch((e) => vivo && setErrore(messaggioDocente(e)));
    return () => {
      vivo = false;
    };
  }, [id]);

  useEffect(() => {
    let vivo = true;
    classificaClasse(id, modo).then(
      (r) => vivo && setRighe(r),
      (e) => vivo && setErrore(messaggioDocente(e)),
    );
    return () => {
      vivo = false;
    };
  }, [id, modo]);

  const indietro = { testo: 'Area docente', percorso: '/docente' };
  if (classe === undefined) return <Pagina titolo="Classifica">{<p>{errore || 'Carico…'}</p>}</Pagina>;
  if (classe === null)
    return (
      <Pagina titolo="Classe non trovata" indietro={indietro}>
        <p>Questa classe non esiste più.</p>
      </Pagina>
    );

  const valore = (r: RigaClassifica) => (ordine === 'totale' ? r.punti_totali : r.punti_medi);
  const ordinate = [...(righe ?? [])].sort((a, b) => valore(b) - valore(a) || b.migliore - a.migliore || a.nickname.localeCompare(b.nickname, 'it'));
  // A pari punti, stessa posizione.
  const posti: number[] = [];
  ordinate.forEach((r, i) => posti.push(i > 0 && valore(ordinate[i - 1]) === valore(r) ? posti[i - 1] : i + 1));

  const scelta = <T,>(attuale: T, valoreScelta: T, testo: string, imposta: (v: T) => void) => (
    <button
      type="button"
      className={attuale === valoreScelta ? 'pulsante scelta-pagina attiva' : 'pulsante scelta-pagina'}
      aria-pressed={attuale === valoreScelta}
      onClick={() => imposta(valoreScelta)}
    >
      {testo}
    </button>
  );

  return (
    <Pagina titolo={`Classifica: ${classe.name}`} indietro={indietro}>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}

      <section className="foglio">
        <h2>Classifica della classe</h2>
        <div className="filtri">
          <div className="riga-azioni" role="group" aria-label="Partite da contare">
            {scelta<Mode | null>(modo, null, 'Tutte le partite', setModo)}
            {scelta<Mode | null>(modo, 'individuale', 'Individuale', setModo)}
            {scelta<Mode | null>(modo, 'squadre', 'Squadre', setModo)}
          </div>
          <div className="riga-azioni" role="group" aria-label="Ordine">
            {scelta<Ordine>(ordine, 'totale', 'Punti totali', setOrdine)}
            {scelta<Ordine>(ordine, 'media', 'Media a partita', setOrdine)}
          </div>
        </div>
        {righe === null ? (
          <p>Carico…</p>
        ) : ordinate.length === 0 ? (
          <p className="nota">Ancora nessuna partita finita{modo ? ' in questa modalità' : ''}.</p>
        ) : (
          <table className="tabella-studenti tabella-classifica">
            <thead>
              <tr>
                <th>Pos.</th>
                <th>Nickname</th>
                <th className="numero">Partite</th>
                <th className="numero">Punti totali</th>
                <th className="numero">Media</th>
                <th className="numero">Migliore</th>
                <th className="numero">Vittorie</th>
                <th className="numero">Risposte giuste</th>
              </tr>
            </thead>
            <tbody>
              {ordinate.map((r, i) => (
                <tr key={r.student_id}>
                  <td data-etichetta="Posizione">{posti[i]}°</td>
                  <td>
                    <strong>{r.nickname}</strong>
                  </td>
                  <td className="numero" data-etichetta="Partite">
                    {numero(r.partite)}
                  </td>
                  <td className={ordine === 'totale' ? 'numero in-ordine' : 'numero'} data-etichetta="Punti totali">
                    {numero(r.punti_totali)}
                  </td>
                  <td className={ordine === 'media' ? 'numero in-ordine' : 'numero'} data-etichetta="Media">
                    {numero(Math.round(r.punti_medi))}
                  </td>
                  <td className="numero" data-etichetta="Migliore">
                    {numero(r.migliore)}
                  </td>
                  <td className="numero" data-etichetta="Vittorie">
                    {numero(r.vittorie)}
                  </td>
                  <td className="numero" data-etichetta="Risposte giuste">
                    {r.domande > 0 ? `${numero(r.corrette)} su ${numero(r.domande)}` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="nota">Qui compaiono solo i nickname: la pagina si può proiettare. Chi gioca in squadra o in coppia prende i punti della sua pedina.</p>
      </section>

      <section className="foglio">
        <h2>Risposte per argomento</h2>
        <p className="nota">Tutte le partite della classe: dove si sbaglia di più conviene ripassare.</p>
        <Argomenti righe={argomenti} />
      </section>

      <section className="foglio">
        <h2>Partite finite</h2>
        <ul className="righe">
          {partite.map((p) => (
            <li key={p.id}>
              <div>
                <strong>{MODO[p.mode]}</strong>
                <span className="dettaglio">
                  {giorno(p.ended_at ?? p.created_at)}. Codice {p.code}
                </span>
              </div>
              <button type="button" className="pulsante" onClick={() => vai(`/docente/risultati/${p.id}`)}>
                Risultati
              </button>
            </li>
          ))}
          {partite.length === 0 && <li className="vuoto">Ancora nessuna partita finita.</li>}
        </ul>
      </section>
    </Pagina>
  );
}
