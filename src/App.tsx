// Le pagine dell'app (vedi src/lib/percorso.ts):
//   /            pagina iniziale: codice per gli studenti, ingresso per il docente
//   /squadre     partita a squadre su un solo schermo (funziona anche senza database)
//   /g/CODICE    telefono dello studente: ingresso e sala d'attesa
//   /docente     area del docente: classi, nuova partita, sala d'attesa sulla lavagna
// Senza database configurato l'app è solo la partita a squadre, come prima della tappa c.

import { lazy, Suspense } from 'react';
import { Home } from './features/home/Home';
import { Impostazioni } from './features/squadre/Impostazioni';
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

  if (parti[0] === 'squadre' || !databaseAttivo)
    return <Palco>{partita ? <Schermo partita={conRitorno(partita)} /> : <Impostazioni onAvvia={nuova} />}</Palco>;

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
          onAvviaSquadre={(squadre, regole, gameId) => {
            nuova(squadre, regole, gameId);
            vai('/squadre', true);
          }}
        />
      </Suspense>
    );

  return <Home partitaInCorso={partita !== null} />;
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
