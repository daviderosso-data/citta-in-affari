-- Città in Affari, tappa d: la partita individuale su più dispositivi.
--
-- Chi comanda è lo schermo del docente ("host"): applica le mosse con il motore di gioco.
-- Il database fa da bacheca:
--   * i giocatori lasciano le loro mosse in game_actions, solo tramite la funzione invia_azione
--     (che ricava la pedina dal token: nessuno può muovere per un altro);
--   * l'host salva lo stato completo in game_state (lo legge solo il docente) e pubblica in
--     game_public la parte che tutti possono vedere (senza le risposte giuste ancora aperte).

-- ───────────────────────── Stato completo (solo docente) ─────────────────────────

create table public.game_state (
  game_id uuid primary key references public.games (id) on delete cascade,
  -- Lo stato del motore più i dati dell'host (ultima mossa applicata, chi è pronto).
  state jsonb not null,
  -- La scheda del browser che sta conducendo la partita: se il docente la apre in un'altra
  -- scheda, la prima se ne accorge al salvataggio successivo e si ferma.
  host_id text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.game_state enable row level security;
revoke all on public.game_state from anon;

create policy game_state_proprio on public.game_state for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

-- ───────────────────────── Mosse dei giocatori ─────────────────────────

create table public.game_actions (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games (id) on delete cascade,
  seat_id uuid not null,
  action jsonb not null,
  created_at timestamptz not null default now()
);
create index game_actions_coda on public.game_actions (game_id, id);

alter table public.game_actions enable row level security;
revoke all on public.game_actions from anon;
-- Il docente le legge e le cancella; a scriverle è solo la funzione invia_azione.
revoke insert, update on public.game_actions from authenticated;

create policy game_actions_lettura on public.game_actions for select to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));
create policy game_actions_pulizia on public.game_actions for delete to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

alter publication supabase_realtime add table public.game_actions;

/**
 * Un giocatore lascia una mossa per l'host. La pedina si ricava dal token: nella mossa non
 * serve (e non conta) scrivere chi si è. Sono ammesse solo le mosse da giocatore.
 */
create function public.invia_azione(p_codice text, p_token text, p_azione jsonb) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare
  partita uuid;
  pedina uuid;
  numero bigint;
begin
  if char_length(coalesce(p_token, '')) < 32 or char_length(p_token) > 200 then
    raise exception 'token_non_valido';
  end if;
  if p_azione is null or jsonb_typeof(p_azione) <> 'object' or pg_column_size(p_azione) > 600 then
    raise exception 'azione_non_valida';
  end if;
  if coalesce(p_azione ->> 'type', '') not in (
    'PRONTO', 'BUY_DECISION', 'ANSWER', 'BANK', 'SET_PRICE', 'INVEST', 'INVEST_ANSWER',
    'BID', 'AUCTION_PASS', 'RAPID_ANSWER'
  ) then
    raise exception 'azione_non_valida';
  end if;

  select g.id, m.seat_id into partita, pedina
  from public.games g
  join public.game_members m on m.game_id = g.id
  where g.code = upper(btrim(coalesce(p_codice, '')))
    and g.status = 'in_corso'
    and m.token_hash = interno.impronta(p_token);
  if partita is null then
    raise exception 'partita_non_in_corso';
  end if;

  -- Freno contro i tocchi a raffica o uno script impazzito: 12 mosse in 3 secondi al massimo.
  if (select count(*) from public.game_actions a
      where a.game_id = partita and a.seat_id = pedina and a.created_at > now() - interval '3 seconds') >= 12 then
    raise exception 'troppe_azioni';
  end if;

  insert into public.game_actions (game_id, seat_id, action)
  values (partita, pedina, p_azione - 'seatId' - 'at')
  returning id into numero;
  return numero;
end;
$$;

revoke execute on function public.invia_azione(text, text, jsonb) from public;
grant execute on function public.invia_azione(text, text, jsonb) to anon, authenticated;

-- ───────────────────────── Vista pubblica con numero di versione ─────────────────────────

-- A ogni pubblicazione la versione cresce: i telefoni chiedono "c'è qualcosa dopo la 41?"
-- e, se non c'è, la risposta è di pochi byte.
alter table public.game_public add column version bigint not null default 0;

create function interno.nuova_versione() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger game_public_versione before update on public.game_public
  for each row execute function interno.nuova_versione();

/**
 * La vista pubblica di una partita con la sua versione: { v, stato, eta }.
 * "eta" = millisecondi passati da quando è stata pubblicata: serve ai conti alla rovescia
 * sui telefoni, senza fidarsi dell'orologio di ogni telefono.
 * Se la versione è ancora p_dopo restituisce solo { v }; se la partita non esiste, null.
 */
create function public.vista_pubblica(p_game uuid, p_dopo bigint default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when p_dopo is not null and gp.version = p_dopo then jsonb_build_object('v', gp.version)
    else jsonb_build_object(
      'v', gp.version,
      'stato', gp.state,
      'eta', greatest(0, round(extract(epoch from (clock_timestamp() - gp.updated_at)) * 1000))
    )
  end
  from public.game_public gp
  where gp.game_id = p_game;
$$;

revoke execute on all functions in schema interno from public, anon, authenticated;
revoke execute on function public.vista_pubblica(uuid, bigint) from public;
grant execute on function public.vista_pubblica(uuid, bigint) to anon, authenticated;
