// Un elenco di studenti incollato dal docente: una riga per studente, "nickname; nome; cognome".
// Si accettano anche le colonne copiate da Excel o Fogli (separate da tabulazioni) e la virgola.

export interface RigaStudente {
  nickname: string;
  first_name: string;
  last_name: string;
}

export interface ElencoLetto {
  studenti: RigaStudente[];
  /** Righe da sistemare, con il numero di riga (da 1) e il motivo. */
  errori: string[];
}

const INTESTAZIONE = /^nickname$/i;

export function leggiElenco(testo: string): ElencoLetto {
  const studenti: RigaStudente[] = [];
  const errori: string[] = [];
  const visti = new Set<string>();
  testo.split(/\r?\n/).forEach((riga, i) => {
    if (riga.trim() === '') return;
    const separatore = riga.includes('\t') ? '\t' : riga.includes(';') ? ';' : ',';
    const parti = riga.split(separatore).map((p) => p.trim().replace(/^"|"$/g, '').trim());
    if (INTESTAZIONE.test(parti[0] ?? '')) return;
    const [nickname = '', first_name = '', last_name = ''] = parti;
    const n = i + 1;
    if (parti.length !== 3) return errori.push(`Riga ${n}: servono 3 parti (nickname; nome; cognome).`);
    if (nickname.length < 2 || nickname.length > 16) return errori.push(`Riga ${n}: il nickname deve avere da 2 a 16 caratteri.`);
    if (!first_name || !last_name) return errori.push(`Riga ${n}: mancano nome o cognome.`);
    if (first_name.length > 40 || last_name.length > 40) return errori.push(`Riga ${n}: nome o cognome troppo lunghi.`);
    const chiave = nickname.toLocaleLowerCase('it');
    if (visti.has(chiave)) return errori.push(`Riga ${n}: il nickname ${nickname} c'è già sopra.`);
    visti.add(chiave);
    studenti.push({ nickname, first_name, last_name });
  });
  return { studenti, errori };
}
