// Preparazione di una partita a Squadre: nomi delle squadre e regole principali.
// La configurazione completa (capitale, stipendio, tasse, preset) arriva con la tappa c.

import { useState } from 'react';
import { MAX_PEDINE, regoleDefault } from '../../content';
import type { Rules } from '../../game';
import { Forma } from '../../ui/identita';
import { schermoIntero } from '../../ui/Palco';
import { Passo } from '../../ui/Passo';
import type { Squadra } from './usePartitaLocale';

const MAX_NOME = 18;

type Acquisto = 'asta' | 'domanda' | 'pieno';
const COME_SI_COMPRA: Array<{ id: Acquisto; nome: string }> = [
  { id: 'asta', nome: 'Asta e quiz' },
  { id: 'domanda', nome: 'Una domanda' },
  { id: 'pieno', nome: 'Prezzo pieno' },
];

type Gestione = 'tutto' | 'prezzi' | 'niente';
const QUALE_GESTIONE: Array<{ id: Gestione; nome: string }> = [
  { id: 'tutto', nome: 'Prezzi e investimenti' },
  { id: 'prezzi', nome: 'Solo prezzi' },
  { id: 'niente', nome: 'Spenta' },
];

/** "90" diventa "1 min 30 s": il tempo dopo il quale i dadi partono da soli. */
function durata(secondi: number): string {
  const min = Math.floor(secondi / 60);
  const sec = secondi % 60;
  if (min === 0) return `${sec} secondi`;
  if (sec === 0) return min === 1 ? '1 minuto' : `${min} minuti`;
  return `${min} min ${sec} s`;
}

export function Impostazioni({ onAvvia }: { onAvvia: (squadre: Squadra[], regole: Rules) => void }) {
  const [quante, setQuante] = useState(MAX_PEDINE.squadre);
  const [nomi, setNomi] = useState<string[]>(() => Array.from({ length: MAX_PEDINE.squadre }, () => ''));
  const [componenti, setComponenti] = useState<string[]>(() => Array.from({ length: MAX_PEDINE.squadre }, () => ''));
  const [regole, setRegole] = useState<Rules>(() => regoleDefault('squadre'));

  const cambia = (lista: string[], i: number, valore: string) => lista.map((v, j) => (j === i ? valore : v));
  const regola = <K extends keyof Rules>(chiave: K, valore: Rules[K]) => setRegole((r) => ({ ...r, [chiave]: valore }));

  // Tre modi di comprare un'attività libera: asta fra tutte le squadre con quiz a raffica sul
  // prezzo, una domanda di calcolo per avere lo sconto, oppure subito a prezzo pieno.
  const comeSiCompra: Acquisto = regole.features.auction ? 'asta' : regole.purchaseQuestions ? 'domanda' : 'pieno';
  const scegliAcquisto = (scelta: Acquisto) =>
    setRegole((r) => ({
      ...r,
      purchaseQuestions: scelta === 'domanda',
      features: { ...r.features, auction: scelta === 'asta', rapidQuiz: scelta === 'asta' },
    }));

  // Gestione delle attività prima del lancio: prezzo scelto dal proprietario e investimenti.
  const qualeGestione: Gestione = regole.features.investments ? 'tutto' : regole.features.ownerPricing ? 'prezzi' : 'niente';
  const scegliGestione = (scelta: Gestione) =>
    setRegole((r) => ({
      ...r,
      features: { ...r.features, ownerPricing: scelta !== 'niente', investments: scelta === 'tutto' },
    }));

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
              <Forma indice={i} size={48} />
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
        <div className="regola">
          <span>Durata massima</span>
          <Passo
            valore={regole.maxMinutes}
            min={10}
            max={60}
            passo={5}
            // Il valore di partenza (43) non è un multiplo di 5: i pulsanti tornano sui multipli.
            onCambia={(n) => regola('maxMinutes', n > regole.maxMinutes ? Math.floor(n / 5) * 5 : Math.ceil(n / 5) * 5)}
            etichetta="Durata massima in minuti"
            mostra={(n) => `${n} minuti`}
          />
        </div>
        <div className="regola">
          <span>Giri massimi</span>
          <Passo
            valore={regole.maxLaps}
            min={1}
            max={12}
            onCambia={(n) => regola('maxLaps', n)}
            etichetta="Numero massimo di giri"
            mostra={(n) => (n === 1 ? '1 giro' : `${n} giri`)}
          />
        </div>
        <div className="regola">
          <span>Tempo per decidere</span>
          <Passo
            valore={regole.decisionSeconds}
            min={15}
            max={90}
            passo={5}
            onCambia={(n) => regola('decisionSeconds', n)}
            etichetta="Secondi per decisione"
            mostra={(n) => `${n} secondi`}
          />
        </div>
        <div className="regola">
          <span>Tempo per tirare i dadi</span>
          <Passo
            valore={regole.turnSeconds}
            min={30}
            max={300}
            passo={30}
            onCambia={(n) => regola('turnSeconds', n)}
            etichetta="Tempo massimo prima del lancio: poi i dadi partono da soli"
            mostra={durata}
          />
        </div>
        <div className="regola">
          <span>Dadi</span>
          <Passo
            valore={regole.diceCount}
            min={1}
            max={2}
            onCambia={(n) => regola('diceCount', n === 1 ? 1 : 2)}
            etichetta="Numero di dadi"
            mostra={(n) => (n === 1 ? '1 dado' : '2 dadi')}
          />
        </div>
        <div className="regola">
          <span>Per comprare</span>
          <div className="quante quante-strette" role="group" aria-label="Come si compra un'attività libera">
            {COME_SI_COMPRA.map((scelta) => (
              <button
                key={scelta.id}
                type="button"
                className={comeSiCompra === scelta.id ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                aria-pressed={comeSiCompra === scelta.id}
                onClick={() => scegliAcquisto(scelta.id)}
              >
                {scelta.nome}
              </button>
            ))}
          </div>
        </div>
        {comeSiCompra === 'asta' && (
          <div className="regola">
            <span>Durata del quiz a raffica</span>
            <Passo
              valore={regole.rapidSeconds}
              min={30}
              max={60}
              passo={5}
              onCambia={(n) => regola('rapidSeconds', n)}
              etichetta="Durata del quiz a raffica dopo l'asta"
              mostra={(n) => `${n} secondi`}
            />
          </div>
        )}
        <div className="regola">
          <span>Gestione attività</span>
          <div className="quante quante-strette" role="group" aria-label="Che cosa possono gestire i proprietari">
            {QUALE_GESTIONE.map((scelta) => (
              <button
                key={scelta.id}
                type="button"
                className={qualeGestione === scelta.id ? 'pulsante scelta scelta-attiva' : 'pulsante scelta'}
                aria-pressed={qualeGestione === scelta.id}
                onClick={() => scegliGestione(scelta.id)}
              >
                {scelta.nome}
              </button>
            ))}
          </div>
        </div>
        <button type="button" className="pulsante primario enorme" onClick={avvia}>
          Avvia la partita
        </button>
      </section>
    </div>
  );
}
