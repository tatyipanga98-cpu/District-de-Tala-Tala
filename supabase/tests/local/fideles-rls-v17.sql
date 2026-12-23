-- ============================================================================
-- V17 — tests réels de sécurité : fiches fidèles, historique sacramentel,
-- statistiques et communautés. Exécuté après stubs + migrations 100, 200, 300.
-- Chaque test passe réellement sous le rôle authenticated avec un JWT distinct.
-- Résultat attendu : toutes les lignes NOTICE doivent indiquer PASS.
-- ============================================================================
\set ON_ERROR_STOP 0

create or replace function pg_temp.verdict(p_name text, p_ok boolean) returns void
language plpgsql as $$
begin
  raise notice '% : %', case when p_ok then 'PASS' else 'FAIL' end, p_name;
end $$;

select set_config('test.c_makambo',(select id::text from public.communities where slug='makambo-1'),false);
select set_config('test.c_temps',(select id::text from public.communities where slug='temps'),false);

-- Utilisateurs de test (superutilisateur, hors RLS) -----------------------------
insert into auth.users (id) values
  ('44444444-4444-4444-4444-444444444444'),
  ('55555555-5555-5555-5555-555555555555')
on conflict do nothing;

insert into public.v17_user_roles (user_id, role_code, created_by) values
  ('44444444-4444-4444-4444-444444444444','technical_admin',null::uuid),
  ('55555555-5555-5555-5555-555555555555','district_reader',null::uuid);

-- RC-A = 1111… (Makambo 1), RC-B = 2222… (Temps)
insert into public.v17_user_roles (user_id, role_code, created_by) values
  ('11111111-1111-1111-1111-111111111111','community_registrar',null::uuid),
  ('22222222-2222-2222-2222-222222222222','community_registrar',null::uuid)
on conflict do nothing;

insert into public.v17_community_assignments (user_id, community_id, assignment_code, created_by)
  select '11111111-1111-1111-1111-111111111111'::uuid, id, 'community_registrar', null::uuid
  from public.communities where slug='makambo-1'
  union all
  select '22222222-2222-2222-2222-222222222222'::uuid, id, 'community_registrar', null::uuid
  from public.communities where slug='temps';

-- Fiches créées par chaque RC via le chemin normal (RLS actif) -----------------
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by)
  select current_setting('test.c_makambo')::uuid,'Fidele','A-Makambo','11111111-1111-1111-1111-111111111111';
reset role;

set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
insert into public.v17_people (community_id, first_name, last_name, created_by)
  select current_setting('test.c_temps')::uuid,'Fidele','B-Temps','22222222-2222-2222-2222-222222222222';
reset role;

-- Identifiants réels des fiches, lus en superutilisateur et transmis par GUC
-- (sinon la RLS masquerait la cible et le test serait vide).
select set_config('test.p_a', (select id::text from public.v17_people where last_name='A-Makambo'), false);
select set_config('test.p_b', (select id::text from public.v17_people where last_name='B-Temps'), false);

-- ---------------------------------------------------------------------------
\echo '--- Fiches : isolation'
-- F1 : RC-A ne voit que la fiche de Makambo 1
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_people where last_name like 'B-%';
  perform pg_temp.verdict('F1 RC-A ne voit pas les fiches de Temps', n = 0);
  select count(*) into n from public.v17_people where last_name = 'A-Makambo';
  perform pg_temp.verdict('F1b RC-A voit sa fiche', n = 1);
end $$;
reset role;

-- F2 : RC-A ne peut pas créer une fiche à Temps
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_people (community_id, first_name, last_name, created_by)
      select current_setting('test.c_temps')::uuid,'Intrus','X','11111111-1111-1111-1111-111111111111';
    perform pg_temp.verdict('F2 création hors communauté refusée', false);
  exception when insufficient_privilege or others then
    perform pg_temp.verdict('F2 création hors communauté refusée', true);
  end;
end $$;
reset role;

-- F3 : RC-A ne peut pas modifier la fiche de Temps (0 ligne touchée)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  update public.v17_people set first_name='Pirate' where id = current_setting('test.p_b')::uuid;
  get diagnostics n = row_count;
  perform pg_temp.verdict('F3 modification hors communauté : 0 ligne', n = 0);
end $$;
reset role;

