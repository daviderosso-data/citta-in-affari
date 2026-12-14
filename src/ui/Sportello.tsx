// Lo sportello della banca, uguale su lavagna e telefono: prima si sceglie che cosa fare
// (chiedere un prestito o restituirlo), poi quanto. Prima c'era un solo − / + per due
// operazioni opposte, e non si capiva da che parte andare.

import { useState } from 'react';
import { euro } from '../lib/formato';
import { Passo } from './Passo';

export type Operazione = 'prestito' | 'rimborso';

export function useSportello(): [Operazione | null, (o: Operazione | null) => void, number, (n: number) => void] {
  const [operazione, setOperazione] = useState<Operazione | null>(null);
  const [quanto, setQuanto] = useState(0);
  return [operazione, setOperazione, quanto, setQuanto];
}

/** Importo con il segno, come lo vuole l'azione BANK: + prestito, − rimborso, 0 niente. */
export function importoBanca(operazione: Operazione | null, quanto: number): number {
  if (!operazione) return 0;
  return operazione === 'prestito' ? quanto : -quanto;
}

export function testoConferma(operazione: Operazione | null, quanto: number): string {
  if (!operazione || quanto <= 0) return 'Conferma';
  return operazione === 'prestito' ? `Chiedi ${euro(quanto)}` : `Restituisci ${euro(quanto)}`;
}

export function SceltaBanca({
  taglio,
  massimoPrestito,
  massimoRimborso,
  tetto,
  tassoPct,
  operazione,
  onOperazione,
  quanto,
  onQuanto,
  notaClasse = 'nota',
}: {
  taglio: number;
  massimoPrestito: number;
  massimoRimborso: number;
  /** Debito massimo (rules.loanMax), solo per il testo. */
  tetto: number;
  tassoPct: number;
  operazione: Operazione | null;
  onOperazione: (o: Operazione) => void;
  quanto: number;
  onQuanto: (n: number) => void;
  notaClasse?: string;
}) {
  const scegli = (o: Operazione) => {
    onOperazione(o);
    onQuanto(taglio);
  };
  const interessi = Math.round((quanto * tassoPct) / 100);
  const massimo = operazione === 'prestito' ? massimoPrestito : massimoRimborso;

  let nota: string;
  if (operazione === 'prestito') nota = `Interessi: ${euro(interessi)} in più a ogni passaggio dal Via (${tassoPct}%).`;
  else if (operazione === 'rimborso') nota = `Risparmi ${euro(interessi)} di interessi a ogni passaggio dal Via.`;
  else
    nota = `Prestiti a tagli da ${euro(taglio)}, fino a ${euro(tetto)} di debito. Su ${euro(taglio)} paghi ${euro(Math.round((taglio * tassoPct) / 100))} di interessi a ogni giro.`;

  return (
    <>
      <div className="banca-scelta" role="group" aria-label="Che cosa vuoi fare">
        <button
          type="button"
          className={operazione === 'prestito' ? 'pulsante banca-opzione scelta' : 'pulsante banca-opzione'}
          aria-pressed={operazione === 'prestito'}
          disabled={massimoPrestito < taglio}
          onClick={() => scegli('prestito')}
        >
          Chiedi un prestito
        </button>
        <button
          type="button"
          className={operazione === 'rimborso' ? 'pulsante banca-opzione scelta' : 'pulsante banca-opzione'}
          aria-pressed={operazione === 'rimborso'}
          disabled={massimoRimborso < taglio}
          onClick={() => scegli('rimborso')}
        >
          Restituisci
        </button>
      </div>
      {operazione && (
        <Passo
          valore={quanto}
          min={taglio}
          max={massimo}
          passo={taglio}
          onCambia={onQuanto}
          etichetta={operazione === 'prestito' ? 'Importo del prestito' : 'Importo da restituire'}
          mostra={(n) => euro(n)}
        />
      )}
      <p className={notaClasse}>{nota}</p>
    </>
  );
}
