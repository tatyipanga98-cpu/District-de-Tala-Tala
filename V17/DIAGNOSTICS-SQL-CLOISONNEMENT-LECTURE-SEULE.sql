-- V17 — Diagnostics de cloisonnement EG2026 / Tala-Tala
-- Fichier de travail NON-MIGRATION : lecture seule, à exécuter en préproduction.
-- Ne contient aucun CREATE / ALTER / GRANT / REVOKE / INSERT / UPDATE / DELETE.
-- Projet audité : kpdyowuhxekajsbnormp
--
-- IMPORTANT :
-- 1) Ne pas exécuter ces diagnostics comme preuve finale avec le rôle postgres seul.
-- 2) Les tests d'accès doivent ensuite être rejoués avec de vrais JWT de comptes
--    fictifs et via REST/RPC, sur une base de préproduction.
-- 3) Ne pas ajouter de nouvelles politiques à public avant d'avoir cartographié
--    toutes les politiques permissives et restrictives de la table concernée.

-- A. Chevauchement des identités Auth entre les deux applications.
select count(*) as shared_auth_user_ids
from public.profiles p
join public.eg26_profiles e on e.id = p.id;

-- A2. Comptage des rôles par application (aucune donnée nominative).
select 'TALA_TALA' as application, role, count(*) as profile_count
from public.profiles
group by role
union all
select 'EG2026' as application, role, count(*) as profile_count
from public.eg26_profiles
group by role
order by application, role;

-- B. Inventaire des politiques actives dans les deux schémas applicatifs.
-- Examiner ensemble les politiques permissives (OR) et restrictives (AND).
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'private', 'storage')
order by schemaname, tablename, cmd, policyname;

-- C. Privilèges des tables applicatives publiques.
select n.nspname as schema_name,
       c.relname as table_name,
       has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
       has_table_privilege('authenticated', c.oid, 'SELECT') as authenticated_select,
       has_table_privilege('authenticated', c.oid, 'INSERT') as authenticated_insert,
       has_table_privilege('authenticated', c.oid, 'UPDATE') as authenticated_update,
       has_table_privilege('authenticated', c.oid, 'DELETE') as authenticated_delete
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p', 'v', 'm')
order by c.relname;

-- D. Fonctions SECURITY DEFINER : ACL, search_path et définition.
select n.nspname as schema_name,
       p.oid::regprocedure as function_signature,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       coalesce(p.proacl::text, 'DEFAULT') as acl,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute,
       pg_get_functiondef(p.oid) as function_definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public', 'private')
  and p.prosecdef
order by n.nspname, p.proname;

-- E. Vues et options de sécurité.
select n.nspname as schema_name,
       c.relname as view_name,
       c.reloptions,
       pg_get_userbyid(c.relowner) as owner,
       pg_get_viewdef(c.oid, true) as definition
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'private')
  and c.relkind = 'v'
order by n.nspname, c.relname;

-- F. Buckets et politiques Storage.
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by id;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage'
order by tablename, policyname;

-- G. Rôles pouvant utiliser les schémas applicatifs.
select n.nspname as schema_name,
       r.rolname as role_name,
       has_schema_privilege(r.oid, n.oid, 'USAGE') as can_use,
       has_schema_privilege(r.oid, n.oid, 'CREATE') as can_create
from pg_namespace n
cross join pg_roles r
where n.nspname in ('public', 'private')
  and r.rolname in ('anon', 'authenticated', 'service_role')
order by n.nspname, r.rolname;

-- H. Vérification manuelle indispensable :
-- Dashboard > Integrations > Data API > Exposed schemas.
-- La configuration effective n'a pas pu être confirmée depuis le GUC
-- pgrst.db_schemas (non exposé par la requête de diagnostic).

-- I. Plan des tests HTTP/RLS à exécuter en préproduction (pas dans ce fichier) :
-- ISO-01 EG26 admin -> SELECT direct / REST / RPC sur chaque table Tala-Tala : refus.
-- ISO-02 EG26 standard -> SELECT direct / REST / RPC sur chaque table Tala-Tala : refus.
-- ISO-03 Tala-Tala admin -> SELECT direct / REST / RPC sur chaque table EG2026 : refus.
-- ISO-04 EG26 user -> fonctions SECURITY DEFINER Tala-Tala : aucun résultat/effet.
-- ISO-05 Tala-Tala user -> fonctions SECURITY DEFINER EG2026 : aucun résultat/effet.
-- ISO-06 Compte double profil -> comportement explicitement approuvé et documenté.
