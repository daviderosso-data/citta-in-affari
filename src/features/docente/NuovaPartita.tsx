// Creazione di una partita dall'area docente: classe, modalità, squadre, livello delle domande, regole.
// Schermata da LIM (palco 16:9).

import { useTitolo } from '../../lib/finestre';
import { useEffect, useState } from 'react';
import { LIVELLI_PARTITA, MAX_PEDINE, NOME_DIFFICOLTA, domandePartita, regoleDefault, type LivelloPartita } from '../../content';
import type { Mode, Rules } from '../../game';
import { vai } from '../../lib/percorso';
import { cancellaPreset, creaPartita, elencoClassi, elencoDomande, elencoPreset, messaggioDocente, salvaPreset } from '../../net/docente';
import type { Classe, Preset } from '../../net/tipi';
import { Personaggio } from '../../ui/identita';
import { Palco } from '../../ui/Palco';
import { RegoleEditor } from '../squadre/Regole';

const MAX_NOME = 18;
const MODI: Array<{ id: Mode; nome: string; nota: string }> = [
  { id: 'squadre', nome: 'Squadre', nota: 'Si gioca tutti sulla lavagna dal tuo PC. Gli alunni non entrano: li metti tu nelle squadre.' },
  { id: 'individuale', nome: 'Individuale', nota: 'Ognuno entra con il codice dal PC della scuola (o dal telefono). La lavagna mostra la città.' },
];

/** Le regole salvate possono essere più vecchie di quelle di oggi: i campi mancanti prendono il default. */
function conDefault(mode: Mode, salvate: Rules): Rules {
  const base = regoleDefault(mode);
  return { ...base, ...salvate, mode, features: { ...base.features, ...salvate.features } };
}

