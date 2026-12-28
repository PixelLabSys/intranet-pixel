begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, aud, role, email, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'admin@pixel.test', now()),
  ('bbbbbbbb-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'miembro@pixel-g.com', now()),
  ('bbbbbbbb-0000-4000-8000-000000000006', 'authenticated', 'authenticated', 'otro@gmail.com', now());
insert into public.admins (user_id, email) values ('aaaaaaaa-0000-4000-8000-000000000001', 'admin@pixel.test');
insert into public.manual_groups (id, notion_page_id, name) values ('cccccccc-0000-4000-8000-000000000001', repeat('a', 32), 'Grupo');
insert into public.manuals (group_id, notion_page_id, title, removed) values
  ('cccccccc-0000-4000-8000-000000000001', repeat('b', 32), 'Visible', false),
  ('cccccccc-0000-4000-8000-000000000001', repeat('c', 32), 'Eliminado', true);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select id from public.manuals $$, '42501', null, 'anon: no lee manuales');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000006","role":"authenticated"}', true);
select is_empty($$ select id from public.manuals $$, 'no miembro: no ve manuales');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-000000000003","role":"authenticated"}', true);
select results_eq($$ select title from public.manuals $$, $$ values ('Visible') $$, 'miembro: ve solo los vigentes');
select is_empty($$ update public.manuals set visible = false returning id $$, 'miembro: no modifica');

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated"}', true);
select throws_ok($$ update public.manuals set content = '[]' $$, '42501', null, 'admin: no edita el contenido copiado de Notion');
select throws_ok($$ update public.manuals set video_url = 'https://youtu.be/x' $$, '23514', null, 'admin: solo enlaces de Drive');
select lives_ok($$ update public.manuals set video_url = 'https://drive.google.com/file/d/abc_123/view' where title = 'Visible' $$, 'admin: pone un video');
select results_eq($$ select video_version from public.manuals where title = 'Visible' $$, $$ values (1) $$, 'video: sube la versión');

select throws_ok($$ select public.cron_secret_ok('x') $$, '42501', null, 'cron: la clave no se puede probar desde una sesión');

select * from finish();
rollback;
