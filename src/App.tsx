// Le pagine dell'app (vedi src/lib/percorso.ts):
//   /            pagina iniziale: codice per gli studenti, ingresso per il docente
//   /squadre     partita a squadre sulla lavagna, creata dall'area docente
//   /g/CODICE    PC o telefono dello studente: ingresso e sala d'attesa
//   /docente     area del docente: classi, nuova partita, sala d'attesa sulla lavagna
// Ogni partita nasce dall'area docente (niente più "partita veloce"): senza database il sito
// mostra solo un avviso.

import { lazy, Suspense, useEffect } from 'react';
import { Home } from './features/home/Home';
import { Schermo } from './features/squadre/Schermo';
import { usePartitaLocale, type PartitaLocale } from './features/squadre/usePartitaLocale';
import { usePercorso, vai } from './lib/percorso';
import { databaseAttivo } from './net/config';
import { Palco } from './ui/Palco';

// Le pagine che usano il database si scaricano solo quando servono.
const Entra = lazy(() => import('./features/giocatore/Entra').then((m) => ({ default: m.Entra })));
const AreaDocente = lazy(() => import('./features/docente/AreaDocente').then((m) => ({ default: m.AreaDocente })));

export function App() {
  const parti = usePercorso();
  const { partita, nuova } = usePartitaLocale();
  // Si gioca solo una partita a squadre creata dall'area docente (con il suo gameId).
  const squadre = partita?.gameId ? partita : null;
  const versoDocente = parti[0] === 'squadre' && !squadre && databaseAttivo;
  useEffect(() => {
    if (!versoDocente) return;
    // Un attimo di attesa: subito dopo "Avvia" l'indirizzo cambia prima che la partita sia pronta.
    const t = setTimeout(() => vai('/docente', true), 300);
    return () => clearTimeout(t);
  }, [versoDocente]);

  if (!databaseAttivo) return <Home partitaInCorso={false} />;

  if (parti[0] === 'squadre')
    return squadre ? (
      <Palco>
        <Schermo partita={conRitorno(squadre)} />
      </Palco>
    ) : (
      <Carico />
    );

  if (parti[0] === 'g')
    return (
      <Suspense fallback={<Carico />}>
        <Entra codice={parti[1]} />
      </Suspense>
    );

  if (parti[0] === 'docente')
    return (
      <Suspense fallback={<Carico />}>
        <AreaDocente
          parti={parti.slice(1)}
          onAvviaSquadre={(squadre, regole, gameId, domande) => {
            nuova(squadre, regole, gameId, domande);
            vai('/squadre', true);
          }}
        />
      </Suspense>
    );

  // Un indirizzo sconosciuto porta alla pagina iniziale, ma lo dice.
  return <Home partitaInCorso={squadre !== null} sconosciuto={parti.length > 0} />;
}

/**
 * Una partita a squadre creata dall'area docente, quando si lascia, torna all'area docente:
 * se è finita i risultati sono già salvati; se viene abbandonata a metà si cancella anche dal
 * database (non avrebbe mai una classifica).
 */
function conRitorno(partita: PartitaLocale): PartitaLocale {
  const id = partita.gameId;
  if (!id) return partita;
  return {
    ...partita,
    abbandona: () => {
      const finita = partita.state.phase === 'finita';
      partita.abbandona();
      if (!finita)
        void import('./net/docente')
          .then((m) => m.cancellaPartita(id))
          .catch(() => undefined);
      vai(finita ? `/docente/risultati/${id}` : '/docente', true);
    },
  };
}

function Carico() {
  return (
    <div className="pagina">
      <main className="colonna">
        <p className="attesa-testo">Un attimo…</p>
      </main>
    </div>
  );
}
