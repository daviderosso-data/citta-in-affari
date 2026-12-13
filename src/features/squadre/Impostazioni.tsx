// Preparazione di una partita a Squadre: nomi delle squadre e regole principali.
// La configurazione completa (capitale, stipendio, tasse, preset) arriva con la tappa c.

import { useState } from 'react';
import { MAX_PEDINE, regoleDefault } from '../../content';
import type { Rules } from '../../game';
import { Personaggio } from '../../ui/identita';
import { schermoIntero } from '../../ui/Palco';
import { RegoleEditor } from './Regole';
import type { Squadra } from './usePartitaLocale';

const MAX_NOME = 18;

export function Impostazioni({ onAvvia }: { onAvvia: (squadre: Squadra[], regole: Rules) => void }) {
  const [quante, setQuante] = useState(MAX_PEDINE.squadre);
  const [nomi, setNomi] = useState<string[]>(() => Array.from({ length: MAX_PEDINE.squadre }, () => ''));
  const [componenti, setComponenti] = useState<string[]>(() => Array.from({ length: MAX_PEDINE.squadre }, () => ''));
  const [regole, setRegole] = useState<Rules>(() => regoleDefault('squadre'));

  const cambia = (lista: string[], i: number, valore: string) => lista.map((v, j) => (j === i ? valore : v));

  const avvia = () => {
    const usati = new Set<string>();
    const squadre: Squadra[] = [];
    for (let i = 0; i < quante; i++) {
      let name = nomi[i].trim().slice(0, MAX_NOME) || `Squadra ${i + 1}`;
      // Due squadre con lo stesso nome si confonderebbero in classifica.
      while (usati.has(name.toLowerCase())) name = `${name} ${i + 1}`;
      usati.add(name.toLowerCase());
      squadre.push({ id: `s${i + 1}`, name, members: componenti[i].trim() });
    }
    onAvvia(squadre, regole);
  };

  return (
    <div className="impostazioni">
      <header className="impostazioni-testa">
        <div>
          <h1>Città in Affari</h1>
          <p>Nuova partita a squadre, su un solo schermo.</p>
        </div>
        <button type="button" className="pulsante secondario" onClick={schermoIntero}>
          Schermo intero
        </button>
      </header>

      <section className="impostazioni-squadre">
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
        <ul className="elenco-squadre">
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
                  onChange={(e) => setNomi(cambia(nomi, i, e.target.value))}
                />
              </label>
              <label>
                <span className="etichetta">Componenti: solo nickname (facoltativo)</span>
                <input
                  type="text"
                  value={componenti[i]}
                  maxLength={80}
                  placeholder="es. Leo, Sara, Mati"
                  onChange={(e) => setComponenti(cambia(componenti, i, e.target.value))}
                />
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="impostazioni-regole">
        <h2>Regole</h2>
        <RegoleEditor regole={regole} setRegole={setRegole} />
        <button type="button" className="pulsante primario enorme" onClick={avvia}>
          Avvia la partita
        </button>
      </section>
    </div>
  );
}
