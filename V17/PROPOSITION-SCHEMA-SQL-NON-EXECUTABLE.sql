-- TALA-TALA V17 — socle SQL de conception
-- STATUT : BROUILLON NON EXECUTE. Ne pas appliquer sur le projet V16.
-- Cible : projet Supabase V17 isolé, après validation et tests.
-- Fail-closed : aucun GRANT aux rôles API, RLS activé sans policies permissives.
-- Pré-requis : le référentiel public.communities existe dans le projet cible.

begin;

create schema if not exists v17_private;
revoke all on schema v17_private from public, anon, authenticated;

create type v17_private.record_status as enum ('draft','active','archived','merged');
create type v17_private.verification_status as enum ('declared','partially_verified','verified','to_confirm','corrected');
create type v17_private.offering_status as enum ('draft','submitted','checked','validated','needs_correction','voided');
create type v17_private.currency_code as enum ('CDF','USD');

create table v17_private.faithful_people (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete restrict,
  first_name text not null check (length(trim(first_name)) between 1 and 100),
  last_name text not null check (length(trim(last_name)) between 1 and 100),
  preferred_name text,
  birth_date date,
  phone text,
  email text,
  address_text text,
  record_status v17_private.record_status not null default 'draft',
  verification_status v17_private.verification_status not null default 'to_confirm',
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint faithful_people_archived_consistency
    check ((record_status = 'archived') = (archived_at is not null))
);

create index faithful_people_community_idx on v17_private.faithful_people(community_id);
create index faithful_people_name_idx on v17_private.faithful_people(last_name, first_name);
create index faithful_people_status_idx on v17_private.faithful_people(record_status);

