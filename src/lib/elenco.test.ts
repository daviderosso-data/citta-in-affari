import { describe, expect, it } from 'vitest';
import { leggiElenco } from './elenco';

describe('leggiElenco', () => {
  it('legge punto e virgola, tabulazioni e virgole, salta righe vuote e intestazione', () => {
    const r = leggiElenco('Nickname;Nome;Cognome\nAmbra53; Ambra ; Rossi\n\nBruno70\tBruno\tVerdi\nCarla91,Carla,Bianchi');
    expect(r.errori).toEqual([]);
    expect(r.studenti).toEqual([
      { nickname: 'Ambra53', first_name: 'Ambra', last_name: 'Rossi' },
      { nickname: 'Bruno70', first_name: 'Bruno', last_name: 'Verdi' },
      { nickname: 'Carla91', first_name: 'Carla', last_name: 'Bianchi' },
    ]);
  });

  it('segnala le righe sbagliate con il loro numero', () => {
    const r = leggiElenco('A;Anna;Neri\nDario9;Dario\nEva12;Eva;Blu\neva12;Eva;Blu');
    expect(r.studenti).toHaveLength(1);
    expect(r.errori).toEqual([
      'Riga 1: il nickname deve avere da 2 a 16 caratteri.',
      'Riga 2: servono 3 parti (nickname; nome; cognome).',
      "Riga 4: il nickname eva12 c'è già sopra.",
    ]);
  });
});
