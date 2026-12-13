-- Tappa e: risultati delle partite, commento finale e classifiche della classe.
--
-- Chi scrive: solo il docente, a fine partita, con la funzione salva_risultati.
-- Chi legge: il docente (tutto, delle proprie partite); il giocatore solo il proprio risultato,
-- con la funzione mio_risultato e il token che ha nel browser.

-- ───────────────────────── Tabelle ─────────────────────────

/** Una riga per pedina (giocatore, coppia o squadra) di una partita finita. */
create table public.seat_results (
  game_id uuid not null references public.games (id) on delete cascade,
  seat_id uuid not null references public.game_seats (id) on delete cascade,
  position int not null check (position >= 1),
  score int not null,
  net_worth int not null,
  wealth_points int not null,
  answer_points int not null,
  correct int not null check (correct >= 0),
  asked int not null check (asked >= correct),
  -- Numeri di contorno: contanti, prestiti, attività, tasse, interessi, patrimonio giro per giro,
  -- risposte per argomento. Nessun nome: chi c'è dietro la pedina lo dice game_members.
  details jsonb not null default '{}'::jsonb,
  -- Il commento finale: poche frasi brevi, generate da regole.
  comment text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key (game_id, seat_id)
);

/** Una riga per ogni domanda ricevuta da una pedina. */
create table public.answers (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games (id) on delete cascade,
  seat_id uuid not null references public.game_seats (id) on delete cascade,
  round int not null,
  -- acquisto, imprevisto, fornitore, raffica, investimento
  source text not null,
  question_id text not null,
  topic text not null,
  -- false = tempo scaduto senza risposta
  answered boolean not null,
  correct boolean not null,
  -- tempo di risposta in millisecondi
  ms int not null
);
create index answers_partita on public.answers (game_id, seat_id);

alter table public.seat_results enable row level security;
alter table public.answers enable row level security;
revoke all on public.seat_results, public.answers from anon;
-- Il docente legge e cancella; a scrivere è la funzione salva_risultati (che gira con i suoi
-- permessi: per questo servono anche le regole di inserimento).
revoke update on public.seat_results, public.answers from authenticated;

create policy seat_results_propri on public.seat_results for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

create policy answers_proprie on public.answers for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())))
  with check (exists (select 1 from public.games g where g.id = game_id and g.admin_id = (select auth.uid())));

-- ───────────────────────── Salvataggio a fine partita ─────────────────────────

/**
 * Salva (o riscrive) i risultati di una partita e la segna come finita. Tutto insieme: o va a
 * buon fine tutto, o niente. Si può richiamare più volte: l'ultima chiamata vince.
 * Gira con i permessi di chi la chiama: un docente non può toccare le partite di un altro.
 */
create function public.salva_risultati(p_game uuid, p_pedine jsonb, p_risposte jsonb) returns integer
language plpgsql volatile set search_path = '' as $$
declare
  salvate integer;
begin
  -- La riga della partita resta bloccata fino alla fine: due salvataggi partiti insieme (doppio
  -- tocco, due schede) si mettono in fila invece di pestarsi i piedi.
  perform 1 from public.games g where g.id = p_game for update;
  if not found then
    raise exception 'partita_non_trovata';
  end if;
  if jsonb_typeof(p_pedine) is distinct from 'array' or jsonb_typeof(coalesce(p_risposte, '[]'::jsonb)) <> 'array' then
    raise exception 'risultati_non_validi';
  end if;

  delete from public.answers where game_id = p_game;
  delete from public.seat_results where game_id = p_game;

  insert into public.seat_results
    (game_id, seat_id, position, score, net_worth, wealth_points, answer_points, correct, asked, details, comment)
  select p_game, r.seat_id, r.position, r.score, r.net_worth, r.wealth_points, r.answer_points, r.correct, r.asked,
         coalesce(r.details, '{}'::jsonb),
         coalesce(array(select jsonb_array_elements_text(r.comment)), '{}')
  from jsonb_to_recordset(p_pedine) as r(
    seat_id uuid, position int, score int, net_worth int, wealth_points int, answer_points int,
    correct int, asked int, details jsonb, comment jsonb)
  -- Solo le pedine che appartengono davvero a questa partita.
  join public.game_seats s on s.id = r.seat_id and s.game_id = p_game;
  get diagnostics salvate = row_count;

  insert into public.answers (game_id, seat_id, round, source, question_id, topic, answered, correct, ms)
  select p_game, a.seat_id, a.round, left(a.source, 20), left(a.question_id, 60), left(a.topic, 40), a.answered, a.correct,
         greatest(0, least(a.ms, 3600000))
  from jsonb_to_recordset(coalesce(p_risposte, '[]'::jsonb)) as a(
    seat_id uuid, round int, source text, question_id text, topic text, answered boolean, correct boolean, ms int)
  join public.game_seats s on s.id = a.seat_id and s.game_id = p_game;

  update public.games
  set status = 'finita', ended_at = coalesce(ended_at, now())
  where id = p_game and status <> 'finita';

  return salvate;
end;
$$;

-- ───────────────────────── Il risultato di un giocatore ─────────────────────────

/**
 * Il giocatore legge il proprio risultato (posizione, punteggio, commento) con il token che ha
 * nel browser. Non vede quello degli altri. Null finché i risultati non sono stati salvati.
 */
