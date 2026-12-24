-- ============================================================================
-- V17 — tests réels : ministres ordonnés, sexe, rapprochements de noms V16,
-- vue agrégée. À exécuter après stubs + migrations 100, 200, 300, 400.
-- Chaque vérification passe sous le rôle authenticated avec un JWT distinct.
-- Résultat attendu : toutes les lignes doivent être PASS.
-- ============================================================================
\set ON_ERROR_STOP 0

create or replace function pg_temp.verdict(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  raise notice '% : %', case when p_ok then 'PASS' else 'FAIL' end, p_name;
end $$;

-- Identifiants lus en superutilisateur (la RLS masquerait les cibles)
select set_config('test.c_makambo_1', (select id::text from public.communities where slug='makambo-1'), false);
select set_config('test.c_temps',     (select id::text from public.communities where slug='temps'), false);

insert into auth.users (id) values
  ('44444444-4444-4444-4444-444444444444'),
  ('55555555-5555-5555-5555-555555555555'),
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222')
on conflict do nothing;

insert into public.v17_user_roles (user_id, role_code, created_by) values
  ('44444444-4444-4444-4444-444444444444','technical_admin',null::uuid),
  ('55555555-5555-5555-5555-555555555555','district_reader',null::uuid),
  ('11111111-1111-1111-1111-111111111111','community_registrar',null::uuid),
  ('22222222-2222-2222-2222-222222222222','community_registrar',null::uuid)
on conflict do nothing;

insert into public.v17_community_assignments (user_id, community_id, assignment_code, created_by) values
  ('11111111-1111-1111-1111-111111111111', current_setting('test.c_makambo_1')::uuid, 'community_registrar', null),
  ('22222222-2222-2222-2222-222222222222', current_setting('test.c_temps')::uuid,     'community_registrar', null);

-- Fiches de départ, créées par chaque responsable dans sa communauté
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by)
  values (current_setting('test.c_makambo_1')::uuid,'Ministre','A-Makambo','11111111-1111-1111-1111-111111111111');
insert into public.v17_people (community_id, first_name, last_name, created_by)
  values (current_setting('test.c_makambo_1')::uuid,'Fidele','A-Simple','11111111-1111-1111-1111-111111111111');
reset role;
set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by)
  values (current_setting('test.c_temps')::uuid,'Ministre','B-Temps','22222222-2222-2222-2222-222222222222');
reset role;

select set_config('test.p_a', (select id::text from public.v17_people where last_name='A-Makambo'), false);
select set_config('test.p_simple', (select id::text from public.v17_people where last_name='A-Simple'), false);
select set_config('test.p_b', (select id::text from public.v17_people where last_name='B-Temps'), false);

-- ---------------------------------------------------------------------------
\echo '--- Référentiel'
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_ministry_codes;
  perform pg_temp.verdict('R1 référentiel : 12 ministères lisibles', n = 12);
end $$;
do $$ declare n int; begin
  select count(*) into n from public.v17_ministry_codes where code in ('pasteur','sous_diacre');
  perform pg_temp.verdict('R2 codes retirés absents (pasteur, sous_diacre)', n = 0);
  select count(*) into n from public.v17_ministry_codes
    where code in ('ancien_district','apotre_district','berger') and active_in_district;
  perform pg_temp.verdict('R3 apôtre de district et berger présents et actifs', n = 2);
  select count(*) into n from public.v17_ministry_codes
    where code in ('ancien_district','evangeliste_district') and not active_in_district;
  perform pg_temp.verdict('R4 ancien et évangéliste de district marqués non actifs à Tala-Tala', n = 2);
end $$;
reset role;

set role anon;
do $$ begin
  begin
    perform 1 from public.v17_ministry_codes;
    perform pg_temp.verdict('R2 anon refusé sur le référentiel', false);
  exception when insufficient_privilege then
    perform pg_temp.verdict('R2 anon refusé sur le référentiel', true);
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Ministres : écriture et isolement'
-- M1 : responsable A enregistre un ministre dans sa communauté
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  insert into public.v17_ministers (person_id, ministry_code, community_id, ordained_on, created_by)
    values (current_setting('test.p_a')::uuid, 'berger', current_setting('test.c_makambo_1')::uuid, '2010-05-01', '11111111-1111-1111-1111-111111111111');
  select count(*) into n from public.v17_ministers;
  perform pg_temp.verdict('M1 responsable enregistre un ministre dans sa communauté', n = 1);
