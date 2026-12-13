-- Città in Affari, tappa c: admin, classi, studenti, partite, pedine e sala d'attesa.
--
-- Regole di sicurezza:
--   * l'admin (utente autenticato) lavora solo sui propri dati, tramite RLS;
--   * il giocatore (ruolo "anon") non legge e non scrive nessuna tabella;
--   * tutto quello che fa un giocatore passa da funzioni controllate (in fondo al file):
--     per leggere la vista pubblica di una partita deve conoscerne l'identificativo casuale,
--     che riceve solo scrivendo il codice giusto.

create extension if not exists pgcrypto with schema extensions;

-- Funzioni di servizio: in uno schema che l'API non espone.
create schema if not exists interno;
revoke all on schema interno from public, anon, authenticated;

-- ───────────────────────── Tabelle ─────────────────────────

-- Un admin per ogni utente di Supabase Auth (la registrazione libera è spenta:
-- gli utenti si creano dal pannello di Supabase).
create table public.admins (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null default auth.uid() references public.admins (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now()
);
create unique index classes_nome_unico on public.classes (admin_id, lower(btrim(name)));

-- Gli unici dati personali raccolti: nickname, nome e cognome.
create table public.students (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  nickname text not null,
  first_name text not null default '' check (char_length(first_name) <= 40),
  last_name text not null default '' check (char_length(last_name) <= 40),
  created_at timestamptz not null default now()
);
create unique index students_nickname_unico on public.students (class_id, lower(nickname));

create table public.rule_presets (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null default auth.uid() references public.admins (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  mode text not null check (mode in ('squadre', 'individuale')),
  rules jsonb not null,
  created_at timestamptz not null default now()
);
create unique index rule_presets_nome_unico on public.rule_presets (admin_id, mode, lower(btrim(name)));

create table public.games (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null default auth.uid() references public.admins (id) on delete cascade,
  class_id uuid not null references public.classes (id) on delete cascade,
  -- Il codice che gli studenti scrivono per entrare (lo genera il database).
  code text not null unique,
  mode text not null check (mode in ('squadre', 'individuale')),
  -- Le regole usate (l'oggetto "Rules" del motore).
  rules jsonb not null,
  -- Quante pedine al massimo: le squadre scelte, oppure il massimo della modalità Individuale.
  seats_max smallint not null check (seats_max between 1 and 12),
  status text not null default 'attesa' check (status in ('attesa', 'in_corso', 'finita')),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  ended_at timestamptz
);
create index games_admin on public.games (admin_id, created_at desc);

-- Le pedine: un giocatore, una coppia o una squadra.
create table public.game_seats (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  -- Ordine di gioco e identità (colore + forma) della pedina.
  position smallint not null check (position between 0 and 11),
  -- Nome della squadra; vuoto per giocatori e coppie (si usano i nickname).
  name text not null default '' check (char_length(name) <= 18),
  created_at timestamptz not null default now(),
  unique (game_id, position),
  unique (id, game_id)
);

-- Le persone dietro ogni pedina.
create table public.game_members (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games (id) on delete cascade,
  seat_id uuid not null,
  student_id uuid not null references public.students (id) on delete cascade,
  -- Impronta (SHA-256) del token di riconnessione: il token vero resta solo nel browser del
  -- giocatore. Vuota per chi è stato aggiunto dal docente e non usa un telefono.
  token_hash text,
  joined_at timestamptz not null default now(),
  unique (game_id, student_id),
  foreign key (seat_id, game_id) references public.game_seats (id, game_id) on delete cascade
);
create index game_members_token on public.game_members (game_id, token_hash);

-- Quello che i giocatori possono vedere di una partita: solo nickname e numeri.
-- In sala d'attesa lo aggiorna il database; a partita in corso lo pubblica l'host (tappa d).
create table public.game_public (
  game_id uuid primary key references public.games (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Parole non ammesse nei nickname. La legge solo la funzione di controllo.
create table public.blocked_words (
  word text primary key check (word = lower(word) and char_length(word) >= 3)
);

-- ───────────────────────── Nickname ─────────────────────────

/** Toglie gli spazi in più: "  Leo   R " diventa "Leo R". */
create function public.nickname_pulito(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(coalesce(p, ''), '\s+', ' ', 'g'));
$$;

/** Da 2 a 16 caratteri: lettere (anche accentate), cifre, spazio, punto, trattino, trattino basso. */
create function public.nickname_valido(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null
    and p = btrim(regexp_replace(p, '\s+', ' ', 'g'))
    and char_length(p) between 2 and 16
    and p ~ '^[[:alpha:][:digit:] ._-]+$'
    and p ~ '[[:alpha:][:digit:]]';
$$;

alter table public.students add constraint students_nickname_valido check (public.nickname_valido(nickname));

/** true se il nickname contiene una parola non ammessa (anche scritta con cifre o accenti). */
create function interno.nickname_offensivo(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  with pulito as (
    select regexp_replace(
      translate(lower(coalesce(p, '')), 'àáâäèéêëìíîïòóôöùúûü013457@$', 'aaaaeeeeiiiioooouuuuoieast' || 'as'),
      '[^a-z]', '', 'g') as testo
  )
  select exists (
    select 1 from public.blocked_words w, pulito where position(w.word in pulito.testo) > 0
  );
$$;

-- ───────────────────────── Codice partita ─────────────────────────

/** Codice di 6 caratteri senza lettere e cifre che si confondono (I, L, O, 0, 1). */
create function interno.nuovo_codice() returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  codice text;
  byte int;
begin
  loop
    codice := '';
    for i in 1..6 loop
      byte := get_byte(extensions.gen_random_bytes(1), 0);
      codice := codice || substr(alfabeto, 1 + (byte % char_length(alfabeto)), 1);
    end loop;
    exit when not exists (select 1 from public.games g where g.code = codice);
  end loop;
  return codice;
end;
$$;

-- ───────────────────────── Sala d'attesa: la vista pubblica ─────────────────────────

/** Ricalcola quello che i giocatori vedono in sala d'attesa: pedine e nickname. */
create function interno.aggiorna_pubblico(p_game uuid) returns void
language sql security definer set search_path = '' as $$
  update public.game_public gp
  set updated_at = now(),
      state = jsonb_build_object(
        'fase', 'attesa',
        'modo', g.mode,
        'pedine', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', s.id,
              'posizione', s.position,
              'nome', s.name,
              'membri', coalesce((
                select jsonb_agg(jsonb_build_object('id', m.id, 'nickname', st.nickname) order by m.joined_at, m.id)
                from public.game_members m
                join public.students st on st.id = m.student_id
                where m.seat_id = s.id
              ), '[]'::jsonb)
            ) order by s.position)
          from public.game_seats s
          where s.game_id = g.id
        ), '[]'::jsonb)
      )
  from public.games g
  where g.id = p_game and gp.game_id = g.id and g.status = 'attesa';
$$;

create function interno.partita_creata() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.game_public (game_id) values (new.id);
  perform interno.aggiorna_pubblico(new.id);
  return new;
end;
$$;

create function interno.prepara_partita() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.code := interno.nuovo_codice();
  -- La classe deve essere dello stesso admin.
  if not exists (select 1 from public.classes c where c.id = new.class_id and c.admin_id = new.admin_id) then
    raise exception 'classe_non_trovata';
  end if;
  return new;
end;
$$;

create function interno.stato_cambiato() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'attesa' then
    perform interno.aggiorna_pubblico(new.id);
  else
    -- In Individuale l'host pubblica subito dopo lo stato vero della partita (tappa d).
    update public.game_public gp
    set updated_at = now(),
        state = jsonb_build_object('fase', new.status, 'modo', new.mode)
    where gp.game_id = new.id and coalesce(gp.state ->> 'fase', 'attesa') = 'attesa';
  end if;
  return null;
end;
$$;

create trigger games_stato after update of status on public.games
  for each row when (old.status is distinct from new.status)
  execute function interno.stato_cambiato();

create trigger games_prepara before insert on public.games
  for each row execute function interno.prepara_partita();
create trigger games_creata after insert on public.games
  for each row execute function interno.partita_creata();

create function interno.pedine_cambiate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' then perform interno.aggiorna_pubblico(old.game_id); end if;
  if tg_op <> 'DELETE' then perform interno.aggiorna_pubblico(new.game_id); end if;
  return null;
end;
$$;

create trigger game_seats_pubblico after insert or update or delete on public.game_seats
  for each row execute function interno.pedine_cambiate();
create trigger game_members_pubblico after insert or update or delete on public.game_members
  for each row execute function interno.pedine_cambiate();

/** Un membro deve essere uno studente della classe della partita. */
create function interno.controlla_membro() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1
    from public.games g
    join public.students st on st.class_id = g.class_id
    where g.id = new.game_id and st.id = new.student_id
  ) then
    raise exception 'studente_di_un_altra_classe';
  end if;
  return new;
end;
$$;

create trigger game_members_controlla before insert or update on public.game_members
  for each row execute function interno.controlla_membro();

/** Il docente rinomina uno studente: la sala d'attesa si aggiorna. */
create function interno.studente_rinominato() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  partita uuid;
begin
  for partita in
    select m.game_id from public.game_members m
    join public.games g on g.id = m.game_id
    where m.student_id = new.id and g.status = 'attesa'
  loop
    perform interno.aggiorna_pubblico(partita);
  end loop;
  return null;
end;
$$;

create trigger students_rinominato after update of nickname on public.students
  for each row when (old.nickname is distinct from new.nickname)
  execute function interno.studente_rinominato();

/** Ogni utente creato in Supabase Auth diventa un admin. */
create function interno.nuovo_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.admins (id, email) values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger auth_utente_creato after insert on auth.users
  for each row execute function interno.nuovo_admin();

-- ───────────────────────── Sicurezza (RLS) ─────────────────────────

alter table public.admins enable row level security;
alter table public.classes enable row level security;
alter table public.students enable row level security;
alter table public.rule_presets enable row level security;
alter table public.games enable row level security;
alter table public.game_seats enable row level security;
alter table public.game_members enable row level security;
alter table public.game_public enable row level security;
alter table public.blocked_words enable row level security;

-- Il giocatore (anon) non ha nessun permesso diretto sulle tabelle.
revoke all on public.admins, public.classes, public.students, public.rule_presets, public.games,
  public.game_seats, public.game_members, public.game_public, public.blocked_words from anon;
revoke all on public.blocked_words from authenticated;
revoke insert, update, delete on public.admins from authenticated;
revoke insert, delete on public.game_public from authenticated;

create policy admins_propri on public.admins for select to authenticated
  using (id = (select auth.uid()));

create policy classes_proprie on public.classes for all to authenticated
  using (admin_id = (select auth.uid()))
  with check (admin_id = (select auth.uid()));

create policy students_propri on public.students for all to authenticated
  using (exists (select 1 from public.classes c where c.id = class_id and c.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.classes c where c.id = class_id and c.admin_id = (select auth.uid())));

create policy rule_presets_propri on public.rule_presets for all to authenticated
  using (admin_id = (select auth.uid()))
  with check (admin_id = (select auth.uid()));

create policy games_proprie on public.games for all to authenticated
  using (admin_id = (select auth.uid()))
  with check (admin_id = (select auth.uid()));

create policy game_seats_propri on public.game_seats for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

create policy game_members_propri on public.game_members for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

-- game_public: il docente legge e aggiorna quella delle proprie partite. I giocatori la leggono
-- con la funzione stato_pubblico, una partita alla volta.
create policy game_public_lettura on public.game_public for select to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));
create policy game_public_host on public.game_public for update to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