create function public.mio_risultato(p_codice text, p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'posizione', r.position,
    'pedine', (select count(*) from public.seat_results x where x.game_id = r.game_id),
    'punteggio', r.score,
    'patrimonio', r.net_worth,
    'puntiPatrimonio', r.wealth_points,
    'puntiRisposte', r.answer_points,
    'corrette', r.correct,
    'domande', r.asked,
    'commento', to_jsonb(r.comment),
    'argomenti', coalesce(r.details -> 'argomenti', '[]'::jsonb)
  )
  from public.games g
  join public.game_members m on m.game_id = g.id
  join public.seat_results r on r.game_id = g.id and r.seat_id = m.seat_id
  where g.code = upper(btrim(coalesce(p_codice, '')))
    and char_length(coalesce(p_token, '')) >= 32
    and m.token_hash = interno.impronta(p_token);
$$;

-- ───────────────────────── Classifiche della classe ─────────────────────────

/**
 * Classifica cumulativa di una classe: una riga per studente che ha finito almeno una partita.
 * Chi ha giocato in coppia o in squadra prende il risultato della sua pedina.
 * Restituisce solo il nickname: questa classifica si può proiettare.
 * Gira con i permessi di chi la chiama: ogni docente vede solo le proprie classi.
 */
create function public.classifica_classe(p_class uuid, p_modo text default null)
returns table (
  student_id uuid, nickname text, partite bigint, punti_totali bigint, punti_medi numeric,
  migliore integer, vittorie bigint, corrette bigint, domande bigint
)
language sql stable set search_path = '' as $$
  select st.id, st.nickname,
         count(*) as partite,
         sum(r.score)::bigint as punti_totali,
         round(avg(r.score), 1) as punti_medi,
         max(r.score) as migliore,
         count(*) filter (where r.position = 1) as vittorie,
         sum(r.correct)::bigint as corrette,
         sum(r.asked)::bigint as domande
  from public.students st
  join public.game_members m on m.student_id = st.id
  join public.games g on g.id = m.game_id and g.status = 'finita'
  join public.seat_results r on r.game_id = m.game_id and r.seat_id = m.seat_id
  where st.class_id = p_class
    and (p_modo is null or g.mode = p_modo)
  group by st.id, st.nickname
  order by sum(r.score) desc, max(r.score) desc, lower(st.nickname);
$$;

/**
 * Risposte per argomento. Con p_game una sola partita, altrimenti tutte quelle della classe.
 * Ogni pedina conta una volta (una squadra che sbaglia è una risposta sbagliata, non quattro).
 */
create function public.argomenti_classe(p_class uuid, p_game uuid default null)
returns table (topic text, domande bigint, corrette bigint)
language sql stable set search_path = '' as $$
  select a.topic, count(*) as domande, count(*) filter (where a.correct) as corrette
  from public.answers a
  join public.games g on g.id = a.game_id
  where g.class_id = p_class
    and (p_game is null or a.game_id = p_game)
  group by a.topic
  order by a.topic;
$$;

-- ───────────────────────── Cancellazioni ─────────────────────────

/**
 * Quando una persona esce da una partita finita (di solito perché lo studente è stato cancellato):
 *  - se dietro la pedina non resta nessuno, spariscono anche risultati e risposte della pedina;
 *  - lo stato salvato e la vista pubblica della partita, che contengono i nickname, vengono tolti.
 * Così "elimina lo studente" cancella davvero tutto quello che lo riguarda.
 */
create function interno.membro_tolto() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  partita public.games;
begin
  select * into partita from public.games g where g.id = old.game_id;
  if not found or partita.status <> 'finita' then
    return null;
  end if;
  if not exists (select 1 from public.game_members m where m.seat_id = old.seat_id) then
    delete from public.answers a where a.game_id = old.game_id and a.seat_id = old.seat_id;
    delete from public.seat_results r where r.game_id = old.game_id and r.seat_id = old.seat_id;
  end if;
  delete from public.game_state s where s.game_id = old.game_id;
  update public.game_public p
  set state = jsonb_build_object('fase', 'finita', 'modo', partita.mode)
  where p.game_id = old.game_id;
  return null;
end;
$$;

create trigger game_members_tolto after delete on public.game_members
  for each row execute function interno.membro_tolto();

-- ───────────────────────── Vista pubblica a fine partita ─────────────────────────

/**
 * Al cambio di stato la vista pubblica segue la partita. Prima (tappa c) si aggiornava solo
 * uscendo dalla sala d'attesa: così i telefoni di una partita a squadre non sapevano mai che era
 * finita. Lo stato di gioco pubblicato dall'host di una partita individuale (fase "gioco") non
 * viene toccato: lì la classifica finale la pubblica l'host.
 */
create or replace function interno.stato_cambiato() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'attesa' then
    perform interno.aggiorna_pubblico(new.id);
  else
    update public.game_public gp
    set updated_at = now(),
        state = jsonb_build_object('fase', new.status, 'modo', new.mode)
    where gp.game_id = new.id and coalesce(gp.state ->> 'fase', 'attesa') <> 'gioco';
  end if;
  return null;
end;
$$;

-- ───────────────────────── Permessi ─────────────────────────

revoke execute on all functions in schema interno from public, anon, authenticated;
revoke execute on function public.salva_risultati(uuid, jsonb, jsonb), public.mio_risultato(text, text),
  public.classifica_classe(uuid, text), public.argomenti_classe(uuid, uuid) from public, anon, authenticated;
grant execute on function public.salva_risultati(uuid, jsonb, jsonb), public.classifica_classe(uuid, text),
  public.argomenti_classe(uuid, uuid) to authenticated;
grant execute on function public.mio_risultato(text, text) to anon, authenticated;