export function NuovaPartita() {
  useTitolo('Nuova partita');
  const [classi, setClassi] = useState<Classe[] | null>(null);
  const [classe, setClasse] = useState('');
  const [modo, setModo] = useState<Mode>('squadre');
  const [quante, setQuante] = useState(MAX_PEDINE.squadre);
  const [nomi, setNomi] = useState<string[]>(() => Array.from({ length: MAX_PEDINE.squadre }, () => ''));
  const [regole, setRegole] = useState<Rules>(() => regoleDefault('squadre'));
  const [preset, setPreset] = useState<Preset[]>([]);
  const [presetScelto, setPresetScelto] = useState('');
  const [dialogo, setDialogo] = useState(false);
  const [nomePreset, setNomePreset] = useState('');
  const [livello, setLivello] = useState<LivelloPartita>('normale');
  const [errore, setErrore] = useState('');
  const [occupato, setOccupato] = useState(false);

  useEffect(() => {
    elencoClassi().then(
      (c) => {
        setClassi(c);
        setClasse((prima) => prima || (c[0]?.id ?? ''));
      },
      (e) => setErrore(messaggioDocente(e)),
    );
  }, []);

  useEffect(() => {
    let vivo = true;
    elencoPreset(modo).then(
      (p) => vivo && setPreset(p),
      () => undefined,
    );
    return () => {
      vivo = false;
    };
  }, [modo]);

  const cambiaModo = (m: Mode) => {
    if (m === modo) return;
    setModo(m);
    setRegole(regoleDefault(m));
    setPresetScelto('');
  };

  const scegliPreset = (id: string) => {
    setPresetScelto(id);
    const p = preset.find((x) => x.id === id);
    setRegole(p ? conDefault(modo, p.rules) : regoleDefault(modo));
  };

  const apri = async () => {
    if (!classe || occupato) return;
    setOccupato(true);
    setErrore('');
    try {
      const usati = new Set<string>();
      const squadre: string[] = [];
      for (let i = 0; i < quante; i++) {
        let nome = nomi[i].trim().slice(0, MAX_NOME) || `Squadra ${i + 1}`;
        // Due squadre con lo stesso nome si confonderebbero in classifica.
        while (usati.has(nome.toLowerCase())) nome = `${nome} ${i + 1}`.slice(0, MAX_NOME);
        usati.add(nome.toLowerCase());
        squadre.push(nome);
      }
      // Le domande si copiano nella partita: cambiarle dopo non tocca questa partita.
      const domande = domandePartita(await elencoDomande(), livello);
      const partita = await creaPartita({
        classId: classe,
        mode: modo,
        rules: regole,
        seatsMax: modo === 'squadre' ? quante : MAX_PEDINE.individuale,
        squadre: modo === 'squadre' ? squadre : undefined,
        domande,
      });
      vai(`/docente/partita/${partita.id}`, true);
    } catch (e) {
      setErrore(messaggioDocente(e));
      setOccupato(false);
    }
  };

  return (
    <Palco>
      <div className="impostazioni nuova-partita">
        <header className="impostazioni-testa">
          <div>
            <h1>Nuova partita</h1>
            <p>Scegli classe, modalità e regole. Poi si apre la sala d'attesa.</p>
          </div>
          <button type="button" className="pulsante secondario" onClick={() => vai('/docente')}>
            Annulla
          </button>
        </header>

        <section className="impostazioni-squadre">
          <div className="nuova-riga">
            <label className="nuova-classe">
              <span className="etichetta">Classe</span>
              <select value={classe} onChange={(e) => setClasse(e.target.value)} disabled={!classi}>
                {(classi ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <span className="etichetta">Modalità</span>
              <div className="quante" role="group" aria-label="Modalità">
                {MODI.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={m.id === modo ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                    aria-pressed={m.id === modo}
                    onClick={() => cambiaModo(m.id)}
                  >
                    {m.nome}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="nuova-nota">{MODI.find((m) => m.id === modo)!.nota}</p>

          <div className="nuova-livelli">
            <span className="etichetta">Domande</span>
            <div className="quante" role="group" aria-label="Livello delle domande">
              {LIVELLI_PARTITA.map((l) => (
                <button
                  key={l}
                  type="button"
                  className={l === livello ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                  aria-pressed={l === livello}
                  onClick={() => setLivello(l)}
                >
                  {NOME_DIFFICOLTA[l]}
                </button>
              ))}
            </div>
          </div>
          <p className="nuova-nota">
            {livello === 'normale'
              ? 'Soprattutto domande normali, qualcuna facile e poche difficili.'
              : 'Soprattutto domande difficili, qualcuna normale e pochissime facili.'}
          </p>


          {modo === 'squadre' ? (
            <>
              <h2>Squadre</h2>
              <div className="quante" role="group" aria-label="Numero di squadre">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={n === quante ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                    aria-pressed={n === quante}
                    onClick={() => setQuante(n)}
                  >
                    {n} squadre
                  </button>
                ))}
              </div>
              <ul className="nuova-squadre">
                {Array.from({ length: quante }, (_, i) => (
                  <li key={i}>
                    <Personaggio indice={i} size={48} />
                    <label>
                      <span className="etichetta">Nome della squadra {i + 1}</span>
                      <input
                        type="text"
                        value={nomi[i]}
                        maxLength={MAX_NOME}
                        placeholder={`Squadra ${i + 1}`}
                        onChange={(e) => setNomi(nomi.map((v, j) => (j === i ? e.target.value : v)))}
                      />
                    </label>
                  </li>
                ))}
              </ul>
              <p className="nuova-nota">Nella sala d'attesa metti tu gli alunni della classe nelle squadre (o li dividi a caso).</p>
            </>
          ) : (
            <>
              <h2>Giocatori</h2>
              <p className="testo-medio">
                Fino a {MAX_PEDINE.individuale} pedine. Ogni studente entra dal PC o dal telefono e riceve la sua; quando le pedine sono
                finite, chi arriva gioca in coppia con un compagno.
              </p>
            </>
          )}

          {errore && (
            <p className="avviso-palco" role="alert">
              {errore}
            </p>
          )}
        </section>

        <section className="impostazioni-regole">
          <div className="nuova-riga nuova-preset-regole">
            <h2>Regole</h2>
            <label className="nuova-classe">
              <select aria-label="Regole di partenza" value={presetScelto} onChange={(e) => scegliPreset(e.target.value)}>
                <option value="">Regole consigliate</option>
                {preset.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="pulsante"
              onClick={() => {
                setNomePreset('');
                setDialogo(true);
              }}
            >
              Salva queste regole
            </button>
          </div>
          <RegoleEditor regole={regole} setRegole={setRegole} />
          <button type="button" className="pulsante primario enorme" disabled={!classe || occupato} onClick={() => void apri()}>
            Apri la sala d'attesa
          </button>
        </section>

        {dialogo && (
          <div className="velo">
            <form
              className="dialogo"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!nomePreset.trim()) return;
                try {
                  const nuovo = await salvaPreset(nomePreset, modo, regole);
                  setPreset([...preset, nuovo]);
                  setPresetScelto(nuovo.id);
                  setDialogo(false);
                  setErrore('');
                } catch (err) {
                  setErrore(messaggioDocente(err));
                  setDialogo(false);
                }
              }}
            >
              <h2>Salva queste regole</h2>
              <label>
                <span className="etichetta">Nome (per ritrovarle la prossima volta)</span>
                <input type="text" value={nomePreset} maxLength={40} placeholder="es. Partita corta" onChange={(e) => setNomePreset(e.target.value)} />
              </label>
              {preset.length > 0 && (
                <div>
                  <span className="etichetta">Regole già salvate: tocca per eliminarle</span>
                  <div className="quante">
                    {preset.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="pulsante scelta"
                        onClick={async () => {
                          await cancellaPreset(p.id).catch(() => undefined);
                          setPreset(preset.filter((x) => x.id !== p.id));
                          if (presetScelto === p.id) setPresetScelto('');
                        }}
                      >
                        ✕ {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="dialogo-azioni">
                <button type="button" className="pulsante secondario" onClick={() => setDialogo(false)}>
                  Indietro
                </button>
                <button type="submit" className="pulsante primario" disabled={!nomePreset.trim()}>
                  Salva
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </Palco>
  );
}
