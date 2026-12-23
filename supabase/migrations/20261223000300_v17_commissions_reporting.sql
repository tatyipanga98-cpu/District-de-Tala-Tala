-- V17 commissions and reporting foundation. Additive and isolated from V16/EG2026.
begin;

create table public.v17_commissions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(trim(code)) between 2 and 40),
  name text not null check (length(trim(name)) between 2 and 120),
  description text,
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.v17_commission_assignments (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint v17_commission_assignment_validity check (valid_until is null or valid_until > valid_from)
);
create unique index v17_commission_assignment_one_active_idx
  on public.v17_commission_assignments(commission_id,user_id) where active=true;
create index v17_commission_assignment_user_idx
  on public.v17_commission_assignments(user_id,commission_id) where active=true;

create table public.v17_commission_reports (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 160),
  reporting_period_start date not null,
  reporting_period_end date not null,
  content text not null check (length(trim(content)) between 10 and 20000),
  status text not null default 'draft' check (status in ('draft','submitted','returned','validated')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  constraint v17_commission_report_period check (reporting_period_end >= reporting_period_start)
);
create index v17_commission_reports_commission_period_idx
  on public.v17_commission_reports(commission_id,reporting_period_start desc);
create index v17_commission_reports_author_idx
  on public.v17_commission_reports(created_by,created_at desc);

alter table public.v17_commissions enable row level security;
alter table public.v17_commissions force row level security;
alter table public.v17_commission_assignments enable row level security;
alter table public.v17_commission_assignments force row level security;
alter table public.v17_commission_reports enable row level security;
alter table public.v17_commission_reports force row level security;

create policy v17_commissions_read_assigned
  on public.v17_commissions for select to authenticated
  using (exists (
    select 1 from public.v17_commission_assignments a
    where a.commission_id=v17_commissions.id and a.user_id=(select auth.uid())
      and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  ));

create policy v17_commission_assignments_read_self
  on public.v17_commission_assignments for select to authenticated
  using (user_id=(select auth.uid()));

create policy v17_commission_reports_read_assigned
  on public.v17_commission_reports for select to authenticated
  using (exists (
    select 1 from public.v17_commission_assignments a
    where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
      and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  ));

create policy v17_commission_reports_insert_assigned
  on public.v17_commission_reports for insert to authenticated
  with check (
    created_by=(select auth.uid()) and status in ('draft','submitted')
    and exists (
      select 1 from public.v17_commission_assignments a
      where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
        and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
    )
  );

create policy v17_commission_reports_update_own_draft
  on public.v17_commission_reports for update to authenticated
  using (created_by=(select auth.uid()) and status in ('draft','returned'))
  with check (
    created_by=(select auth.uid()) and updated_by=(select auth.uid())
    and status in ('draft','submitted')
    and exists (
      select 1 from public.v17_commission_assignments a
      where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
        and a.active and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
    )
  );

create or replace function public.v17_guard_commission_report_write()
returns trigger language plpgsql set search_path=''
as $$
begin
  if auth.uid() is null then raise exception 'V17 authenticated actor required' using errcode='42501'; end if;
  if tg_op='INSERT' then
    if new.created_by is distinct from auth.uid() then raise exception 'V17 actor mismatch' using errcode='42501'; end if;
    new.updated_by:=auth.uid();
    if new.status='submitted' then new.submitted_at:=now(); end if;
    return new;
  end if;
  if new.id is distinct from old.id or new.commission_id is distinct from old.commission_id
     or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'V17 report identity is immutable' using errcode='42501';
  end if;
  if old.status not in ('draft','returned') then raise exception 'V17 submitted report is immutable' using errcode='42501'; end if;
  new.updated_by:=auth.uid(); new.updated_at:=now();
  if new.status='submitted' and old.status<>'submitted' then new.submitted_at:=now(); end if;
  return new;
end;
$$;
revoke all on function public.v17_guard_commission_report_write() from public,anon,authenticated;
create trigger v17_commission_reports_guard_write
before insert or update on public.v17_commission_reports
for each row execute function public.v17_guard_commission_report_write();

revoke all on public.v17_commissions,public.v17_commission_assignments,public.v17_commission_reports from public,anon,authenticated;
grant select on public.v17_commissions,public.v17_commission_assignments,public.v17_commission_reports to authenticated;
grant insert,update on public.v17_commission_reports to authenticated;
grant all on public.v17_commissions,public.v17_commission_assignments,public.v17_commission_reports to service_role;

commit;
