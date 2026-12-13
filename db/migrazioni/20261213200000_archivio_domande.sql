-- Archivio delle domande del docente: imprevisti, fornitore e quiz a raffica, divisi per
-- difficoltà. Il docente le scrive, le modifica, le cancella o le carica a gruppi da un file JSON.
-- Quando crea una partita, l'app copia in "games.domande" quelle da usare: così modificarle
-- dopo non cambia una partita già iniziata.

create table public.domande (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null default auth.uid() references public.admins (id) on delete cascade,
  -- Ordine di inserimento (le domande di un file entrano tutte con la stessa ora).
  n bigint generated always as identity,
  tipo text not null check (tipo in ('imprevisto', 'fornitore', 'raffica')),
  difficolta text not null check (difficolta in ('facile', 'normale', 'difficile')),
  argomento text not null
    check (argomento in ('percentuali', 'sconti', 'ricavi-costi-utile', 'tasse', 'prestiti', 'proporzioni')),
  testo text not null,
  -- Da 2 a 4 risposte, tutte testi non vuoti.
  opzioni jsonb not null,
  -- Posizione della risposta giusta dentro "opzioni" (0 = la prima).
  corretta smallint not null,
  spiegazione text not null default '',
  created_at timestamptz not null default now(),
  -- Le domande della raffica si leggono in pochi secondi: testo più corto.
  constraint domande_testo check (
    char_length(btrim(testo)) >= 5
    and char_length(testo) <= case tipo when 'raffica' then 80 else 210 end
  ),
  constraint domande_opzioni check (
    jsonb_typeof(opzioni) = 'array'
    and jsonb_array_length(opzioni) between 2 and 4
    and corretta >= 0 and corretta < jsonb_array_length(opzioni)
  ),
  constraint domande_spiegazione check (char_length(spiegazione) <= 200)
);
create index domande_admin on public.domande (admin_id, n);

-- Ogni risposta: testo da 1 a 24 caratteri (i pulsanti della lavagna sono stretti).
create function interno.domande_controlla_opzioni() returns trigger
language plpgsql set search_path = '' as $$
begin
  if exists (
    select 1 from jsonb_array_elements(new.opzioni) o
    where jsonb_typeof(o) <> 'string' or char_length(btrim(o #>> '{}')) not between 1 and 24
  ) then
    raise exception 'domande_opzioni' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger domande_controlla_opzioni before insert or update on public.domande
  for each row execute function interno.domande_controlla_opzioni();

-- Un tetto per docente, per non riempire il database per sbaglio con un file enorme.
create function interno.domande_tetto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.domande where admin_id = new.admin_id) >= 3000 then
    raise exception 'domande_troppe' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger domande_tetto before insert on public.domande
  for each row execute function interno.domande_tetto();

alter table public.domande enable row level security;
revoke all on public.domande from anon;

create policy domande_proprie on public.domande for all to authenticated
  using (admin_id = (select auth.uid()))
  with check (admin_id = (select auth.uid()));

-- Le domande scelte per una partita (null = quelle già pronte del gioco).
alter table public.games add column domande jsonb;

revoke execute on all functions in schema interno from public, anon, authenticated;
