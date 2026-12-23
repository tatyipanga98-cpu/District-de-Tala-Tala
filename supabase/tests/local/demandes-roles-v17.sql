-- Tests des demandes de rôle V17 (base locale/test uniquement).
-- Chaque cas affiche PASS ou FAIL. Comptes : 11… = RC-A (Makambo 1), 22… = RC-B (Temps),
-- 33… = sans rôle, 44… = administrateur technique, 55… = demandeur futur.
\set ON_ERROR_STOP 0
select set_config('test.c_makambo_1',(select id::text from public.communities where slug='makambo-1'),false);
select set_config('test.c_makambo_2',(select id::text from public.communities where slug='makambo-2'),false);
select set_config('test.c_temps',(select id::text from public.communities where slug='temps'),false);
set client_min_messages = notice;

-- Administrateur technique (attribution hors application, en superutilisateur)
insert into auth.users (id, email) values ('44444444-4444-4444-4444-444444444444','admin@test.invalid'),
  ('55555555-5555-5555-5555-555555555555','futur@test.invalid') on conflict do nothing;
insert into public.v17_user_roles (user_id, role_code, created_by)
values ('44444444-4444-4444-4444-444444444444','technical_admin',null);

create or replace function pg_temp.as_user(p uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  execute 'set role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', p)::text, false);
end $$;

create or replace function pg_temp.expect_error(stmt text, expected text, label text) returns void language plpgsql as $$
begin
  execute stmt;
  if expected = '00000' then raise notice 'PASS % (succès)', label;
  else raise notice 'FAIL % : aucune erreur (attendu %)', label, expected; end if;
exception when others then
  if sqlstate = expected then raise notice 'PASS % (%)', label, sqlstate;
  else raise notice 'FAIL % : attendu %, obtenu % (%)', label, expected, sqlstate, sqlerrm; end if;
end $$;

create or replace function pg_temp.expect_rows(q text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin
  execute 'select count(*) from (' || q || ') s' into n;
  if n = expected then raise notice 'PASS % (% ligne(s))', label, n;
  else raise notice 'FAIL % : attendu %, obtenu %', label, expected, n; end if;
end $$;

-- ---- Demandeur sans rôle ----
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role, community_id) values ('55555555-5555-5555-5555-555555555555','community_registrar',current_setting('test.c_makambo_2')::uuid)$q$,
  '00000', 'D1 demande valide : RC Makambo 2 (doit réussir)');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role, community_id, status) values ('55555555-5555-5555-5555-555555555555','district_reader',null,'approved')$q$,
  '42501', 'D2 auto-approbation par insertion de status refusée');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role) values ('55555555-5555-5555-5555-555555555555','technical_admin')$q$,
  '23514', 'D3 demande du rôle technical_admin refusée (contrainte)');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role) values ('11111111-1111-1111-1111-111111111111','district_reader')$q$,
  '42501', 'D4 demande au nom d un autre utilisateur refusée');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role, community_id) values ('55555555-5555-5555-5555-555555555555','community_registrar',null)$q$,
  '23514', 'D5 RC sans communauté refusé (contrainte)');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role, community_id) values ('55555555-5555-5555-5555-555555555555','community_registrar',current_setting('test.c_makambo_2')::uuid)$q$,
  '23505', 'D6 doublon de demande en attente refusé');
select pg_temp.expect_rows('select id from public.v17_role_requests', 1, 'D7 demandeur ne voit que ses demandes');
select pg_temp.expect_error('select public.v17_decide_role_request((select id from public.v17_role_requests limit 1),''approved'')', '42501', 'D8 demandeur ne peut pas valider');
select pg_temp.expect_rows('select id from public.v17_audit_log', 0, 'D9 demandeur ne lit pas le journal');

-- ---- Administrateur ----
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select pg_temp.expect_rows('select id from public.v17_role_requests', 1, 'D10 admin voit toutes les demandes');
select pg_temp.expect_error(
  $q$select public.v17_decide_role_request(gen_random_uuid(),'approved')$q$,
  'P0002', 'D11 demande inconnue refusée');
-- admin demande un rôle pour lui-même, puis tente de s'approuver
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role) values ('44444444-4444-4444-4444-444444444444','district_reader')$q$,
  '00000', 'D12 admin crée une demande pour lui-même (doit réussir)');
select pg_temp.expect_error(
  $q$select public.v17_decide_role_request((select id from public.v17_role_requests where user_id='44444444-4444-4444-4444-444444444444'),'approved')$q$,
  '42501', 'D13 auto-validation refusée');
select pg_temp.expect_error(
  $q$select public.v17_decide_role_request((select id from public.v17_role_requests where user_id='55555555-5555-5555-5555-555555555555'),'maybe')$q$,
  '22023', 'D14 décision invalide refusée');
select pg_temp.expect_error(
  $q$select public.v17_decide_role_request((select id from public.v17_role_requests where user_id='55555555-5555-5555-5555-555555555555'),'approved','RC validé')$q$,
  '00000', 'D15 validation par l admin (doit réussir)');
select pg_temp.expect_error(
  $q$select public.v17_decide_role_request((select id from public.v17_role_requests where user_id='55555555-5555-5555-5555-555555555555'),'rejected')$q$,
  '55000', 'D16 seconde décision refusée');
select pg_temp.expect_rows('select id from public.v17_audit_log where action = ''role_request_approved''', 1, 'D17 la validation est journalisée');

-- ---- Effet réel de la validation ----
select pg_temp.as_user('55555555-5555-5555-5555-555555555555');
select pg_temp.expect_rows('select id from public.v17_community_assignments', 1, 'D18 le nouveau RC a son mandat Makambo 2');
select pg_temp.expect_rows('select id from public.v17_user_roles where role_code=''community_registrar''', 1, 'D19 le nouveau RC a son rôle');
select pg_temp.expect_rows('select id from public.v17_audit_log', 0, 'D20 le nouveau RC ne lit toujours pas le journal');
select pg_temp.expect_error(
  $q$insert into public.v17_user_roles (user_id, role_code) values ('55555555-5555-5555-5555-555555555555','technical_admin')$q$,
  '42501', 'D21 le nouveau RC ne peut pas s attribuer le rôle admin');

-- ---- Rejet : aucun droit accordé ----
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_error(
  $q$insert into public.v17_role_requests (user_id, requested_role) values ('33333333-3333-3333-3333-333333333333','district_reader')$q$,
  '00000', 'D22 demande de lecture district (doit réussir)');
select pg_temp.as_user('44444444-4444-4444-4444-444444444444');
select pg_temp.expect_error(
  $q$select public.v17_decide_role_request((select id from public.v17_role_requests where user_id='33333333-3333-3333-3333-333333333333'),'rejected','hors périmètre')$q$,
  '00000', 'D23 rejet par l admin (doit réussir)');
select pg_temp.as_user('33333333-3333-3333-3333-333333333333');
select pg_temp.expect_rows('select id from public.v17_user_roles where user_id=''33333333-3333-3333-3333-333333333333''', 0, 'D24 après rejet, aucun rôle accordé');

reset role;