create table v17_private.families (
  id uuid primary key default gen_random_uuid(),
  display_label text,
  administrative_community_id uuid references public.communities(id) on delete restrict,
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table v17_private.family_relationships (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references v17_private.families(id) on delete restrict,
  person_id uuid not null references v17_private.faithful_people(id) on delete restrict,
  related_person_id uuid not null references v17_private.faithful_people(id) on delete restrict,
  relationship_type text not null check (
    relationship_type in ('parent_of','child_of','spouse_of','guardian_of','other_declared')
  ),
  verification_status v17_private.verification_status not null default 'declared',
  valid_from date,
  valid_to date,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint relationship_not_self check (person_id <> related_person_id),
  constraint relationship_dates_valid check (valid_to is null or valid_from is null or valid_to >= valid_from)
);

create index family_relationships_family_idx on v17_private.family_relationships(family_id);
create index family_relationships_person_idx on v17_private.family_relationships(person_id);
create index family_relationships_related_idx on v17_private.family_relationships(related_person_id);

create table v17_private.faithful_milestones (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references v17_private.faithful_people(id) on delete restrict,
  community_id uuid not null references public.communities(id) on delete restrict,
  milestone_type text not null check (
    milestone_type in ('community_arrival','community_transfer','water_baptism','holy_sealing','ministry','other')
  ),
  event_date date,
  verification_status v17_private.verification_status not null default 'to_confirm',
  source_reference text,
  recorded_by uuid references auth.users(id) on delete set null,
  verified_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index faithful_milestones_person_idx on v17_private.faithful_milestones(person_id);
create index faithful_milestones_community_idx on v17_private.faithful_milestones(community_id);

create table v17_private.offering_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  label text not null,
  valid_from date,
  valid_to date,
  is_active boolean not null default true,
  constraint offering_category_dates check (valid_to is null or valid_from is null or valid_to >= valid_from)
);

create table v17_private.offering_periods (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  starts_on date not null,
  ends_on date not null,
  status text not null default 'open' check (status in ('open','closed','archived')),
  created_by uuid references auth.users(id) on delete set null,
  validated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint offering_period_dates check (ends_on >= starts_on)
);

create table v17_private.offering_entries (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete restrict,
  period_id uuid not null references v17_private.offering_periods(id) on delete restrict,
  category_id uuid not null references v17_private.offering_categories(id) on delete restrict,
  amount numeric(14,2) not null check (amount >= 0),
  currency v17_private.currency_code not null,
  status v17_private.offering_status not null default 'draft',
  submitted_by uuid references auth.users(id) on delete set null,
  checked_by uuid references auth.users(id) on delete set null,
  validated_by uuid references auth.users(id) on delete set null,
  correction_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint offering_entry_validation_actor check (status <> 'validated' or validated_by is not null)
);

create index offering_entries_community_period_idx on v17_private.offering_entries(community_id, period_id);
create index offering_entries_status_idx on v17_private.offering_entries(status);

create table v17_private.district_appointments (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid references auth.users(id) on delete restrict,
  function_code text not null check (function_code in ('RD','SRD','CO','RC','COMMISSION_LEADER')),
  community_id uuid references public.communities(id) on delete restrict,
  commission_code text,
  valid_from date not null,
  valid_to date,
  appointment_reference text,
  status text not null default 'active' check (status in ('active','ended','revoked')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint appointment_dates check (valid_to is null or valid_to >= valid_from),
  constraint appointment_scope check (
    (function_code = 'RC' and community_id is not null)
    or (function_code = 'COMMISSION_LEADER' and commission_code is not null)
    or (function_code in ('RD','SRD','CO'))
  )
);

create index district_appointments_user_idx on v17_private.district_appointments(auth_user_id);
create index district_appointments_function_idx on v17_private.district_appointments(function_code, status);

create table v17_private.commission_reports (
  id uuid primary key default gen_random_uuid(),
  commission_code text not null,
  title text not null,
  report_body text not null,
  period_start date,
  period_end date,
  status text not null default 'draft' check (status in ('draft','submitted','received','archived')),
  submitted_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint commission_report_dates check (period_end is null or period_start is null or period_end >= period_start)
);

-- Domaine pastoral strictement séparé. Aucun contenu sensible dans les journaux.
create table v17_private.pastoral_cases (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references v17_private.faithful_people(id) on delete restrict,
  community_id uuid not null references public.communities(id) on delete restrict,
  case_type text not null,
  status text not null default 'open' check (status in ('open','closed','archived')),
  opened_by uuid not null references auth.users(id) on delete restrict,
  responsible_user_id uuid references auth.users(id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  constraint pastoral_case_dates check (closed_at is null or closed_at >= opened_at)
);

create table v17_private.pastoral_case_access (
  case_id uuid not null references v17_private.pastoral_cases(id) on delete restrict,
  auth_user_id uuid not null references auth.users(id) on delete restrict,
  granted_by uuid not null references auth.users(id) on delete restrict,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  reason text not null,
  primary key (case_id, auth_user_id, valid_from),
  constraint pastoral_access_dates check (valid_until is null or valid_until > valid_from)
);

create table v17_private.pastoral_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references v17_private.pastoral_cases(id) on delete restrict,
  author_id uuid not null references auth.users(id) on delete restrict,
  note_ciphertext bytea not null,
  created_at timestamptz not null default now(),
  amended_at timestamptz
);

create table v17_private.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  action_code text not null,
  resource_type text not null,
  resource_id uuid,
  outcome text not null check (outcome in ('success','denied','failure')),
  reason text,
  occurred_at timestamptz not null default now(),
  request_id text
);

create index audit_events_resource_idx on v17_private.audit_events(resource_type, resource_id);
create index audit_events_actor_time_idx on v17_private.audit_events(actor_id, occurred_at desc);

-- Toutes les tables sont fermées par défaut. Aucune policy n'est créée à ce stade.
do $$
declare t record;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'v17_private'
  loop
    execute format('alter table v17_private.%I enable row level security', t.tablename);
    execute format('alter table v17_private.%I force row level security', t.tablename);
    execute format('revoke all on table v17_private.%I from public, anon, authenticated', t.tablename);
  end loop;
end $$;

revoke all on all sequences in schema v17_private from public, anon, authenticated;
revoke all on all functions in schema v17_private from public, anon, authenticated;

commit;

-- IMPORTANT :
-- 1) Ce script n'est pas une migration Supabase et ne doit pas être exécuté tel quel.
-- 2) Les fonctions d'autorisation, policies RLS et GRANT seront ajoutés après validation
--    du projet cible, de la matrice d'accès et des identités RD/SRD/CO/RC.
-- 3) Vérifier les types et la présence de public.communities dans le projet isolé.
-- 4) Aucun accès familial implicite ; aucun accès pastoral implicite.
