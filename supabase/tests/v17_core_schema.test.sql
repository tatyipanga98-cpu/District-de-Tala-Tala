-- Structural checks for the V17 additive core. Run only against local Supabase.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

select has_table('public','v17_user_roles','V17 roles table exists');
select has_table('public','v17_community_assignments','V17 assignments table exists');
select has_table('public','v17_people','V17 people table exists');
select has_column('public','v17_people','community_id','Person record is community-scoped');
select has_column('public','v17_people','created_by','Creator is auditable');
select has_column('public','v17_people','updated_by','Updater is auditable');
select ok((select relrowsecurity from pg_class where oid='public.v17_user_roles'::regclass),'RLS enabled on V17 roles');
select ok((select relforcerowsecurity from pg_class where oid='public.v17_user_roles'::regclass),'RLS forced on V17 roles');
select ok((select relrowsecurity from pg_class where oid='public.v17_community_assignments'::regclass),'RLS enabled on V17 assignments');
select ok((select relrowsecurity from pg_class where oid='public.v17_people'::regclass),'RLS enabled on V17 people');
select ok(not has_table_privilege('anon','public.v17_people','select'),'anon cannot read V17 people');
select ok(not has_table_privilege('authenticated','public.v17_community_assignments','insert'),'users cannot self-assign V17 mandates');

select * from finish();
rollback;
