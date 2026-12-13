-- Tappa g: il database gira su Railway, con un server nostro davanti (server/).

-- ───────────────────────── Sessioni dei docenti ─────────────────────────
-- Quando un docente fa l'accesso il server gli dà un gettone casuale; qui ne resta solo
-- l'impronta (sha256), come per i token dei giocatori.

create table interno.sessioni (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  creata timestamptz not null default now(),
  scade timestamptz not null default now() + interval '30 days'
);
create index sessioni_utente on interno.sessioni (user_id);
revoke all on interno.sessioni from public, anon, authenticated;

-- ───────────────────────── Campanello ─────────────────────────
-- Ogni volta che cambia la vista pubblica di una partita, o arriva una mossa di un
-- giocatore, il database avvisa il server, che lo ripete ai telefoni e allo schermo del
-- docente. Il messaggio non porta dati: solo il nome del canale. I dati si rileggono
-- con le funzioni di sempre, che controllano chi li chiede.

create function interno.campanello() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'game_public' then
    perform pg_notify('citta_eventi', 'partita:' || new.game_id);
  else
    perform pg_notify('citta_eventi', 'mosse:' || new.game_id);
  end if;
  return null;
end;
$$;

create trigger game_public_campanello after insert or update on public.game_public
  for each row execute function interno.campanello();
create trigger game_actions_campanello after insert on public.game_actions
  for each row execute function interno.campanello();

revoke execute on all functions in schema interno from public, anon, authenticated;
