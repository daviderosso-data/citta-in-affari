-- Modello dei dati di prova per il database LOCALE.
-- "npm run db -- avvia" lo copia in "seed.sql" (ignorato da git) mettendo due password
-- casuali al posto di quelle qui sotto, e lo carica. Online non viene mai usato.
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
  -- Ogni utente creato qui diventa un docente (trigger della tappa c).
  insert into auth.users (id, email, encrypted_password) values
    (uno, 'docente@citta.test', extensions.crypt('PASSWORD-DI-PROVA-1', extensions.gen_salt('bf', 10))),
    (due, 'altro@citta.test', extensions.crypt('PASSWORD-DI-PROVA-2', extensions.gen_salt('bf', 10)));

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
