// Il risultato personale a partita finita: posizione, punteggio, commento e risposte per argomento.
// Lo legge solo il telefono che ha giocato (funzione mio_risultato, con il token nel browser).

import { useEffect, useState } from 'react';
import { ARGOMENTI } from '../../content/commenti';
import { numero } from '../../lib/formato';
import { mioRisultato, type MioRisultato } from '../../net/giocatore';

/** I risultati arrivano nel database qualche secondo dopo la fine: si riprova finché non ci sono. */
export function useMioRisultato(codice: string): MioRisultato | null {
  const [risultato, setRisultato] = useState<MioRisultato | null>(null);
  useEffect(() => {
    let vivo = true;
    let tentativi = 0;
    let t: ReturnType<typeof setTimeout>;
    const prova = () => {
      tentativi += 1;
      mioRisultato(codice)
        .then((r) => {
          if (!vivo) return;
          if (r) setRisultato(r);
          else if (tentativi < 20) t = setTimeout(prova, 3000);
        })
        .catch(() => {
          if (vivo && tentativi < 20) t = setTimeout(prova, 3000);
        });
    };
    prova();
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [codice]);
  return risultato;
}

/** Una barra "quante giuste sul totale": il numero è sempre scritto accanto, la barra aiuta l'occhio. */
export function Barra({ parte, tutto }: { parte: number; tutto: number }) {
  const quota = tutto > 0 ? Math.round((parte / tutto) * 100) : 0;
  return (
    <span className="barra" aria-hidden="true">
      <span style={{ width: `${quota}%` }} />
    </span>
  );
}

/** Commento finale e risposte per argomento. */
export function Commento({ risultato }: { risultato: MioRisultato }) {
  return (
    <>
      {risultato.commento.length > 0 && (
        <section className="foglio">
          <h2>Com'è andata</h2>
          <ul className="commento">
            {risultato.commento.map((frase, i) => (
              <li key={i}>{frase}</li>
            ))}
          </ul>
        </section>
      )}
      {risultato.argomenti.length > 0 && (
        <section className="foglio">
          <h2>Risposte per argomento</h2>
          <ul className="argomenti">
            {risultato.argomenti.map((a) => (
              <li key={a.topic}>
                <span>{ARGOMENTI[a.topic as keyof typeof ARGOMENTI] ?? a.topic}</span>
                <strong>
                  {a.corrette} su {a.domande}
                </strong>
                <Barra parte={a.corrette} tutto={a.domande} />
              </li>
            ))}
          </ul>
          <p className="nota">Contano tutte le domande: anche quiz a raffica e investimenti.</p>
        </section>
      )}
    </>
  );
}

/** Per chi ha giocato a squadre sulla lavagna: il risultato della propria squadra, sul telefono. */
export function RisultatoSquadra({ codice }: { codice: string }) {
  const risultato = useMioRisultato(codice);
  if (!risultato) return null;
  return (
    <>
      <section className="foglio centrato">
        <p className="etichetta">La tua squadra</p>
        <p className="posto-finale">
          {risultato.posizione}° <small>su {risultato.pedine}</small>
        </p>
        <p className="arrivo">
          <strong>{numero(risultato.punteggio)}</strong> punti
        </p>
      </section>
      <Commento risultato={risultato} />
    </>
  );
}
