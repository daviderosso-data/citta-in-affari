// Applica in ordine i file di db/migrazioni che il database non ha ancora.
// Gira a ogni avvio del server: se non c'è niente di nuovo non fa niente.

import { readdirSync, readFileSync } from 'node:fs';
import type { Pool } from './db';

const CARTELLA = new URL('../db/migrazioni/', import.meta.url);

/** Un numero qualsiasi, uguale per tutti: due server che partono insieme non si pestano i piedi. */
const LUCCHETTO = 727_274_001;

export function elencoMigrazioni(): string[] {
  return readdirSync(CARTELLA)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

/** Restituisce i nomi delle migrazioni applicate adesso (vuoto se era già tutto a posto). */
export async function applicaMigrazioni(pool: Pool, log: (testo: string) => void = console.log): Promise<string[]> {
  const c = await pool.connect();
  const applicate: string[] = [];
  try {
    await c.query('select pg_advisory_lock($1)', [LUCCHETTO]);
    await c.query(`
      create schema if not exists meta;
      revoke all on schema meta from public;
      create table if not exists meta.migrazioni (
        nome text primary key,
        applicata timestamptz not null default now()
      );`);
    const fatte = new Set((await c.query<{ nome: string }>('select nome from meta.migrazioni')).rows.map((r) => r.nome));
    for (const nome of elencoMigrazioni()) {
      if (fatte.has(nome)) continue;
      const sql = readFileSync(new URL(nome, CARTELLA), 'utf8');
      try {
        await c.query('begin');
        await c.query(sql);
        await c.query('insert into meta.migrazioni (nome) values ($1)', [nome]);
        await c.query('commit');
      } catch (e) {
        await c.query('rollback').catch(() => undefined);
        throw new Error(`Migrazione ${nome} non riuscita: ${e instanceof Error ? e.message : String(e)}`);
      }
      applicate.push(nome);
      log(`[db] migrazione applicata: ${nome}`);
    }
  } finally {
    await c.query('select pg_advisory_unlock($1)', [LUCCHETTO]).catch(() => undefined);
    c.release();
  }
  return applicate;
}
