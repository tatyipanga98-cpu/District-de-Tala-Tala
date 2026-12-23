-- V17 additive core for the shared Supabase Free project.
-- Apply ONLY to a local/test database first. Do not apply to production yet.
-- Does not alter V16 or EG2026 tables, policies, functions, buckets or Auth settings.
begin;

do $$
begin
  if to_regclass('public.communities') is null then
    raise exception 'V17 requires the existing public.communities reference table';
  end if;
end $$;

create table public.v17_user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  role_code text not null check (role_code in (
    'community_registrar','district_reader','commission_reporter','technical_admin'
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
create unique index v17_user_roles_one_active_idx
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
create unique index v17_assignments_one_active_idx
  on public.v17_community_assignments(user_id, community_id, assignment_code)
  where active = true;

create table public.v17_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('role_granted','role_revoked')),
  target_user_id uuid not null references auth.users(id) on delete restrict,
  role_code text not null,
  community_id uuid references public.communities(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index v17_audit_log_created_at_idx on public.v17_audit_log(created_at desc);
alter table public.v17_audit_log enable row level security;
alter table public.v17_audit_log force row level security;
revoke all on public.v17_audit_log from public, anon, authenticated;
grant all on public.v17_audit_log to service_role;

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
create index v17_people_name_idx
  on public.v17_people(last_name, first_name);

-- Guard immutable identity/scope fields and stamp the authenticated actor.
create function public.v17_guard_people_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or new.created_by is distinct from auth.uid() then
      raise exception 'V17 actor mismatch' using errcode = '42501';
    end if;
    new.updated_by := auth.uid();
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  if new.id is distinct from old.id
     or new.community_id is distinct from old.community_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'V17 identity and community scope are immutable' using errcode = '42501';
  end if;
  if auth.uid() is null then
    raise exception 'V17 authenticated actor required' using errcode = '42501';
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.v17_guard_people_write() from public, anon, authenticated;
create trigger v17_people_guard_write
before insert or update on public.v17_people
for each row execute function public.v17_guard_people_write();

alter table public.v17_user_roles enable row level security;
alter table public.v17_user_roles force row level security;
alter table public.v17_community_assignments enable row level security;
alter table public.v17_community_assignments force row level security;
alter table public.v17_people enable row level security;
alter table public.v17_people force row level security;

create policy v17_user_roles_read_self
  on public.v17_user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy v17_assignments_read_self
  on public.v17_community_assignments for select to authenticated
  using (user_id = (select auth.uid()));

create policy v17_people_read_assigned_community
  on public.v17_people for select to authenticated
  using (
    exists (
      select 1 from public.v17_community_assignments a
      where a.user_id = (select auth.uid())
        and a.community_id = v17_people.community_id
        and a.assignment_code = 'community_registrar'
        and a.active
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active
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
        and a.active
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active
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
        and a.active
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active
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
        and a.active
        and a.valid_from <= now()
        and (a.valid_until is null or a.valid_until > now())
    )
    and exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'community_registrar'
        and r.active
        and r.valid_from <= now()
        and (r.valid_until is null or r.valid_until > now())
    )
  );

revoke all on public.v17_user_roles from public, anon, authenticated;
revoke all on public.v17_community_assignments from public, anon, authenticated;
revoke all on public.v17_people from public, anon, authenticated;
grant select on public.v17_user_roles to authenticated;
grant select on public.v17_community_assignments to authenticated;
grant select, insert, update on public.v17_people to authenticated;
grant all on public.v17_user_roles, public.v17_community_assignments, public.v17_people to service_role;

commit;
