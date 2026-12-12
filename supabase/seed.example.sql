-- Modello dei dati di prova per il database LOCALE.
-- Copia questo file in "seed.sql" (ignorato da git), sostituisci le due password di prova
-- (ognuna compare due volte) e lancia "npx supabase db reset".
--
-- Docenti di prova per entrare nell'area docente in locale (email / password):
--   docente@citta.test / PASSWORD-DI-PROVA-1
--   altro@citta.test / PASSWORD-DI-PROVA-2

do $$
declare
  uno constant uuid := '11111111-1111-4111-8111-111111111111';
  due constant uuid := '22222222-2222-4222-8222-222222222222';
  classe uuid;
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values
    ('00000000-0000-0000-0000-000000000000', uno, 'authenticated', 'authenticated', 'docente@citta.test',
     extensions.crypt('PASSWORD-DI-PROVA-1', extensions.gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''),
    ('00000000-0000-0000-0000-000000000000', due, 'authenticated', 'authenticated', 'altro@citta.test',
     extensions.crypt('PASSWORD-DI-PROVA-2', extensions.gen_salt('bf')), now(),
     '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values
    (gen_random_uuid(), uno, uno::text, jsonb_build_object('sub', uno::text, 'email', 'docente@citta.test'), 'email', now(), now(), now()),
    (gen_random_uuid(), due, due::text, jsonb_build_object('sub', due::text, 'email', 'altro@citta.test'), 'email', now(), now(), now());

  -- Una classe di fantasia, per provare "scegli il tuo nome".
  insert into public.classes (admin_id, name) values (uno, '2A Prova') returning id into classe;
  insert into public.students (class_id, nickname, first_name, last_name) values
    (classe, 'Leo', 'Leonardo', 'Provetti'),
    (classe, 'Sara', 'Sara', 'Esempietti'),
    (classe, 'Mati', 'Matilde', 'Fintoni'),
    (classe, 'Gio', 'Giorgio', 'Campionari'),
    (classe, 'Ale', 'Alessia', 'Modellini');
  -- Il secondo docente ha una sua classe: serve a verificare che non veda quella del primo.
  insert into public.classes (admin_id, name) values (due, '3B Altra') returning id into classe;
  insert into public.students (class_id, nickname, first_name, last_name) values
    (classe, 'Zoe', 'Zoe', 'Segretini');
end $$;