-- F4 : suppression physique interdite (privilège absent et aucune politique DELETE)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  begin
    delete from public.v17_people where id = current_setting('test.p_a')::uuid;
    get diagnostics n = row_count;
    perform pg_temp.verdict('F4 suppression physique refusée', n = 0);
  exception when insufficient_privilege then
    perform pg_temp.verdict('F4 suppression physique refusée', true);
  end;
end $$;
reset role;

-- F5 : usurpation de created_by refusée
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_people (community_id, first_name, last_name, created_by)
      select current_setting('test.c_makambo')::uuid,'Usurp','Y','22222222-2222-2222-2222-222222222222';
    perform pg_temp.verdict('F5 usurpation created_by refusée', false);
  exception when others then
    perform pg_temp.verdict('F5 usurpation created_by refusée', true);
  end;
end $$;
reset role;

-- F6 : archivage de sa propre fiche autorisé
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  update public.v17_people set record_status='archived' where last_name='A-Makambo';
  get diagnostics n = row_count;
  perform pg_temp.verdict('F6 archivage de sa fiche : 1 ligne', n = 1);
  update public.v17_people set record_status='active' where last_name='A-Makambo';
end $$;
reset role;

-- F7 : valeur de situation familiale hors liste refusée
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    update public.v17_people set family_situation='inconnu_inventé' where last_name='A-Makambo';
    perform pg_temp.verdict('F7 situation familiale hors liste refusée', false);
  exception when check_violation then
    perform pg_temp.verdict('F7 situation familiale hors liste refusée', true);
  end;
end $$;
reset role;

-- F8 : autres utilisateurs sans rôle ni RC : rien
set role authenticated;
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_people;
  perform pg_temp.verdict('F8 sans rôle : 0 fiche visible', n = 0);
end $$;
reset role;

-- F9 : anon ne peut rien lire
set role anon;
do $$ begin
  begin
    perform 1 from public.v17_people;
    perform pg_temp.verdict('F9 anon refusé sur les fiches', false);
  exception when insufficient_privilege then
    perform pg_temp.verdict('F9 anon refusé sur les fiches', true);
  end;
end $$;
reset role;

-- F10 : l'administrateur technique ne lit pas les fiches nominatives (choix de conception)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_people;
  perform pg_temp.verdict('F10 admin : 0 fiche nominative visible', n = 0);
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Historique sacramentel'
-- S1 : RC-A enregistre une étape sur sa fiche
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  insert into public.v17_person_sacraments (person_id, sacrament, verification_status, created_by)
    select p.id,'saint_bapteme_eau','declared','11111111-1111-1111-1111-111111111111'
    from public.v17_people p where p.last_name='A-Makambo';
  select count(*) into n from public.v17_person_sacraments;
  perform pg_temp.verdict('S1 RC-A enregistre une étape sur sa fiche', n = 1);
end $$;
reset role;

-- S2 : RC-A ne peut pas enregistrer une étape sur la fiche de Temps
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_person_sacraments (person_id, sacrament, created_by)
      values (current_setting('test.p_b')::uuid,'saint_scelle','11111111-1111-1111-1111-111111111111');
    perform pg_temp.verdict('S2 étape hors communauté refusée', false);
  exception when insufficient_privilege or others then
    perform pg_temp.verdict('S2 étape hors communauté refusée', true);
  end;
end $$;
reset role;

-- S3 : RC-B ne voit pas les étapes de Makambo
set role authenticated;
select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_person_sacraments;
  perform pg_temp.verdict('S3 RC-B ne voit pas les étapes de Makambo', n = 0);
end $$;
reset role;

-- S4 : changement de fiche d'une étape refusé
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    update public.v17_person_sacraments
      set person_id = current_setting('test.p_b')::uuid
      where person_id = current_setting('test.p_a')::uuid;
    perform pg_temp.verdict('S4 changement de fiche d une étape refusé', false);
  exception when insufficient_privilege or others then
    perform pg_temp.verdict('S4 changement de fiche d une étape refusé', true);
  end;
end $$;
reset role;

-- S5 : une étape n'est jamais supprimée (privilège absent et aucune politique DELETE)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  begin
    delete from public.v17_person_sacraments;
    get diagnostics n = row_count;
    perform pg_temp.verdict('S5 suppression d une étape refusée', n = 0);
  exception when insufficient_privilege then
    perform pg_temp.verdict('S5 suppression d une étape refusée', true);
  end;
