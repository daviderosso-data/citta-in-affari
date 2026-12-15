-- Pedine a scelta (dicembre 2026): 9 personaggi × 4 colori.
-- game_seats.pedina = personaggio + 9 × colore, da 0 a 35. Il personaggio (pedina % 9) è diverso
-- per ogni pedina della stessa partita: così forma e colore non si confondono mai (il colore da
-- solo non deve mai distinguere due giocatori). Il colore invece si può ripetere.
-- Chi non sceglie riceve il primo personaggio libero nel colore di base (0-8: come prima).

alter table public.game_seats add column pedina smallint check (pedina between 0 and 35);

-- Le pedine che esistono già: il personaggio che avevano prima (in ordine di posizione).
update public.game_seats s
set pedina = n.numero
from (
  select id, ((row_number() over (partition by game_id order by position)) - 1) % 9 as numero
  from public.game_seats
) n
where n.id = s.id;

create unique index game_seats_personaggio_unico on public.game_seats (game_id, (pedina % 9));

/** Una pedina nuova senza scelta riceve il primo personaggio libero. */
create function interno.pedina_iniziale() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.pedina is null then
    select min(n) into new.pedina
    from generate_series(0, 8) n
    where not exists (select 1 from public.game_seats s where s.game_id = new.game_id and s.pedina % 9 = n);
    if new.pedina is null then
      raise exception 'pedine_finite';
    end if;
  end if;
  return new;
end;
$$;

create trigger game_seats_pedina before insert on public.game_seats
  for each row execute function interno.pedina_iniziale();

alter table public.game_seats alter column pedina set not null;

/** La sala d'attesa pubblica anche la pedina scelta. */
create or replace function interno.aggiorna_pubblico(p_game uuid) returns void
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
              'pedina', s.pedina,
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

/**
 * Partita individuale, in sala d'attesa: il giocatore sceglie personaggio e colore della sua pedina
 * (con il token salvato nel browser). Un personaggio già preso da un altro non si può scegliere.
 */
create function public.scegli_pedina(p_codice text, p_token text, p_pedina integer) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  partita uuid;
  posto uuid;
begin
  if p_pedina is null or p_pedina < 0 or p_pedina > 35 then
    raise exception 'pedina_non_valida';
  end if;
  if char_length(coalesce(p_token, '')) < 32 then
    raise exception 'token_non_valido';
  end if;

  -- Il blocco sulla partita mette in fila le scelte contemporanee.
  select g.id into partita
  from public.games g
  where g.code = upper(btrim(coalesce(p_codice, ''))) and g.status = 'attesa' and g.mode = 'individuale'
  for update;
  select m.seat_id into posto
  from public.game_members m
  where m.game_id = partita and m.token_hash = interno.impronta(p_token);
  if posto is null then
    raise exception 'partita_non_trovata';
  end if;

  if exists (select 1 from public.game_seats s where s.game_id = partita and s.id <> posto and s.pedina % 9 = p_pedina % 9) then
    raise exception 'pedina_occupata';
  end if;
  update public.game_seats set pedina = p_pedina where id = posto;
  return true;
end;
$$;

revoke execute on function interno.pedina_iniziale() from public, anon, authenticated;
revoke execute on function public.scegli_pedina(text, text, integer) from public;
grant execute on function public.scegli_pedina(text, text, integer) to anon, authenticated;
