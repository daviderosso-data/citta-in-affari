// Testi e soglie del commento finale. La logica che sceglie le frasi è in src/feedback/.
// Due voci: "tu" per chi gioca da solo dal telefono, "voi" per coppie e squadre.
// Tono: fatti e un consiglio, mai giudizi sulla persona. Frasi brevi, un numero per frase.

import type { Topic } from '../game/types';

/** Nome degli argomenti delle domande, come lo legge uno studente. */
export const ARGOMENTI: Record<Topic, string> = {
  percentuali: 'Percentuali',
  sconti: 'Sconti',
  'ricavi-costi-utile': 'Ricavi, costi e utile',
  tasse: 'Tasse',
  prestiti: 'Prestiti e interessi',
  proporzioni: 'Proporzioni',
  investimento: 'Investimenti',
};

export interface SoglieCommento {
  /** Sotto questa variazione (in % del capitale iniziale) il patrimonio è "rimasto quasi uguale". */
  patrimonioStabilePct: number;
  /** Gli interessi pagati si commentano da questa quota del capitale iniziale in su (in %). */
  interessiPct: number;
  /** Le tasse si commentano da questa quota del capitale iniziale in su (in %). */
  tassePct: number;
  /** Risposte: da qui in su "bene", sotto la seconda soglia "da allenare" (in % di corrette). */
  risposteBenePct: number;
  risposteDaAllenarePct: number;
  /** Con meno domande di così non si dà un giudizio sui calcoli: si dice solo il conto. */
  domandePerGiudizio: number;
  /** Un argomento si nomina solo con almeno queste domande. */
  domandePerArgomento: number;
  /** Argomento da ripassare: meno di questa quota di risposte giuste (in %). */
  argomentoDeboleSottoPct: number;
  /** Quante frasi al massimo. */
  frasiMassime: number;
}

export const SOGLIE_COMMENTO: SoglieCommento = {
  patrimonioStabilePct: 3,
  interessiPct: 3,
  tassePct: 5,
  risposteBenePct: 75,
  risposteDaAllenarePct: 40,
  domandePerGiudizio: 3,
  domandePerArgomento: 2,
  argomentoDeboleSottoPct: 50,
  frasiMassime: 5,
};

/** Le frasi ricevono numeri già scritti in formato italiano ("1.000 €", "12%"). */
export interface FrasiCommento {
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

/** "1 risposta giusta", "3 risposte giuste". */
const giuste = (n: number) => (n === 1 ? '1 risposta giusta' : `${n} risposte giuste`);

const TU: FrasiCommento = {
  primo: (punti) => `Hai vinto la partita con ${punti} punti.`,
  podio: (posto, punti) => `Sei sul podio: ${posto}° posto con ${punti} punti.`,
  posto: (posto, pedine, punti) => `Hai chiuso al ${posto}° posto su ${pedine}, con ${punti} punti.`,
  patrimonioSu: (pct, da, a) => `Il tuo patrimonio è cresciuto del ${pct}: da ${da} a ${a}.`,
  patrimonioGiu: (pct, da, a) => `Il tuo patrimonio è sceso del ${pct}: da ${da} a ${a}.`,
  patrimonioStabile: (a) => `Il tuo patrimonio è rimasto quasi uguale: ${a}.`,
  nessunaAttivita: () => 'Non hai comprato attività: con il solo stipendio il patrimonio cresce poco.',
  prestitiObbligati: (quanti) =>
    quanti === 1
      ? 'Una volta sei rimasto senza contanti e la banca ti ha dato un prestito obbligato. Consiglio: tieni una riserva per scontrini e tasse.'
      : `${quanti} volte sei rimasto senza contanti e la banca ti ha dato un prestito obbligato. Consiglio: tieni una riserva per scontrini e tasse.`,
  interessi: (euro) => `Hai pagato ${euro} di interessi. Un prestito conviene solo se l'attività rende più di quello che costa.`,
  attivitaMigliore: (nome, utile) => `L'attività che ti ha reso di più: ${nome}, con ${utile} di utile.`,
  attivitaSenzaUtile: () => 'Le tue attività non hanno ancora reso: un acquisto si ripaga ai passaggi dal Via, serve tempo.',
  tasse: (euro) => `Hai versato ${euro} di tasse: più sale l'utile, più sale l'aliquota.`,
  nessunaDomanda: () => 'In questa partita non ti è capitata nessuna domanda con i punti.',
  risposteBene: (n, domande) => `Calcoli: molto bene, ${giuste(n)} su ${domande}.`,
  risposteMedie: (n, domande) => `Calcoli: ${giuste(n)} su ${domande}.`,
  risposteDaAllenare: (n, domande) => `Calcoli da allenare: ${giuste(n)} su ${domande}. Prenditi tutto il tempo del timer.`,
  argomentoDebole: (argomento, giuste, domande) => `Da ripassare: ${argomento} (${giuste} su ${domande}).`,
  argomentoForte: (argomento) => `Punto forte: ${argomento}.`,
};

const VOI: FrasiCommento = {
  primo: (punti) => `Avete vinto la partita con ${punti} punti.`,
  podio: (posto, punti) => `Siete sul podio: ${posto}° posto con ${punti} punti.`,
  posto: (posto, pedine, punti) => `Avete chiuso al ${posto}° posto su ${pedine}, con ${punti} punti.`,
  patrimonioSu: (pct, da, a) => `Il vostro patrimonio è cresciuto del ${pct}: da ${da} a ${a}.`,
  patrimonioGiu: (pct, da, a) => `Il vostro patrimonio è sceso del ${pct}: da ${da} a ${a}.`,
  patrimonioStabile: (a) => `Il vostro patrimonio è rimasto quasi uguale: ${a}.`,
  nessunaAttivita: () => 'Non avete comprato attività: con il solo stipendio il patrimonio cresce poco.',
  prestitiObbligati: (quanti) =>
    quanti === 1
      ? 'Una volta siete rimasti senza contanti e la banca vi ha dato un prestito obbligato. Consiglio: tenete una riserva per scontrini e tasse.'
      : `${quanti} volte siete rimasti senza contanti e la banca vi ha dato un prestito obbligato. Consiglio: tenete una riserva per scontrini e tasse.`,
  interessi: (euro) => `Avete pagato ${euro} di interessi. Un prestito conviene solo se l'attività rende più di quello che costa.`,
  attivitaMigliore: (nome, utile) => `L'attività che vi ha reso di più: ${nome}, con ${utile} di utile.`,
  attivitaSenzaUtile: () => 'Le vostre attività non hanno ancora reso: un acquisto si ripaga ai passaggi dal Via, serve tempo.',
  tasse: (euro) => `Avete versato ${euro} di tasse: più sale l'utile, più sale l'aliquota.`,
  nessunaDomanda: () => 'In questa partita non vi è capitata nessuna domanda con i punti.',
  risposteBene: (n, domande) => `Calcoli: molto bene, ${giuste(n)} su ${domande}.`,
  risposteMedie: (n, domande) => `Calcoli: ${giuste(n)} su ${domande}.`,
  risposteDaAllenare: (n, domande) => `Calcoli da allenare: ${giuste(n)} su ${domande}. Usate tutto il tempo del timer.`,
  argomentoDebole: (argomento, giuste, domande) => `Da ripassare: ${argomento} (${giuste} su ${domande}).`,
  argomentoForte: (argomento) => `Punto forte: ${argomento}.`,
};

export const FRASI_COMMENTO: { tu: FrasiCommento; voi: FrasiCommento } = { tu: TU, voi: VOI };
