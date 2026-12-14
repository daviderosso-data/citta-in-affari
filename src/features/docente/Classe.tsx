// Gli studenti di una classe. È l'unica pagina con nomi e cognomi: non va proiettata.

import { useCallback, useEffect, useState } from 'react';
import { leggiElenco } from '../../lib/elenco';
import { vai } from '../../lib/percorso';
import {
  aggiornaStudente,
  aggiungiStudente,
  cancellaClasse,
  cancellaStudente,
  elencoClassi,
  elencoStudenti,
  messaggioDocente,
  rinominaClasse,
} from '../../net/docente';
import type { Classe, Studente } from '../../net/tipi';
import { Pagina } from './AreaDocente';

const VUOTO = { nickname: '', first_name: '', last_name: '' };

export function PaginaClasse({ id }: { id: string }) {
  const [classe, setClasse] = useState<Classe | null | undefined>(undefined);
  const [studenti, setStudenti] = useState<Studente[]>([]);
  const [errore, setErrore] = useState('');
  const [nuovo, setNuovo] = useState(VUOTO);
  const [modifica, setModifica] = useState<(typeof VUOTO & { id: string }) | null>(null);
  const [conferma, setConferma] = useState<string | null>(null); // id dello studente, oppure "classe"
  const [nome, setNome] = useState('');
  const [incollato, setIncollato] = useState('');
  const [esitoElenco, setEsitoElenco] = useState('');

  const carica = useCallback(async () => {
    try {
      const [classi, s] = await Promise.all([elencoClassi(), elencoStudenti(id)]);
      const c = classi.find((x) => x.id === id) ?? null;
      setClasse(c);
      setNome(c?.name ?? '');
      setStudenti(s);
    } catch (e) {
      setErrore(messaggioDocente(e));
    }
  }, [id]);
  useEffect(() => void carica(), [carica]);

  const prova = async (azione: () => Promise<unknown>) => {
    setErrore('');
    try {
      await azione();
      await carica();
    } catch (e) {
      setErrore(messaggioDocente(e));
    }
  };

  if (classe === undefined) return <Pagina titolo="Classe">{<p>Carico…</p>}</Pagina>;
  if (classe === null)
    return (
      <Pagina titolo="Classe non trovata" indietro={{ testo: 'Area docente', percorso: '/docente' }}>
        <p>Questa classe non esiste più.</p>
      </Pagina>
    );

  const completo = (s: typeof VUOTO) => s.nickname.trim().length >= 2 && s.first_name.trim() !== '' && s.last_name.trim() !== '';

  return (
    <Pagina titolo={classe.name} indietro={{ testo: 'Area docente', percorso: '/docente' }}>
      <p className="avviso neutro">Questa pagina mostra nomi e cognomi: non proiettarla sulla lavagna.</p>
      {errore && (
        <p className="avviso" role="alert">
          {errore}
        </p>
      )}

      <section className="foglio">
        <h2>
          Studenti <span className="conta">{studenti.length}</span>
        </h2>
        <table className="tabella-studenti">
          <thead>
            <tr>
              <th>Nickname</th>
              <th>Nome</th>
              <th>Cognome</th>
              <th aria-label="Azioni" />
            </tr>
          </thead>
          <tbody>
            {studenti.map((s) =>
              modifica?.id === s.id ? (
                <tr key={s.id}>
                  {(['nickname', 'first_name', 'last_name'] as const).map((campo) => (
                    <td key={campo}>
                      <input
                        type="text"
                        value={modifica[campo]}
                        maxLength={campo === 'nickname' ? 16 : 40}
                        aria-label={campo === 'nickname' ? 'Nickname' : campo === 'first_name' ? 'Nome' : 'Cognome'}
                        onChange={(e) => setModifica({ ...modifica, [campo]: e.target.value })}
                      />
                    </td>
                  ))}
                  <td className="azioni">
                    <button
                      type="button"
                      className="pulsante primario"
                      disabled={!completo(modifica)}
                      onClick={() =>
                        void prova(() =>
                          aggiornaStudente(s.id, {
                            nickname: modifica.nickname,
                            first_name: modifica.first_name,
                            last_name: modifica.last_name,
                          }).then(() => setModifica(null)),
                        )
                      }
                    >
                      Salva
                    </button>
                    <button type="button" className="pulsante" onClick={() => setModifica(null)}>
                      Annulla
                    </button>
                  </td>
                </tr>
              ) : (
                <tr key={s.id}>
                  <td>
                    <strong>{s.nickname}</strong>
                  </td>
                  <td>{s.first_name}</td>
                  <td>{s.last_name}</td>
                  <td className="azioni">
                    {conferma === s.id ? (
                      <>
                        <button type="button" className="pulsante pericolo" onClick={() => void prova(() => cancellaStudente(s.id).then(() => setConferma(null)))}>
                          Elimina per sempre
                        </button>
                        <button type="button" className="pulsante" onClick={() => setConferma(null)}>
                          Annulla
                        </button>
                      </>
                    ) : (
                      <>
                        <button type="button" className="pulsante" onClick={() => setModifica({ id: s.id, nickname: s.nickname, first_name: s.first_name, last_name: s.last_name })}>
                          Modifica
                        </button>
                        <button type="button" className="pulsante pulsante-elimina" onClick={() => setConferma(s.id)}>
                          Elimina
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ),
            )}
            {studenti.length === 0 && (
              <tr>
                <td colSpan={4} className="vuoto">
                  Ancora nessuno studente. Puoi aggiungerli qui, oppure si aggiungono da soli quando entrano in una partita.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <p className="nota">Eliminando uno studente si cancellano per sempre anche i suoi risultati.</p>
      </section>

      <form
        className="foglio"
        onSubmit={(e) => {
          e.preventDefault();
          if (completo(nuovo)) void prova(() => aggiungiStudente(id, nuovo).then(() => setNuovo(VUOTO)));
        }}
      >
        <h2>Aggiungi uno studente</h2>
        <div className="riga-modulo tre">
          <label>
            <span className="etichetta">Nickname (lo vedono tutti)</span>
            <input type="text" value={nuovo.nickname} maxLength={16} onChange={(e) => setNuovo({ ...nuovo, nickname: e.target.value })} />
          </label>
          <label>
            <span className="etichetta">Nome</span>
            <input type="text" value={nuovo.first_name} maxLength={40} onChange={(e) => setNuovo({ ...nuovo, first_name: e.target.value })} />
          </label>
          <label>
            <span className="etichetta">Cognome</span>
            <input type="text" value={nuovo.last_name} maxLength={40} onChange={(e) => setNuovo({ ...nuovo, last_name: e.target.value })} />
          </label>
          <button type="submit" className="pulsante primario" disabled={!completo(nuovo)}>
            Aggiungi
          </button>
        </div>
      </form>

      <ElencoIncollato
        testo={incollato}
        onTesto={(t) => {
          setIncollato(t);
          setEsitoElenco('');
        }}
        esito={esitoElenco}
        onAggiungi={(righe) =>
          void prova(async () => {
            // Uno alla volta: se un nickname è già usato, gli altri entrano lo stesso.
            const saltati: string[] = [];
            for (const r of righe) {
              try {
                await aggiungiStudente(id, r);
              } catch (e) {
                saltati.push(`${r.nickname}: ${messaggioDocente(e)}`);
              }
            }
            setIncollato('');
            setEsitoElenco(
              `Aggiunti: ${righe.length - saltati.length}.` + (saltati.length ? ` Non aggiunti: ${saltati.join(' ')}` : ''),
            );
          })
        }
      />

      <section className="foglio">
        <h2>La classe</h2>
        <form
          className="riga-modulo"
          onSubmit={(e) => {
            e.preventDefault();
            if (nome.trim()) void prova(() => rinominaClasse(id, nome));
          }}
        >
          <label>
            <span className="etichetta">Nome della classe</span>
            <input type="text" value={nome} maxLength={40} onChange={(e) => setNome(e.target.value)} />
          </label>
          <button type="submit" className="pulsante" disabled={!nome.trim() || nome.trim() === classe.name}>
            Rinomina
          </button>
        </form>
        <div className="riga-azioni">
          <button type="button" className="pulsante" onClick={() => vai(`/docente/classe/${id}/classifica`)}>
            Classifica della classe
          </button>
          <button type="button" className="pulsante" disabled={studenti.length === 0} onClick={() => esporta(classe.name, studenti)}>
            Esporta l'elenco (CSV)
          </button>
          {conferma === 'classe' ? (
            <>
              <button
                type="button"
                className="pulsante pericolo"
                onClick={async () => {
                  try {
                    await cancellaClasse(id);
                    vai('/docente', true);
                  } catch (e) {
                    setErrore(messaggioDocente(e));
                  }
                }}
              >
                Elimina per sempre classe, studenti e partite
              </button>
              <button type="button" className="pulsante" onClick={() => setConferma(null)}>
                Annulla
              </button>
            </>
          ) : (
            <button type="button" className="pulsante pulsante-elimina" onClick={() => setConferma('classe')}>
              Elimina la classe
            </button>
          )}
        </div>
      </section>
    </Pagina>
  );
}

/** Tanti studenti in un colpo: si incolla un elenco (anche da Excel) e si controlla prima di aggiungere. */
function ElencoIncollato({
  testo,
  onTesto,
  esito,
  onAggiungi,
}: {
  testo: string;
  onTesto: (t: string) => void;
  esito: string;
  onAggiungi: (righe: ReturnType<typeof leggiElenco>['studenti']) => void;
}) {
  const letto = leggiElenco(testo);
  return (
    <details className="foglio elenco-incollato">
      <summary>
        <h2>Aggiungi tanti studenti insieme</h2>
      </summary>
      <p className="nota">
        Una riga per studente: <strong>nickname; nome; cognome</strong>. Vanno bene anche tre colonne copiate da Excel o
        Fogli Google.
      </p>
      <textarea
        rows={6}
        value={testo}
        placeholder={'Ambra53; Ambra; Rossi\nBruno70; Bruno; Verdi'}
        aria-label="Elenco degli studenti"
        onChange={(e) => onTesto(e.target.value)}
      />
      {letto.errori.length > 0 && (
        <ul className="avviso elenco-errori">
          {letto.errori.slice(0, 6).map((e) => (
            <li key={e}>{e}</li>
          ))}
          {letto.errori.length > 6 && <li>…e altre {letto.errori.length - 6} righe.</li>}
        </ul>
      )}
      {esito && (
        <p className="avviso neutro" role="status">
          {esito}
        </p>
      )}
      <button
        type="button"
        className="pulsante primario"
        disabled={letto.studenti.length === 0 || letto.errori.length > 0}
        onClick={() => onAggiungi(letto.studenti)}
      >
        {letto.studenti.length === 0
          ? 'Aggiungi'
          : letto.studenti.length === 1
            ? 'Aggiungi 1 studente'
            : `Aggiungi ${letto.studenti.length} studenti`}
      </button>
    </details>
  );
}

/** Scarica l'elenco degli studenti come file CSV (si apre con Excel o Fogli Google). */
function esporta(classe: string, studenti: Studente[]): void {
  const cella = (t: string) => `"${t.replace(/"/g, '""')}"`;
  const righe = [['Nickname', 'Nome', 'Cognome'], ...studenti.map((s) => [s.nickname, s.first_name, s.last_name])];
  const testo = '﻿' + righe.map((r) => r.map(cella).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([testo], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${classe.replace(/[^\p{L}\p{N}]+/gu, '-')}-studenti.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