end $$;
reset role;

-- M2 : responsable B ne voit pas le ministre de Makambo
set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_ministers;
  perform pg_temp.verdict('M2 autre communauté : 0 ministre visible', n = 0);
end $$;
reset role;

-- M3 : responsable A ne peut pas enregistrer un ministre à Temps
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_ministers (person_id, ministry_code, community_id, created_by)
      values (current_setting('test.p_b')::uuid, 'diacre', current_setting('test.c_temps')::uuid, '11111111-1111-1111-1111-111111111111');
    perform pg_temp.verdict('M3 ministre hors communauté refusé', false);
  exception when insufficient_privilege or others then
    perform pg_temp.verdict('M3 ministre hors communauté refusé', true);
  end;
end $$;
reset role;

-- M4 : une fiche d'une autre communauté ne peut pas devenir ministre dans la mienne
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_ministers (person_id, ministry_code, community_id, created_by)
      values (current_setting('test.p_b')::uuid, 'diacre', current_setting('test.c_makambo_1')::uuid, '11111111-1111-1111-1111-111111111111');
    perform pg_temp.verdict('M4 fiche d une autre communauté refusée', false);
  exception when others then
    perform pg_temp.verdict('M4 fiche d une autre communauté refusée', true);
  end;
end $$;
reset role;

-- M5 : un même fidèle ne peut pas avoir deux ministères actifs
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_ministers (person_id, ministry_code, community_id, created_by)
      values (current_setting('test.p_a')::uuid, 'diacre', current_setting('test.c_makambo_1')::uuid, '11111111-1111-1111-1111-111111111111');
    perform pg_temp.verdict('M5 second ministère actif refusé', false);
  exception when unique_violation then
    perform pg_temp.verdict('M5 second ministère actif refusé', true);
  end;
end $$;
reset role;

-- M6 : clôture du ministère puis nouveau ministère (mutation) autorisés
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  update public.v17_ministers set active_until = current_date, active_from = '2010-05-01'
    where person_id = current_setting('test.p_a')::uuid and active_until is null;
  get diagnostics n = row_count;
  perform pg_temp.verdict('M6a clôture d un ministère : 1 ligne', n = 1);
  insert into public.v17_ministers (person_id, ministry_code, community_id, ordained_on, created_by)
    values (current_setting('test.p_a')::uuid, 'evangeliste', current_setting('test.c_makambo_1')::uuid, '2015-01-01', '11111111-1111-1111-1111-111111111111');
  perform pg_temp.verdict('M6b nouveau ministère après clôture accepté', true);
end $$;
reset role;

-- M7 : dates incohérentes refusées
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    update public.v17_ministers set active_until = '2000-01-01', active_from = '2020-01-01'
      where person_id = current_setting('test.p_a')::uuid and active_until is null;
    perform pg_temp.verdict('M7 fin avant début refusée', false);
  exception when check_violation then
    perform pg_temp.verdict('M7 fin avant début refusée', true);
  end;
end $$;
reset role;

-- M8 : un ministère ne se supprime pas
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  begin
    delete from public.v17_ministers;
    get diagnostics n = row_count;
    perform pg_temp.verdict('M8 suppression d un ministère refusée', n = 0);
  exception when insufficient_privilege then
    perform pg_temp.verdict('M8 suppression d un ministère refusée', true);
  end;
end $$;
reset role;

