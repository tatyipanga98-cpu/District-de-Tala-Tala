-- V17 access and faithful-history foundation reconciliation.
-- Additive and idempotent: brings the tracked migrations in line with the
-- V17 schema already provisioned in the shared Supabase project.
begin;

alter table public.v17_people
  add column if not exists phone text,
  add column if not exists arrival_date date,
  add column if not exists family_situation text;

create table if not exists public.v17_person_sacraments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.v17_people(id) on delete restrict,
  sacrament text not null check (length(trim(sacrament)) between 2 and 80),
  event_date date,
  verification_status text not null default 'to_confirm'
    check (verification_status in ('declared','partially_verified','verified','to_confirm')),
  note text,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists v17_person_sacraments_person_idx
  on public.v17_person_sacraments(person_id,event_date desc);

create or replace function public.v17_is_admin()
returns boolean
language sql stable
set search_path=''
as $$
  select exists (
    select 1 from public.v17_user_roles r
    where r.user_id=(select auth.uid()) and r.role_code='technical_admin'
      and r.active and r.valid_from<=now()
      and (r.valid_until is null or r.valid_until>now())
  );
$$;

create or replace function public.v17_can_manage_community(p_community uuid)
returns boolean
language sql stable
set search_path=''
as $$
  select exists (
    select 1 from public.v17_community_assignments a
    where a.user_id=(select auth.uid()) and a.community_id=p_community
      and a.assignment_code='community_registrar' and a.active
      and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  ) and exists (
    select 1 from public.v17_user_roles r
    where r.user_id=(select auth.uid()) and r.role_code='community_registrar'
      and r.active and r.valid_from<=now()
      and (r.valid_until is null or r.valid_until>now())
  );
$$;
revoke all on function public.v17_is_admin() from public,anon;
revoke all on function public.v17_can_manage_community(uuid) from public,anon;
grant execute on function public.v17_is_admin() to authenticated;
grant execute on function public.v17_can_manage_community(uuid) to authenticated;

create or replace function public.v17_list_communities()
returns table(id uuid,name text)
language sql stable security definer set search_path=''
as $$
  select c.id,c.name from public.communities c
  where (select auth.uid()) is not null order by c.name;
$$;
revoke all on function public.v17_list_communities() from public,anon;
grant execute on function public.v17_list_communities() to authenticated;

create or replace function public.v17_district_stats()
returns table(
  community_id uuid,community_name text,active_count bigint,
  draft_count bigint,archived_count bigint,baptised_count bigint
)
language plpgsql stable security definer set search_path=''
as $$
begin
  if auth.uid() is null then raise exception 'V17 authenticated actor required' using errcode='42501'; end if;
  if not (public.v17_is_admin() or exists(select 1 from public.v17_user_roles r where r.user_id=(select auth.uid()) and r.role_code='district_reader' and r.active and r.valid_from<=now() and (r.valid_until is null or r.valid_until>now()))) then
    raise exception 'V17 district reader required' using errcode='42501';
  end if;
  return query
    select c.id,c.name,
      count(p.id) filter(where p.record_status='active'),
      count(p.id) filter(where p.record_status='draft'),
      count(p.id) filter(where p.record_status='archived'),
      count(p.id) filter(where exists(
        select 1 from public.v17_person_sacraments s
        where s.person_id=p.id and s.sacrament='saint_bapteme_eau'
      ))
    from public.communities c
    left join public.v17_people p on p.community_id=c.id
    group by c.id,c.name order by c.name;
end;
$$;
revoke all on function public.v17_district_stats() from public,anon;
grant execute on function public.v17_district_stats() to authenticated;

alter table public.v17_person_sacraments enable row level security;
alter table public.v17_person_sacraments force row level security;
drop policy if exists v17_sacraments_read_assigned on public.v17_person_sacraments;
create policy v17_sacraments_read_assigned on public.v17_person_sacraments
for select to authenticated using (
  public.v17_is_admin() or exists(
    select 1 from public.v17_people p
    where p.id=person_id and public.v17_can_manage_community(p.community_id)
  )
);
drop policy if exists v17_sacraments_insert_assigned on public.v17_person_sacraments;
create policy v17_sacraments_insert_assigned on public.v17_person_sacraments
for insert to authenticated with check (
  created_by=(select auth.uid()) and exists(
    select 1 from public.v17_people p
    where p.id=person_id and (public.v17_is_admin() or public.v17_can_manage_community(p.community_id))
  )
);
drop policy if exists v17_sacraments_update_assigned on public.v17_person_sacraments;
create policy v17_sacraments_update_assigned on public.v17_person_sacraments
for update to authenticated using (
  public.v17_is_admin() or exists(
    select 1 from public.v17_people p
    where p.id=person_id and public.v17_can_manage_community(p.community_id)
  )
) with check (
  updated_by=(select auth.uid()) and exists(
    select 1 from public.v17_people p
    where p.id=person_id and (public.v17_is_admin() or public.v17_can_manage_community(p.community_id))
  )
);

revoke all on public.v17_person_sacraments from public,anon,authenticated;
grant select,insert,update on public.v17_person_sacraments to authenticated;
grant all on public.v17_person_sacraments to service_role;

commit;
