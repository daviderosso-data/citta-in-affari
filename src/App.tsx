// Tappa b: l'app è la modalità Squadre su schermo singolo.
// Con la tappa c arriveranno login admin, scelta della modalità e sala d'attesa.

import { Impostazioni } from './features/squadre/Impostazioni';
import { Schermo } from './features/squadre/Schermo';
import { usePartitaLocale } from './features/squadre/usePartitaLocale';
import { Palco } from './ui/Palco';

export function App() {
  const { partita, nuova } = usePartitaLocale();
  return <Palco>{partita ? <Schermo partita={partita} /> : <Impostazioni onAvvia={nuova} />}</Palco>;
}