-- M9 : code de ministère inconnu refusé
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_ministers (person_id, ministry_code, community_id, created_by)
      values (current_setting('test.p_simple')::uuid, 'roi_inventé', current_setting('test.c_makambo_1')::uuid, '11111111-1111-1111-1111-111111111111');
    perform pg_temp.verdict('M9 code de ministère inconnu refusé', false);
  exception when foreign_key_violation then
    perform pg_temp.verdict('M9 code de ministère inconnu refusé', true);
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Sexe de la fiche'
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  update public.v17_people set sex='femme' where id = current_setting('test.p_simple')::uuid;
  perform pg_temp.verdict('S1 sexe valide accepté', true);
  begin
    update public.v17_people set sex='autre' where id = current_setting('test.p_simple')::uuid;
    perform pg_temp.verdict('S2 sexe hors liste refusé', false);
  exception when check_violation then
    perform pg_temp.verdict('S2 sexe hors liste refusé', true);
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Rapprochements de noms V16 (confirmés par le responsable de la communauté)'
-- Ministre de Makambo (actif) : identifiant lu en superutilisateur
select set_config('test.m_a', (select m.id::text from public.v17_ministers m where m.person_id = current_setting('test.p_a')::uuid and m.active_until is null), false);

-- A0 : responsable de Temps ne peut pas confirmer un rapprochement pour un ministre de Makambo
set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
do $$ begin
  begin
    insert into public.v17_minister_name_aliases (alias_name, minister_id, confirmed_by)
      values ('Nom saisi en V16', current_setting('test.m_a')::uuid, '22222222-2222-2222-2222-222222222222');
    perform pg_temp.verdict('A0 rapprochement hors communauté refusé', false);
  exception when insufficient_privilege or others then
    perform pg_temp.verdict('A0 rapprochement hors communauté refusé', true);
  end;
end $$;
reset role;

-- A1 : responsable de Makambo confirme un rapprochement pour son ministre
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  insert into public.v17_minister_name_aliases (alias_name, minister_id, confirmed_by)
    values ('Nom saisi en V16', current_setting('test.m_a')::uuid, '11111111-1111-1111-1111-111111111111');
  select count(*) into n from public.v17_minister_name_aliases;
  perform pg_temp.verdict('A1 responsable confirme un rapprochement de sa communauté', n = 1);
end $$;
reset role;

-- A2 : responsable de Temps ne lit pas ce rapprochement
set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_minister_name_aliases;
  perform pg_temp.verdict('A2 autre communauté : 0 rapprochement visible', n = 0);
end $$;
reset role;

-- A3 : confirmation au nom d'un autre refusée
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_minister_name_aliases (alias_name, minister_id, confirmed_by)
      values ('Autre nom', current_setting('test.m_a')::uuid, '22222222-2222-2222-2222-222222222222');
    perform pg_temp.verdict('A3 confirmation au nom d un autre refusée', false);
  exception when others then
    perform pg_temp.verdict('A3 confirmation au nom d un autre refusée', true);
  end;
end $$;
reset role;

-- A4 : l'administrateur lit tous les rapprochements (lecture seule)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_minister_name_aliases;
  perform pg_temp.verdict('A4 administrateur lit les rapprochements : 1', n = 1);
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- ---------------------------------------------------------------------------
\echo '--- Vue agrégée des ministres'
-- V1 : responsable refusé
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    perform 1 from public.v17_ministers_summary();
    perform pg_temp.verdict('V1 vue agrégée refusée au responsable', false);
  exception when insufficient_privilege then
    perform pg_temp.verdict('V1 vue agrégée refusée au responsable', true);
  end;
end $$;
reset role;

-- V2 : lecteur du district obtient des comptes sans nom
set role authenticated;
select set_config('request.jwt.claims','{"sub":"55555555-5555-5555-5555-555555555555"}',false);
do $$ declare n bigint; begin
  select coalesce(sum(ministers_count),0) into n from public.v17_ministers_summary();
  perform pg_temp.verdict('V2 lecteur : total de ministres actifs = 1', n = 1);
end $$;
reset role;

-- V3 : administrateur obtient la même vue
set role authenticated;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
do $$ declare n bigint; begin
  select coalesce(sum(ministers_count),0) into n from public.v17_ministers_summary();
  perform pg_temp.verdict('V3 administrateur : total = 1', n = 1);
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Protection des objets existants'
select pg_temp.verdict('P1 aucune politique ajoutée sur les tables V16 communities/reports',
  (select count(*) = 0 from pg_policies where schemaname='public' and tablename in ('communities','reports')));
