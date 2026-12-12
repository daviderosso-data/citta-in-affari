// Le regole che il docente può cambiare prima di una partita. Lo stesso pannello serve alla
// partita veloce senza database e alla creazione di una partita dall'area docente.

import type { Dispatch, SetStateAction } from 'react';
import type { Rules } from '../../game';
import { Passo } from '../../ui/Passo';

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

export function RegoleEditor({ regole, setRegole }: { regole: Rules; setRegole: Dispatch<SetStateAction<Rules>> }) {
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

  return (
    <>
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
    </>
  );
}
