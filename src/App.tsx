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
import { usePartitaLocale } from './features/squadre/usePartitaLocale';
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
    return <Palco>{partita ? <Schermo partita={partita} /> : <Impostazioni onAvvia={nuova} />}</Palco>;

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

function Carico() {
  return (
    <div className="pagina">
      <main className="colonna">
        <p className="attesa-testo">Un attimo…</p>
      </main>
    </div>
  );
}