-- Aggiornamenti in tempo reale della vista pubblica (per lo schermo del docente).
alter publication supabase_realtime add table public.game_public;

-- ───────────────────────── Funzioni per i giocatori ─────────────────────────

create function interno.impronta(p_token text) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_token, 'sha256'), 'hex');
$$;

create function interno.identita(p_member uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'game_id', g.id,
    'member_id', m.id,
    'seat_id', m.seat_id,
    'nickname', st.nickname,
    'modo', g.mode,
    'stato', g.status
  )
  from public.game_members m
  join public.games g on g.id = m.game_id
  join public.students st on st.id = m.student_id
  where m.id = p_member;
$$;

/** Il codice esiste? Restituisce identificativo, modalità e stato della partita (oppure null). */
create function public.trova_partita(p_codice text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('game_id', g.id, 'modo', g.mode, 'stato', g.status)
  from public.games g
  where g.code = upper(btrim(coalesce(p_codice, '')));
$$;

/** Quello che tutti possono vedere di una partita: pedine, nickname e numeri (oppure null). */
create function public.stato_pubblico(p_game uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select gp.state from public.game_public gp where gp.game_id = p_game;
$$;

/**
 * "Scegli il tuo nome": i nickname (solo quelli) degli studenti della classe che non sono
 * ancora entrati in questa partita. Vuoto se la partita non è in sala d'attesa.
 */
create function public.elenco_nickname(p_codice text) returns setof text
language sql stable security definer set search_path = '' as $$
  select st.nickname
  from public.games g
  join public.students st on st.class_id = g.class_id
  where g.code = upper(btrim(coalesce(p_codice, '')))
    and g.status = 'attesa'
    and not exists (select 1 from public.game_members m where m.game_id = g.id and m.student_id = st.id)
  order by lower(st.nickname);
$$;

/** Chi è già entrato ritrova la sua pedina con il token salvato nel browser (oppure null). */
create function public.riprendi_partita(p_codice text, p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select interno.identita(m.id)
  from public.games g
  join public.game_members m on m.game_id = g.id
  where g.code = upper(btrim(coalesce(p_codice, '')))
    and char_length(coalesce(p_token, '')) >= 32
    and m.token_hash = interno.impronta(p_token);
$$;

/**
 * Entra in sala d'attesa. Chi è già nella classe sceglie il suo nickname; chi è nuovo
 * scrive anche nome e cognome. In Squadre sceglie anche la squadra (p_pedina).
 * Restituisce l'identità della pedina.
 */
create function public.entra_in_partita(
  p_codice text, p_nickname text, p_nome text, p_cognome text, p_token text, p_pedina uuid default null
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  partita public.games%rowtype;
  studente public.students%rowtype;
  membro uuid;
  pedina uuid;
  nick text := public.nickname_pulito(p_nickname);
  nome text := public.nickname_pulito(p_nome);
  cognome text := public.nickname_pulito(p_cognome);
  impronta text;
begin
  if char_length(coalesce(p_token, '')) < 32 or char_length(p_token) > 200 then
    raise exception 'token_non_valido';
  end if;
  impronta := interno.impronta(p_token);

  -- Il blocco sulla partita mette in fila gli ingressi contemporanei.
  select * into partita from public.games g where g.code = upper(btrim(coalesce(p_codice, ''))) for update;
  if not found then
    raise exception 'partita_non_trovata';
  end if;

  -- Stesso telefono che riprova: stessa pedina.
  select m.id into membro from public.game_members m where m.game_id = partita.id and m.token_hash = impronta;
  if found then
    return interno.identita(membro);
  end if;

  if partita.status <> 'attesa' then
    raise exception 'partita_gia_iniziata';
  end if;
  if not public.nickname_valido(nick) then
    raise exception 'nickname_non_valido';
  end if;
  if interno.nickname_offensivo(nick) then
    raise exception 'nickname_non_ammesso';
  end if;

  select * into studente from public.students st
  where st.class_id = partita.class_id and lower(st.nickname) = lower(nick);

  if found then
    if exists (select 1 from public.game_members m where m.game_id = partita.id and m.student_id = studente.id) then
      raise exception 'nickname_occupato';
    end if;
  else
    if char_length(nome) < 1 or char_length(nome) > 40 or char_length(cognome) < 1 or char_length(cognome) > 40 then
      raise exception 'dati_mancanti';
    end if;
    insert into public.students (class_id, nickname, first_name, last_name)
    values (partita.class_id, nick, nome, cognome)
    returning * into studente;
  end if;

  -- Squadre: le squadre esistono già; si entra in quella scelta, altrimenti in quella con
  -- meno persone. Individuale: una pedina a testa finché ce ne sono; poi ci si mette in coppia.
  if partita.mode = 'squadre' and p_pedina is not null then
    select s.id into pedina from public.game_seats s where s.id = p_pedina and s.game_id = partita.id;
    if pedina is null then
      raise exception 'squadra_non_trovata';
    end if;
  elsif partita.mode = 'individuale'
     and (select count(*) from public.game_seats s where s.game_id = partita.id) < partita.seats_max then
    insert into public.game_seats (game_id, position)
    select partita.id, coalesce(min(n), 0)
    from generate_series(0, partita.seats_max - 1) n
    where not exists (select 1 from public.game_seats s where s.game_id = partita.id and s.position = n)
    returning id into pedina;
  else
    select s.id into pedina
    from public.game_seats s
    left join public.game_members m on m.seat_id = s.id
    where s.game_id = partita.id
    group by s.id, s.position
    order by count(m.id), s.position
    limit 1;
    if pedina is null then
      raise exception 'partita_senza_posti';
    end if;
  end if;

  insert into public.game_members (game_id, seat_id, student_id, token_hash)
  values (partita.id, pedina, studente.id, impronta)
  returning id into membro;

  return interno.identita(membro);
end;
$$;

/** Esce dalla sala d'attesa (per esempio chi ha scelto il nome sbagliato). */
create function public.esci_dalla_partita(p_codice text, p_token text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  tolti int;
begin
  delete from public.game_members m
  using public.games g
  where g.id = m.game_id
    and g.code = upper(btrim(coalesce(p_codice, '')))
    and g.status = 'attesa'
    and char_length(coalesce(p_token, '')) >= 32
    and m.token_hash = interno.impronta(p_token);
  get diagnostics tolti = row_count;
  return tolti > 0;
end;
$$;

revoke execute on all functions in schema interno from public, anon, authenticated;
revoke execute on function public.trova_partita(text), public.stato_pubblico(uuid), public.elenco_nickname(text),
  public.riprendi_partita(text, text), public.entra_in_partita(text, text, text, text, text, uuid),
  public.esci_dalla_partita(text, text) from public;
grant execute on function public.trova_partita(text), public.stato_pubblico(uuid), public.elenco_nickname(text),
  public.riprendi_partita(text, text), public.entra_in_partita(text, text, text, text, text, uuid),
  public.esci_dalla_partita(text, text) to anon, authenticated;

-- ───────────────────────── Parole non ammesse nei nickname ─────────────────────────
-- Si cercano anche dentro parole più lunghe e scritte con cifre al posto delle lettere.
-- Qualche nickname innocente può essere rifiutato: basta sceglierne un altro.

insert into public.blocked_words (word) values
  ('cazz'), ('minchi'), ('stronz'), ('fancul'), ('culo'), ('merd'), ('puttan'), ('troia'), ('zoccol'),
  ('bastard'), ('coglion'), ('froci'), ('ricchion'), ('finocchi'), ('negro'), ('nigg'), ('nazist'),
  ('hitler'), ('mussolini'), ('porcodi'), ('diocan'), ('dioporc'), ('diomerd'), ('madonnaputt'),
  ('pompin'), ('scopar'), ('sborr'), ('suca'), ('succhia'), ('tette'), ('fuck'), ('shit'), ('bitch'),
  ('dick'), ('porn'), ('sesso'), ('sex'), ('stupr'), ('handicap'), ('mongol'), ('ritardat'), ('pedofil'),
  ('droga'), ('cocain'), ('zingar'), ('terron'), ('pisell'), ('vagin');
