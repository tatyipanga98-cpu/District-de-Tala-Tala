\set ON_ERROR_STOP 0
select set_config('test.c_makambo_1',(select id::text from public.communities where slug='makambo-1'),false);
select set_config('test.c_makambo_2',(select id::text from public.communities where slug='makambo-2'),false);
select set_config('test.c_temps',(select id::text from public.communities where slug='temps'),false);
\pset pager off
-- Données d'administration (superutilisateur, contourne RLS) : rc-a = Makambo 1 ; rc-b = Temps
insert into public.v17_user_roles (user_id, role_code, created_by) values
 ('11111111-1111-1111-1111-111111111111','community_registrar',null::uuid),
 ('22222222-2222-2222-2222-222222222222','community_registrar',null::uuid);
insert into public.v17_community_assignments (user_id, community_id, assignment_code, created_by)
 select '11111111-1111-1111-1111-111111111111'::uuid, current_setting('test.c_makambo_1')::uuid, 'community_registrar', null::uuid
 union all
 select '22222222-2222-2222-2222-222222222222'::uuid, current_setting('test.c_temps')::uuid, 'community_registrar', null::uuid;
-- Fiches de test créées par chaque RC via le chemin normal
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by) select current_setting('test.c_makambo_1')::uuid,'Test','A-Makambo','11111111-1111-1111-1111-111111111111';
reset role;
set role authenticated; select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by) select current_setting('test.c_temps')::uuid,'Test','B-Temps','22222222-2222-2222-2222-222222222222';
reset role;
\echo '--- T1 anon ne lit rien'
set role anon; select count(*) as lignes_visibles from public.v17_people; reset role;
\echo '--- T2 utilisateur sans rôle ne lit rien'
set role authenticated; select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
select count(*) as lignes_visibles from public.v17_people; reset role;
\echo '--- T3 RC-A ne voit que sa communauté (attendu : 1, Makambo 1)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
select p.last_name, p.community_id = current_setting('test.c_makambo_1')::uuid as est_makambo_1 from public.v17_people p; reset role;
\echo '--- T4 RC-A ne peut pas créer une fiche dans Temps (attendu : erreur RLS)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by) select current_setting('test.c_temps')::uuid,'Intrus','X','11111111-1111-1111-1111-111111111111';
reset role;
\echo '--- T5 RC-A ne peut pas s attribuer un rôle (attendu : permission refusée)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_user_roles (user_id, role_code) values ('33333333-3333-3333-3333-333333333333','technical_admin');
reset role;
\echo '--- T6 RC-A ne peut pas se rattacher une autre communauté (attendu : permission refusée)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_community_assignments (user_id, community_id, assignment_code) select '11111111-1111-1111-1111-111111111111', current_setting('test.c_temps')::uuid, 'community_registrar';
reset role;
\echo '--- T7 RC-A ne peut pas modifier la fiche de Temps (attendu : 0 ligne)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
update public.v17_people set first_name='Piraté' where last_name='B-Temps'; select count(*) as modifiees_attendu_0 from public.v17_people where first_name='Piraté';
reset role;
\echo '--- T8 RC-A ne peut pas supprimer (attendu : permission refusée)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
delete from public.v17_people where last_name='B-Temps';
reset role;
\echo '--- T9 usurpation created_by (attendu : erreur)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by) select current_setting('test.c_makambo_1')::uuid,'Usurp','Y','22222222-2222-2222-2222-222222222222';
reset role;
\echo '--- T10 RC-A ne peut pas lire les rôles d autrui (attendu : 1 seule ligne, la sienne)'
set role authenticated; select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
select user_id from public.v17_user_roles; reset role;
