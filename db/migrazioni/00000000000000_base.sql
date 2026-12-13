-- Base: prepara un Postgres "normale" (Railway online, Docker in locale) per le migrazioni
-- delle tappe c-e, che erano nate su Supabase.
--
-- Il server dell'app (server/) entra con l'utente del database e, a ogni richiesta, si
-- "traveste" da uno di questi due ruoli, come faceva Supabase:
--   anon           chi non ha fatto l'accesso (i telefoni dei giocatori)
--   authenticated  un docente che ha fatto l'accesso; auth.uid() dice quale
-- Le regole RLS delle tappe c-e decidono che cosa può vedere e toccare ciascuno.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end
$$;

-- L'utente del server deve potersi travestire (serve se non è un superutente).
grant anon, authenticated to current_user;

-- Le estensioni stanno in uno schema a parte, come su Supabase (la tappa c crea pgcrypto qui).
create schema if not exists extensions;

-- ───────────────────────── Accesso dei docenti ─────────────────────────
-- Prima lo gestiva Supabase Auth; ora lo gestisce il server, con le password cifrate da
-- pgcrypto (bcrypt). Nessun ruolo dell'app legge questa tabella: solo il server.

create schema if not exists auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  encrypted_password text not null,
  created_at timestamptz not null default now()
);
create unique index users_email_unica on auth.users (lower(email));
revoke all on auth.users from public;

/** Il docente che sta facendo la richiesta (null per i giocatori). Lo imposta il server. */
create function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;

-- ───────────────────────── Permessi di partenza ─────────────────────────
-- Come su Supabase: sulle tabelle di "public" i due ruoli partono con tutti i permessi, poi
-- ogni migrazione li restringe e le regole RLS decidono riga per riga. Così le tappe c-e
-- funzionano qui esattamente come funzionavano su Supabase.

grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- Le tappe c-d aggiungono delle tabelle a questa "pubblicazione", che su Supabase serviva al
-- tempo reale. Qui il tempo reale lo fa il server (vedi la migrazione della tappa g): basta
-- che la pubblicazione esista.
create publication supabase_realtime;