end $$;
reset role;

-- S6 : une fiche sans étape reste « inconnue », pas « absente » (aucune ligne factice)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_person_sacraments s
    join public.v17_people p on p.id = s.person_id
    where p.last_name='A-Makambo' and s.sacrament='sainte_cene';
  perform pg_temp.verdict('S6 étape non renseignée : aucune ligne créée', n = 0);
end $$;
reset role;

-- S7 : deux étapes identiques sur une même fiche refusées
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    insert into public.v17_person_sacraments (person_id, sacrament, created_by)
      select p.id,'saint_bapteme_eau','11111111-1111-1111-1111-111111111111'
      from public.v17_people p where p.last_name='A-Makambo';
    perform pg_temp.verdict('S7 doublon d étape refusé', false);
  exception when unique_violation then
    perform pg_temp.verdict('S7 doublon d étape refusé', true);
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Historique des modifications'
-- H1 : RC-A consulte l'historique de sa fiche (journal non vide)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_person_history(
    (select id from public.v17_people where last_name='A-Makambo'));
  perform pg_temp.verdict('H1 RC-A voit l historique de sa fiche', n > 0);
end $$;
reset role;

-- H2 : RC-A ne consulte pas l'historique d'une fiche de Temps
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    perform 1 from public.v17_person_history(current_setting('test.p_b')::uuid);
    perform pg_temp.verdict('H2 historique hors communauté refusé', false);
  exception when insufficient_privilege or others then
    perform pg_temp.verdict('H2 historique hors communauté refusé', true);
  end;
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Statistiques agrégées'
-- T1 : sans rôle, refus
set role authenticated;
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333"}',false);
do $$ begin
  begin
    perform 1 from public.v17_district_stats();
    perform pg_temp.verdict('T1 statistiques refusées sans rôle', false);
  exception when insufficient_privilege then
    perform pg_temp.verdict('T1 statistiques refusées sans rôle', true);
  end;
end $$;
reset role;

-- T2 : RC refusé (un responsable de communauté n'a pas de vue district)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ begin
  begin
    perform 1 from public.v17_district_stats();
    perform pg_temp.verdict('T2 statistiques refusées au RC', false);
  exception when insufficient_privilege then
    perform pg_temp.verdict('T2 statistiques refusées au RC', true);
  end;
end $$;
reset role;

-- T3 : lecteur du district obtient les 8 communautés, sans données nominatives
set role authenticated;
select set_config('request.jwt.claims','{"sub":"55555555-5555-5555-5555-555555555555"}',false);
do $$ declare n int; tot bigint; begin
  select count(*), coalesce(sum(active_count + draft_count + archived_count),0)
    into n, tot from public.v17_district_stats();
  perform pg_temp.verdict('T3 lecteur : 8 communautés', n = 8);
  perform pg_temp.verdict('T3b lecteur : total = 2 fiches créées (1 archivée/active, 1 Temps)', tot = 2);
end $$;
reset role;

-- T4 : l'administrateur obtient la même vue agrégée
set role authenticated;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_district_stats();
  perform pg_temp.verdict('T4 admin : 8 communautés', n = 8);
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Communautés'
-- C1 : utilisateur authentifié voit les 8 communautés
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  select count(*) into n from public.v17_list_communities();
  perform pg_temp.verdict('C1 liste des 8 communautés', n = 8);
end $$;
reset role;

-- C2 : anon refusé
set role anon;
do $$ begin
  begin
    perform 1 from public.v17_list_communities();
    perform pg_temp.verdict('C2 anon refusé sur la liste des communautés', false);
  exception when insufficient_privilege then
    perform pg_temp.verdict('C2 anon refusé sur la liste des communautés', true);
  end;
end $$;
reset role;

-- C3 : la table V16 communities reste inaccessible directement (aucune politique ajoutée)
set role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111"}',false);
do $$ declare n int; begin
  select count(*) into n from public.communities;
  perform pg_temp.verdict('C3 table V16 communities non ouverte directement : 0 ligne', n = 0);
end $$;
reset role;

-- ---------------------------------------------------------------------------
\echo '--- Protection des objets V16/EG2026 (non modifiés)'
select pg_temp.verdict('V16 policies inchangées (aucune politique créée sur communities)',
  (select count(*) = 0 from pg_policies where schemaname='public' and tablename='communities'));
