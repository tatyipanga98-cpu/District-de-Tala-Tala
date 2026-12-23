-- V17 / cohabitation Supabase Free
-- PROPOSITION DE MIGRATION — NE PAS EXECUTER SUR LA BASE ACTIVE.
-- A tester d'abord sur une instance locale Supabase restauree depuis un snapshot.
-- Ne modifie aucune table V16/EG2026. Les objets créés portent v17_.
-- L'activation de ce socle ne vaut pas validation des rôles métier.

begin;

-- Précondition explicite : le référentiel V16 existe et les huit communautés
-- sont déjà présentes. Cette vérification ne lit ni ne modifie leurs données.
do $$
begin
  if to_regclass('public.communities') is null then
    raise exception 'Précondition V17: public.communities absente';
  end if;
end $$;

create table public.v17_user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  role_code text not null check (role_code in (
    'community_registrar',
    'district_reader',
    'commission_reporter',
    'technical_admin'
  )),
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete restrict,
  constraint v17_user_roles_validity check (valid_until is null or valid_until > valid_from)
);

create index v17_user_roles_user_active_idx
  on public.v17_user_roles(user_id, role_code)
  where active = true;

create table public.v17_community_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  community_id uuid not null references public.communities(id) on delete restrict,
  assignment_code text not null check (assignment_code in ('community_registrar')),
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete restrict,
  constraint v17_assignments_validity check (valid_until is null or valid_until > valid_from)
);

create index v17_assignments_user_community_idx
  on public.v17_community_assignments(user_id, community_id)
  where active = true;

create table public.v17_people (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete restrict,
  first_name text not null check (length(trim(first_name)) between 1 and 100),
  last_name text not null check (length(trim(last_name)) between 1 and 100),
  preferred_name text,
  birth_date date,
  record_status text not null default 'draft'
    check (record_status in ('draft','active','archived')),
  verification_status text not null default 'to_confirm'
    check (verification_status in ('declared','partially_verified','verified','to_confirm')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index v17_people_community_status_idx
  on public.v17_people(community_id, record_status);

alter table public.v17_user_roles enable row level security;
alter table public.v17_community_assignments enable row level security;
alter table public.v17_people enable row level security;

-- Lecture des seules attributions propres : elles ne sont pas auto-attribuables.
create policy v17_user_roles_read_self
  on public.v17_user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy v17_assignments_read_self
  on public.v17_community_assignments for select to authenticated
  using (user_id = (select auth.uid()));

-- V17 people: seules les personnes avec un mandat communautaire actif
-- community_registrar peuvent lire/insérer/modifier les dossiers de cette communauté.
create policy v17_people_read_assigned_community
  on public.v17_people for select to authenticated
  using (
    exists (
      select 1
      from public.v17_community_assignments a
      where a.user_id = (select auth.uid())
        and a.community_id = v17_people.community_id
        and a.assignment_code = 'community_registrar'
        and a.active = true
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1
      from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active = true
        and r.valid_from <= now()
        and (r.valid_until is null or r.valid_until > now())
    )
  );

create policy v17_people_insert_assigned_community
  on public.v17_people for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.v17_community_assignments a
      where a.user_id = (select auth.uid())
        and a.community_id = v17_people.community_id
        and a.assignment_code = 'community_registrar'
        and a.active = true
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active = true
        and r.valid_from <= now()
        and (r.valid_until is null or r.valid_until > now())
    )
  );

create policy v17_people_update_assigned_community
  on public.v17_people for update to authenticated
  using (
    exists (
      select 1 from public.v17_community_assignments a
      where a.user_id = (select auth.uid())
        and a.community_id = v17_people.community_id
        and a.assignment_code = 'community_registrar'
        and a.active = true
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active = true
        and r.valid_from <= now()
        and (r.valid_until is null or r.valid_until > now())
    )
  )
  with check (
    updated_by = (select auth.uid())
    and exists (
      select 1 from public.v17_community_assignments a
      where a.user_id = (select auth.uid())
        and a.community_id = v17_people.community_id
        and a.assignment_code = 'community_registrar'
        and a.active = true
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active = true
        and r.valid_from <= now()
        and (r.valid_until is null or r.valid_until > now())
    )
  );

-- Aucun DELETE applicatif. Archivage explicite uniquement.
-- Pas de policy d'écriture pour v17_user_roles / v17_community_assignments :
-- attribution par canal administratif de confiance après validation nominative.

revoke all on public.v17_user_roles from anon, authenticated;
revoke all on public.v17_community_assignments from anon, authenticated;
revoke all on public.v17_people from anon, authenticated;

grant select on public.v17_user_roles to authenticated;
grant select on public.v17_community_assignments to authenticated;
grant select, insert, update on public.v17_people to authenticated;

commit;

-- À compléter avant activation :
-- 1. Trigger v17_people.updated_at (fonction dédiée, search_path maîtrisé).
-- 2. Audit append-only des insert/update.
-- 3. Vérification des privilèges Data API du projet.
-- 4. Tests REST/RLS avec comptes fictifs de deux communautés.
-- 5. Bucket privé v17-private-files et policies Storage testées.
-- 6. Contrôle des droits de l'éditeur/admin et de l'attribution des rôles.
-- IMPORTANT : le SQL ci-dessus n'est pas un script de production prêt à lancer.
