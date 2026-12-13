import { describe, expect, it } from 'vitest';
import { RichiestaNonValida, sqlTabella, type RichiestaTabella } from './tabella';

const q = (r: Partial<RichiestaTabella>, pk: string[] = []) => sqlTabella({ tabella: 'classes', azione: 'select', ...r } as RichiestaTabella, pk);

describe('traduzione delle richieste in SQL', () => {
  it('lettura con filtri, ordine e limite: i valori restano fuori dal testo', () => {
    expect(
      q({
        colonne: 'id, name',
        filtri: [{ colonna: 'admin_id', op: 'eq', valore: "x'; drop table classes; --" }],
        ordine: [{ colonna: 'name', crescente: false }],
        limite: 30,
      }),
    ).toEqual({
      testo: 'select "id", "name" from public."classes" where "admin_id" = $1 order by "name" desc limit 30',
      valori: ["x'; drop table classes; --"],
    });
  });

  it('filtro "in" con una lista, e lista vuota = nessuna riga', () => {
    expect(q({ filtri: [{ colonna: 'id', op: 'in', valore: ['a', 'b'] }] }).testo).toBe('select * from public."classes" where "id" = any($1)');
    expect(q({ filtri: [{ colonna: 'id', op: 'in', valore: [] }] }).testo).toBe('select * from public."classes" where false');
  });

  it('inserimento di più righe, con le colonne mancanti al valore predefinito; oggetti come JSON', () => {
    const r = q({ tabella: 'game_seats', azione: 'insert', valori: [{ game_id: 'g', position: 0, name: 'A' }, { game_id: 'g', position: 1 }], ritorna: true, colonne: 'id' });
    expect(r.testo).toBe('insert into public."game_seats" ("game_id", "position", "name") values ($1, $2, $3), ($4, $5, default) returning "id"');
    expect(q({ tabella: 'games', azione: 'insert', valori: { rules: { a: [1] } } }).valori).toEqual(['{"a":[1]}']);
  });

  it('inserisci o aggiorna sulla chiave primaria', () => {
    expect(q({ tabella: 'game_state', azione: 'upsert', valori: { game_id: 'g', state: {}, host_id: 'h' } }, ['game_id']).testo).toBe(
      'insert into public."game_state" ("game_id", "state", "host_id") values ($1, $2, $3) on conflict ("game_id") do update set "state" = excluded."state", "host_id" = excluded."host_id"',
    );
  });

  it('modifiche e cancellazioni solo con un filtro', () => {
    expect(q({ azione: 'update', valori: { name: 'X' }, filtri: [{ colonna: 'id', op: 'eq', valore: 'c' }] }).testo).toBe(
      'update public."classes" set "name" = $1 where "id" = $2',
    );
    expect(() => q({ azione: 'update', valori: { name: 'X' } })).toThrow(RichiestaNonValida);
    expect(() => q({ azione: 'delete' })).toThrow(RichiestaNonValida);
  });

  it('rifiuta tabelle, colonne e operazioni fuori elenco', () => {
    for (const r of [
      { tabella: 'users' },
      { tabella: 'auth.users' },
      { tabella: 'interno.sessioni' },
      { colonne: 'id, (select 1)' },
      { colonne: 'id; drop table x' },
      { colonne: 'Name' },
      { filtri: [{ colonna: 'id"--', op: 'eq', valore: 1 }] },
      { filtri: [{ colonna: 'id', op: 'like', valore: '%' }] },
      { filtri: [{ colonna: 'id', op: 'eq', valore: { a: 1 } }] },
      { ordine: [{ colonna: 'random()', crescente: true }] },
      { limite: 100000 },
      { azione: 'truncate' },
      { azione: 'insert', valori: [] },
      { azione: 'upsert', valori: { id: 'x' } },
    ] as Partial<RichiestaTabella>[]) {
      expect(() => q(r), JSON.stringify(r)).toThrow(RichiestaNonValida);
    }
  });
});
