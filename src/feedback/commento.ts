// Il commento finale di una pedina: poche frasi scelte con regole semplici a partire dai
// numeri della partita. Nessuna intelligenza artificiale: stessi numeri, stesso commento.
// Testi e soglie arrivano da fuori (src/content/commenti.ts).

import type { Topic } from '../game';
import type { ArgomentoRisultato, RisultatoPedina } from './risultati';

/** Le soglie e le frasi hanno la stessa forma di quelle in src/content/commenti.ts. */
export interface Soglie {
  patrimonioStabilePct: number;
  interessiPct: number;
  tassePct: number;
  risposteBenePct: number;
  risposteDaAllenarePct: number;
  domandePerGiudizio: number;
  domandePerArgomento: number;
  argomentoDeboleSottoPct: number;
  frasiMassime: number;
}

export interface Frasi {
  primo: (punti: string) => string;
  podio: (posto: number, punti: string) => string;
  posto: (posto: number, pedine: number, punti: string) => string;
  patrimonioSu: (pct: string, da: string, a: string) => string;
  patrimonioGiu: (pct: string, da: string, a: string) => string;
  patrimonioStabile: (a: string) => string;
  nessunaAttivita: () => string;
  prestitiObbligati: (quanti: number) => string;
  interessi: (euro: string) => string;
  attivitaMigliore: (nome: string, utile: string) => string;
  attivitaSenzaUtile: () => string;
  tasse: (euro: string) => string;
  nessunaDomanda: () => string;
  risposteBene: (giuste: number, domande: number) => string;
  risposteMedie: (giuste: number, domande: number) => string;
  risposteDaAllenare: (giuste: number, domande: number) => string;
  argomentoDebole: (argomento: string, giuste: number, domande: number) => string;
  argomentoForte: (argomento: string) => string;
}

export interface ContestoCommento {
  /** Quante pedine hanno giocato. */
  pedine: number;
  capitaleIniziale: number;
  soglie: Soglie;
  frasi: Frasi;
  argomenti: Record<Topic, string>;
  /** Come scrivere importi e numeri ("1.000 €", "1.000"). */
  euro: (n: number) => string;
  numero: (n: number) => string;
}

const pct = (parte: number, tutto: number) => (tutto > 0 ? (parte / tutto) * 100 : 0);

/** L'argomento andato peggio (fra quelli con abbastanza domande), oppure null. */
export function argomentoDebole(argomenti: ArgomentoRisultato[], soglie: Soglie): ArgomentoRisultato | null {
  let peggiore: ArgomentoRisultato | null = null;
  for (const a of argomenti) {
    if (a.domande < soglie.domandePerArgomento) continue;
    const quota = pct(a.corrette, a.domande);
    if (quota >= soglie.argomentoDeboleSottoPct) continue;
    if (!peggiore || quota < pct(peggiore.corrette, peggiore.domande) || (quota === pct(peggiore.corrette, peggiore.domande) && a.domande > peggiore.domande))
      peggiore = a;
  }
  return peggiore;
}

/** Un argomento con tutte le risposte giuste (e abbastanza domande), oppure null. */
export function argomentoForte(argomenti: ArgomentoRisultato[], soglie: Soglie): ArgomentoRisultato | null {
  let migliore: ArgomentoRisultato | null = null;
  for (const a of argomenti) {
    if (a.domande < soglie.domandePerArgomento || a.corrette < a.domande) continue;
    if (!migliore || a.domande > migliore.domande) migliore = a;
  }
  return migliore;
}

export function commentoFinale(r: RisultatoPedina, c: ContestoCommento): string[] {
  const { frasi: f, soglie, euro, numero } = c;
  const d = r.details;
  const righe: string[] = [];

  // 1. Com'è andata in classifica.
  const punti = numero(r.score);
  if (r.position === 1) righe.push(f.primo(punti));
  else if (r.position <= 3 && c.pedine > 3) righe.push(f.podio(r.position, punti));
  else righe.push(f.posto(r.position, c.pedine, punti));

  // 2. Il patrimonio rispetto alla partenza.
  const variazione = pct(r.netWorth - c.capitaleIniziale, c.capitaleIniziale);
  const quanto = `${numero(Math.abs(Math.round(variazione)))}%`;
  if (Math.abs(variazione) < soglie.patrimonioStabilePct) righe.push(f.patrimonioStabile(euro(r.netWorth)));
  else if (variazione > 0) righe.push(f.patrimonioSu(quanto, euro(c.capitaleIniziale), euro(r.netWorth)));
  else righe.push(f.patrimonioGiu(quanto, euro(c.capitaleIniziale), euro(r.netWorth)));

  // 3. La scelta economica che ha pesato di più: una sola, la più importante.
  if (d.attivita.length === 0) righe.push(f.nessunaAttivita());
  else if (d.prestitiObbligati > 0) righe.push(f.prestitiObbligati(d.prestitiObbligati));
  else if (pct(d.interessi, c.capitaleIniziale) >= soglie.interessiPct) righe.push(f.interessi(euro(d.interessi)));
  else if (d.migliore) righe.push(f.attivitaMigliore(d.migliore.nome, euro(d.migliore.utile)));
  else righe.push(f.attivitaSenzaUtile());

  // 4. Le tasse, solo se hanno pesato.
  if (pct(d.tasse, c.capitaleIniziale) >= soglie.tassePct) righe.push(f.tasse(euro(d.tasse)));

  // 5. I calcoli: le risposte che danno punti, poi un argomento da ripassare (o un punto forte).
  if (r.asked === 0) righe.push(f.nessunaDomanda());
  else {
    const giuste = pct(r.correct, r.asked);
    // Con una o due domande non si giudica: può essere andata bene o male per caso.
    if (r.asked < soglie.domandePerGiudizio) righe.push(f.risposteMedie(r.correct, r.asked));
    else if (giuste >= soglie.risposteBenePct) righe.push(f.risposteBene(r.correct, r.asked));
    else if (giuste < soglie.risposteDaAllenarePct) righe.push(f.risposteDaAllenare(r.correct, r.asked));
    else righe.push(f.risposteMedie(r.correct, r.asked));
  }
  const debole = argomentoDebole(d.argomenti, soglie);
  const forte = argomentoForte(d.argomenti, soglie);
  if (debole) righe.push(f.argomentoDebole(c.argomenti[debole.topic] ?? debole.topic, debole.corrette, debole.domande));
  else if (forte) righe.push(f.argomentoForte(c.argomenti[forte.topic] ?? forte.topic));

  // Se sono troppe, si toglie prima la frase sulle tasse (la meno utile), poi si taglia in fondo.
  if (righe.length > soglie.frasiMassime) {
    const tasse = righe.indexOf(f.tasse(euro(d.tasse)));
    if (tasse >= 0) righe.splice(tasse, 1);
  }
  return righe.slice(0, soglie.frasiMassime);
}
