-- V17 operational modules: families, activities, offerings, secretariat and archives.
-- Additive only. No V16/EG2026 tables or policies are modified.
begin;

-- Every commission report is formally addressed to the district authorities.
alter table public.v17_commission_reports
  add column if not exists recipient_codes text[] not null default array['RD','SRD','C.O']::text[];
alter table public.v17_commission_reports
  drop constraint if exists v17_commission_reports_recipient_codes_check;
alter table public.v17_commission_reports
  add constraint v17_commission_reports_recipient_codes_check
  check (recipient_codes <@ array['RD','SRD','C.O']::text[] and recipient_codes @> array['RD','SRD','C.O']::text[] and cardinality(recipient_codes)=3);

create or replace function public.v17_is_district_reader()
returns boolean
language sql stable
set search_path=''
as $$
  select exists (
    select 1 from public.v17_user_roles r
    where r.user_id=(select auth.uid())
      and r.role_code='district_reader'
      and r.active and r.valid_from<=now()
      and (r.valid_until is null or r.valid_until>now())
  );
$$;
revoke all on function public.v17_is_district_reader() from public, anon;
grant execute on function public.v17_is_district_reader() to authenticated;

create policy v17_commission_reports_read_district_authorities
  on public.v17_commission_reports for select to authenticated
  using (public.v17_is_admin() or (public.v17_is_district_reader() and status in ('submitted','returned','validated')));

create table public.v17_families (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete restrict,
  family_label text not null check (length(trim(family_label)) between 2 and 120),
  notes text,
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index v17_families_community_status_idx on public.v17_families(community_id,status);

create table public.v17_family_members (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.v17_families(id) on delete restrict,
  person_id uuid not null references public.v17_people(id) on delete restrict,
  relationship_code text not null check (relationship_code in ('parent','child','spouse','guardian','other')),
  relationship_note text,
  active boolean not null default true,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(family_id,person_id)
);
create index v17_family_members_person_idx on public.v17_family_members(person_id) where active=true;

create table public.v17_activities (
  id uuid primary key default gen_random_uuid(),
  community_id uuid references public.communities(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 160),
  activity_type text not null check (length(trim(activity_type)) between 2 and 80),
  description text,
  activity_date date not null,
  start_time time,
  end_time time,
  location text,
  status text not null default 'planned' check (status in ('planned','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_time is null or start_time is null or end_time>start_time)
);
create index v17_activities_date_idx on public.v17_activities(activity_date,status);
create index v17_activities_community_date_idx on public.v17_activities(community_id,activity_date);

create table public.v17_offerings (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete restrict,
  offering_date date not null,
  offering_type text not null check (length(trim(offering_type)) between 2 and 80),
  amount_cdf numeric(14,2) not null default 0 check (amount_cdf>=0),
  amount_usd numeric(14,2) not null default 0 check (amount_usd>=0),
  note text,
  status text not null default 'draft' check (status in ('draft','submitted','validated')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  check (amount_cdf>0 or amount_usd>0)
);
create index v17_offerings_community_date_idx on public.v17_offerings(community_id,offering_date desc);

create table public.v17_secretariat_records (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('incoming','outgoing')),
  reference_number text not null unique check (length(trim(reference_number)) between 2 and 80),
  correspondence_date date not null,
  correspondent text not null check (length(trim(correspondent)) between 2 and 160),
  subject text not null check (length(trim(subject)) between 3 and 240),
  category text not null check (length(trim(category)) between 2 and 80),
  status text not null default 'received' check (status in ('received','in_progress','answered','closed','archived')),
  summary text,
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index v17_secretariat_date_idx on public.v17_secretariat_records(correspondence_date desc,status);

create table public.v17_archive_documents (
  id uuid primary key default gen_random_uuid(),
  community_id uuid references public.communities(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 180),
  category text not null check (length(trim(category)) between 2 and 80),
  description text,
  file_name text not null check (length(trim(file_name)) between 1 and 255),
  content_type text not null check (content_type in ('application/pdf','image/png','image/jpeg','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')),
  byte_size bigint not null check (byte_size between 1 and 20971520),
  storage_path text not null unique,
  visibility text not null default 'community' check (visibility in ('community','district')),
  archived_at timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check ((visibility='district' and community_id is null) or (visibility='community' and community_id is not null))
);
create index v17_archive_documents_scope_idx on public.v17_archive_documents(community_id,category,created_at desc);

create table public.v17_records_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null references auth.users(id) on delete restrict,
  entity_type text not null,
  entity_id uuid not null,
  action text not null check (action in ('created','updated','archived','submitted','validated')),
  created_at timestamptz not null default now()
);
create index v17_records_audit_entity_idx on public.v17_records_audit(entity_type,entity_id,created_at desc);

create or replace function public.v17_stamp_actor()
returns trigger
language plpgsql
set search_path=''
as $$
begin
  if auth.uid() is null then raise exception 'V17 authenticated actor required' using errcode='42501'; end if;
  if tg_op='INSERT' then
    if new.created_by is distinct from auth.uid() then raise exception 'V17 actor mismatch' using errcode='42501'; end if;
    new.updated_by:=auth.uid();
    new.created_at:=now();
    new.updated_at:=now();
  else
    if new.id is distinct from old.id or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at then
      raise exception 'V17 record identity is immutable' using errcode='42501';
    end if;
    new.updated_by:=auth.uid();
    new.updated_at:=now();
  end if;
  return new;
end;
$$;
revoke all on function public.v17_stamp_actor() from public,anon,authenticated;

create or replace function public.v17_guard_family_member_scope()
returns trigger
language plpgsql
set search_path=''
as $$
declare v_family_community uuid; v_person_community uuid;
begin
  select community_id into v_family_community from public.v17_families where id=new.family_id;
  select community_id into v_person_community from public.v17_people where id=new.person_id;
  if v_family_community is null or v_person_community is null or v_family_community<>v_person_community then
    raise exception 'V17 family members must belong to the same community' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.v17_guard_family_member_scope() from public,anon,authenticated;

create or replace function public.v17_audit_operational_record()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare v_id uuid; v_action text;
begin
  v_id:=case when tg_op='DELETE' then old.id else new.id end;
  if tg_op='INSERT' then v_action:='created';
  elsif tg_table_name='v17_offerings' and new.status='submitted' and old.status<>'submitted' then v_action:='submitted';
  elsif tg_table_name='v17_offerings' and new.status='validated' and old.status<>'validated' then v_action:='validated';
  elsif tg_table_name='v17_archive_documents' and new.archived_at is not null and old.archived_at is null then v_action:='archived';
  elsif tg_table_name='v17_families' and new.status='archived' and old.status<>'archived' then v_action:='archived';
  else v_action:='updated';
  end if;
  insert into public.v17_records_audit(actor_id,entity_type,entity_id,action)
  values(auth.uid(),tg_table_name,v_id,v_action);
  return new;
end;
$$;
revoke all on function public.v17_audit_operational_record() from public,anon,authenticated;

create trigger v17_families_stamp before insert or update on public.v17_families for each row execute function public.v17_stamp_actor();
create trigger v17_family_members_stamp before insert or update on public.v17_family_members for each row execute function public.v17_stamp_actor();
create trigger v17_family_members_scope before insert or update on public.v17_family_members for each row execute function public.v17_guard_family_member_scope();
create trigger v17_activities_stamp before insert or update on public.v17_activities for each row execute function public.v17_stamp_actor();
create trigger v17_offerings_stamp before insert or update on public.v17_offerings for each row execute function public.v17_stamp_actor();
create trigger v17_secretariat_stamp before insert or update on public.v17_secretariat_records for each row execute function public.v17_stamp_actor();

create trigger v17_people_audit after insert or update on public.v17_people for each row execute function public.v17_audit_operational_record();
create trigger v17_person_sacraments_audit after insert or update on public.v17_person_sacraments for each row execute function public.v17_audit_operational_record();
create trigger v17_families_audit after insert or update on public.v17_families for each row execute function public.v17_audit_operational_record();
create trigger v17_family_members_audit after insert or update on public.v17_family_members for each row execute function public.v17_audit_operational_record();
create trigger v17_activities_audit after insert or update on public.v17_activities for each row execute function public.v17_audit_operational_record();
create trigger v17_offerings_audit after insert or update on public.v17_offerings for each row execute function public.v17_audit_operational_record();
create trigger v17_secretariat_audit after insert or update on public.v17_secretariat_records for each row execute function public.v17_audit_operational_record();
create trigger v17_archive_audit after insert or update on public.v17_archive_documents for each row execute function public.v17_audit_operational_record();

alter table public.v17_families enable row level security;
alter table public.v17_families force row level security;
alter table public.v17_family_members enable row level security;
alter table public.v17_family_members force row level security;
alter table public.v17_activities enable row level security;
alter table public.v17_activities force row level security;
alter table public.v17_offerings enable row level security;
alter table public.v17_offerings force row level security;
alter table public.v17_secretariat_records enable row level security;
alter table public.v17_secretariat_records force row level security;
alter table public.v17_archive_documents enable row level security;
alter table public.v17_archive_documents force row level security;
alter table public.v17_records_audit enable row level security;
alter table public.v17_records_audit force row level security;

-- Technical administrators have full V17 directory and sacrament access.
create policy v17_people_admin_read_all on public.v17_people for select to authenticated
using (public.v17_is_admin());
create policy v17_people_admin_insert_all on public.v17_people for insert to authenticated
with check (public.v17_is_admin() and created_by=(select auth.uid()));
create policy v17_people_admin_update_all on public.v17_people for update to authenticated
using (public.v17_is_admin()) with check (public.v17_is_admin() and updated_by=(select auth.uid()));

create policy v17_sacraments_admin_read_all on public.v17_person_sacraments for select to authenticated
using (public.v17_is_admin());
create policy v17_sacraments_admin_insert_all on public.v17_person_sacraments for insert to authenticated
with check (public.v17_is_admin() and created_by=(select auth.uid()));
create policy v17_sacraments_admin_update_all on public.v17_person_sacraments for update to authenticated
using (public.v17_is_admin()) with check (public.v17_is_admin() and updated_by=(select auth.uid()));

create policy v17_families_read_scope on public.v17_families for select to authenticated
using (public.v17_is_admin() or public.v17_can_manage_community(community_id));
create policy v17_families_insert_scope on public.v17_families for insert to authenticated
with check (created_by=(select auth.uid()) and (public.v17_is_admin() or public.v17_can_manage_community(community_id)));
create policy v17_families_update_scope on public.v17_families for update to authenticated
using (public.v17_is_admin() or public.v17_can_manage_community(community_id))
with check (public.v17_is_admin() or public.v17_can_manage_community(community_id));

create policy v17_family_members_read_scope on public.v17_family_members for select to authenticated
using (public.v17_is_admin() or exists(select 1 from public.v17_families f where f.id=family_id and public.v17_can_manage_community(f.community_id)));
create policy v17_family_members_insert_scope on public.v17_family_members for insert to authenticated
with check (
  created_by=(select auth.uid()) and
  exists(select 1 from public.v17_families f join public.v17_people p on p.id=person_id
    where f.id=family_id and f.community_id=p.community_id
      and (public.v17_is_admin() or public.v17_can_manage_community(f.community_id)))
);
create policy v17_family_members_update_scope on public.v17_family_members for update to authenticated
using (public.v17_is_admin() or exists(select 1 from public.v17_families f where f.id=family_id and public.v17_can_manage_community(f.community_id)))
with check (
  exists(select 1 from public.v17_families f join public.v17_people p on p.id=person_id
    where f.id=family_id and f.community_id=p.community_id
      and (public.v17_is_admin() or public.v17_can_manage_community(f.community_id)))
);

create policy v17_activities_read_scope on public.v17_activities for select to authenticated
using (
  public.v17_is_admin() or public.v17_is_district_reader()
  or (community_id is not null and public.v17_can_manage_community(community_id))
);
create policy v17_activities_insert_scope on public.v17_activities for insert to authenticated
with check (created_by=(select auth.uid()) and (public.v17_is_admin() or (community_id is not null and public.v17_can_manage_community(community_id))));
create policy v17_activities_update_scope on public.v17_activities for update to authenticated
using (public.v17_is_admin() or (community_id is not null and public.v17_can_manage_community(community_id)))
with check (public.v17_is_admin() or (community_id is not null and public.v17_can_manage_community(community_id)));

create policy v17_offerings_read_scope on public.v17_offerings for select to authenticated
using (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_can_manage_community(community_id));
create policy v17_offerings_insert_scope on public.v17_offerings for insert to authenticated
with check (
  created_by=(select auth.uid()) and
  (public.v17_is_admin() or public.v17_can_manage_community(community_id))
  and (public.v17_is_admin() or status in ('draft','submitted'))
);
create policy v17_offerings_update_scope on public.v17_offerings for update to authenticated
using (public.v17_is_admin() or public.v17_can_manage_community(community_id))
with check ((public.v17_is_admin() or public.v17_can_manage_community(community_id))
  and (public.v17_is_admin() or status in ('draft','submitted')));

create policy v17_secretariat_read_admin on public.v17_secretariat_records for select to authenticated
using (public.v17_is_admin());
create policy v17_secretariat_insert_admin on public.v17_secretariat_records for insert to authenticated
with check (public.v17_is_admin() and created_by=(select auth.uid()));
create policy v17_secretariat_update_admin on public.v17_secretariat_records for update to authenticated
using (public.v17_is_admin()) with check (public.v17_is_admin());

create policy v17_archive_read_scope on public.v17_archive_documents for select to authenticated
using (
  public.v17_is_admin()
  or (visibility='district' and public.v17_is_district_reader())
  or (visibility='community' and community_id is not null and public.v17_can_manage_community(community_id))
);
create policy v17_archive_insert_scope on public.v17_archive_documents for insert to authenticated
with check (
  created_by=(select auth.uid()) and
  ((visibility='district' and community_id is null and public.v17_is_admin())
   or (visibility='community' and community_id is not null and (public.v17_is_admin() or public.v17_can_manage_community(community_id))))
);
create policy v17_archive_update_admin on public.v17_archive_documents for update to authenticated
using (public.v17_is_admin()) with check (public.v17_is_admin());

create policy v17_records_audit_read_admin on public.v17_records_audit for select to authenticated
using (public.v17_is_admin());

create or replace function public.v17_person_history(p_person uuid)
returns table(action text, actor_id uuid, created_at timestamptz)
language plpgsql
stable
security definer
set search_path=''
as $history$
declare v_community uuid;
begin
  if auth.uid() is null then raise exception 'V17 authenticated actor required' using errcode='42501'; end if;
  select p.community_id into v_community from public.v17_people p where p.id=p_person;
  if v_community is null then raise exception 'V17 person not found' using errcode='P0002'; end if;
  if not (public.v17_can_manage_community(v_community) or public.v17_is_admin()) then
    raise exception 'V17 access denied' using errcode='42501';
  end if;
  return query
    select h.action,h.actor_id,h.created_at
    from (
      select a.action,a.actor_id,a.created_at
      from public.v17_records_audit a
      where a.entity_type='v17_people' and a.entity_id=p_person
      union all
      select l.action,l.actor_id,l.created_at
      from public.v17_audit_log l
      where l.target_id=p_person
    ) h
    order by h.created_at desc limit 200;
end;
$history$;
revoke all on function public.v17_person_history(uuid) from public,anon;
grant execute on function public.v17_person_history(uuid) to authenticated;

-- Organizational appointments are deliberately separate from technical permissions.
create table public.v17_organization_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  function_code text not null check (function_code in ('RD','SRD','CO','RC','commission_responsible')),
  community_id uuid references public.communities(id) on delete restrict,
  commission_id uuid references public.v17_commissions(id) on delete restrict,
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_until>valid_from),
  check (
    (function_code='RC' and community_id is not null and commission_id is null)
    or (function_code='commission_responsible' and community_id is null and commission_id is not null)
    or (function_code in ('RD','SRD','CO') and community_id is null and commission_id is null)
  )
);
create unique index v17_org_district_function_active_idx
  on public.v17_organization_assignments(function_code)
  where active=true and function_code in ('RD','SRD','CO');
create unique index v17_org_rc_community_active_idx
  on public.v17_organization_assignments(community_id)
  where active=true and function_code='RC';
create unique index v17_org_commission_lead_active_idx
  on public.v17_organization_assignments(commission_id)
  where active=true and function_code='commission_responsible';
create index v17_org_user_active_idx
  on public.v17_organization_assignments(user_id,function_code)
  where active=true;

alter table public.v17_organization_assignments enable row level security;
alter table public.v17_organization_assignments force row level security;
create policy v17_org_assignments_read_self on public.v17_organization_assignments
for select to authenticated using (user_id=(select auth.uid()) or public.v17_is_admin());
create policy v17_org_assignments_insert_admin on public.v17_organization_assignments
for insert to authenticated with check (public.v17_is_admin() and created_by=(select auth.uid()));
create policy v17_org_assignments_update_admin on public.v17_organization_assignments
for update to authenticated using (public.v17_is_admin()) with check (public.v17_is_admin());


revoke all on public.v17_families,public.v17_family_members,public.v17_activities,
  public.v17_offerings,public.v17_secretariat_records,public.v17_archive_documents,
  public.v17_records_audit from public,anon,authenticated;
grant select,insert,update on public.v17_families,public.v17_family_members,
  public.v17_activities,public.v17_offerings,public.v17_secretariat_records,
  public.v17_archive_documents to authenticated;
grant select on public.v17_records_audit to authenticated;
revoke all on public.v17_organization_assignments from public,anon,authenticated;
grant select,insert,update on public.v17_organization_assignments to authenticated;
grant all on public.v17_families,public.v17_family_members,public.v17_activities,
  public.v17_offerings,public.v17_secretariat_records,public.v17_archive_documents,
  public.v17_records_audit,public.v17_organization_assignments to service_role;
grant usage,select on sequence public.v17_records_audit_id_seq to service_role;

-- A private bucket is created only for V17. No existing bucket is changed.
do $$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    execute 'insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values (''v17-archives'',''v17-archives'',false,20971520,array[''application/pdf'',''image/png'',''image/jpeg'',''application/vnd.openxmlformats-officedocument.wordprocessingml.document'',''application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'']) on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types';
    execute 'drop policy if exists v17_archive_objects_read on storage.objects';
    execute 'create policy v17_archive_objects_read on storage.objects for select to authenticated using (bucket_id=''v17-archives'' and (public.v17_is_admin() or ((storage.foldername(name))[1]=''district'' and public.v17_is_district_reader()) or case when (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' then public.v17_can_manage_community(((storage.foldername(name))[1])::uuid) else false end))';
    execute 'drop policy if exists v17_archive_objects_insert on storage.objects';
    execute 'create policy v17_archive_objects_insert on storage.objects for insert to authenticated with check (bucket_id=''v17-archives'' and (public.v17_is_admin() or ((storage.foldername(name))[1]=''district'' and public.v17_is_district_authority()) or case when (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
    execute 'create policy v17_archive_objects_insert on storage.objects for insert to authenticated with check (bucket_id=''v17-archives'' and (public.v17_is_admin() or case when (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' then public.v17_can_manage_community(((storage.foldername(name))[1])::uuid) else false end))';
    execute 'drop policy if exists v17_archive_objects_update on storage.objects';
    execute 'create policy v17_archive_objects_update on storage.objects for update to authenticated using (bucket_id=''v17-archives'' and public.v17_is_admin()) with check (bucket_id=''v17-archives'' and public.v17_is_admin())';
  end if;
end $$;


-- Administrative and district-authority visibility for commission reporting.
drop policy if exists v17_commissions_read_admin on public.v17_commissions;
create policy v17_commissions_read_admin on public.v17_commissions
for select to authenticated using (public.v17_is_admin());
drop policy if exists v17_commissions_read_district on public.v17_commissions;
create policy v17_commissions_read_district on public.v17_commissions
for select to authenticated using (public.v17_is_district_reader());
drop policy if exists v17_commission_assignments_read_admin on public.v17_commission_assignments;
create policy v17_commission_assignments_read_admin on public.v17_commission_assignments
for select to authenticated using (public.v17_is_admin());

drop policy if exists v17_commissions_read_responsible on public.v17_commissions;
create policy v17_commissions_read_responsible on public.v17_commissions
for select to authenticated using (exists(
  select 1 from public.v17_organization_assignments a
  where a.commission_id=v17_commissions.id and a.user_id=(select auth.uid())
    and a.function_code='commission_responsible' and a.active
    and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
));
drop policy if exists v17_commission_reports_read_responsible on public.v17_commission_reports;
create policy v17_commission_reports_read_responsible on public.v17_commission_reports
for select to authenticated using (exists(
  select 1 from public.v17_organization_assignments a
  where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
    and a.function_code='commission_responsible' and a.active
    and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
));
drop policy if exists v17_commission_reports_insert_responsible on public.v17_commission_reports;
create policy v17_commission_reports_insert_responsible on public.v17_commission_reports
for insert to authenticated with check (
  created_by=(select auth.uid()) and status in ('draft','submitted') and exists(
    select 1 from public.v17_organization_assignments a
    where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
      and a.function_code='commission_responsible' and a.active
      and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  )
);
drop policy if exists v17_commission_reports_update_responsible_draft on public.v17_commission_reports;
create policy v17_commission_reports_update_responsible_draft on public.v17_commission_reports
for update to authenticated using (
  created_by=(select auth.uid()) and status in ('draft','returned') and exists(
    select 1 from public.v17_organization_assignments a
    where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
      and a.function_code='commission_responsible' and a.active
      and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  )
) with check (created_by=(select auth.uid()) and updated_by=(select auth.uid())
  and status in ('draft','submitted'));
drop policy if exists v17_commission_reports_insert_admin on public.v17_commission_reports;
create policy v17_commission_reports_insert_admin on public.v17_commission_reports
for insert to authenticated with check (public.v17_is_admin() and created_by=(select auth.uid()));
drop policy if exists v17_commission_reports_update_admin_draft on public.v17_commission_reports;
create policy v17_commission_reports_update_admin_draft on public.v17_commission_reports
for update to authenticated using (public.v17_is_admin() and status in ('draft','returned'))
with check (public.v17_is_admin());
drop policy if exists v17_commission_reports_review_district on public.v17_commission_reports;
create policy v17_commission_reports_review_district on public.v17_commission_reports
for update to authenticated
using (public.v17_is_admin() or (public.v17_is_district_reader() and status='submitted'))
with check (public.v17_is_admin() or (public.v17_is_district_reader() and status in ('returned','validated')));

create or replace function public.v17_guard_commission_report_write()
returns trigger
language plpgsql
set search_path=''
as $report_guard$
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
  if old.status in ('draft','returned') then
    if old.created_by is distinct from auth.uid() and not public.v17_is_admin() then
      raise exception 'V17 report owner required' using errcode='42501';
    end if;
    new.updated_by:=auth.uid();new.updated_at:=now();
    if new.status='submitted' and old.status<>'submitted' then new.submitted_at:=now(); end if;
    return new;
  end if;
  if old.status='submitted' and (public.v17_is_admin() or public.v17_is_district_reader()) then
    if new.title is distinct from old.title
       or new.reporting_period_start is distinct from old.reporting_period_start
       or new.reporting_period_end is distinct from old.reporting_period_end
       or new.content is distinct from old.content
       or new.recipient_codes is distinct from old.recipient_codes then
      raise exception 'V17 district review cannot alter report content' using errcode='42501';
    end if;
    if new.status not in ('returned','validated') then
      raise exception 'V17 district review must validate or return the report' using errcode='22023';
    end if;
    new.updated_by:=auth.uid();new.updated_at:=now();
    return new;
  end if;
  raise exception 'V17 submitted or validated report is immutable' using errcode='42501';
end;
$report_guard$;
revoke all on function public.v17_guard_commission_report_write() from public,anon,authenticated;

drop trigger if exists v17_person_sacraments_stamp on public.v17_person_sacraments;
create trigger v17_person_sacraments_stamp before insert or update on public.v17_person_sacraments
for each row execute function public.v17_stamp_actor();
drop trigger if exists v17_person_sacraments_audit on public.v17_person_sacraments;
create trigger v17_person_sacraments_audit after insert or update on public.v17_person_sacraments
for each row execute function public.v17_audit_operational_record();


create or replace function public.v17_can_manage_community(p_community uuid)
returns boolean
language sql stable
set search_path=''
as $community_access$
  select
    (
      exists(
        select 1 from public.v17_community_assignments a
        where a.user_id=(select auth.uid()) and a.community_id=p_community
          and a.assignment_code='community_registrar' and a.active
          and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
      )
      and exists(
        select 1 from public.v17_user_roles r
        where r.user_id=(select auth.uid()) and r.role_code='community_registrar'
          and r.active and r.valid_from<=now() and (r.valid_until is null or r.valid_until>now())
      )
    )
    or exists(
      select 1 from public.v17_organization_assignments o
      where o.user_id=(select auth.uid()) and o.function_code='RC'
        and o.community_id=p_community and o.active
        and o.valid_from<=now() and (o.valid_until is null or o.valid_until>now())
    );
$community_access$;
revoke all on function public.v17_can_manage_community(uuid) from public,anon;
grant execute on function public.v17_can_manage_community(uuid) to authenticated;

drop policy if exists v17_people_read_assigned_community on public.v17_people;
create policy v17_people_read_assigned_community on public.v17_people
for select to authenticated using (public.v17_can_manage_community(community_id));
drop policy if exists v17_people_insert_assigned_community on public.v17_people;
create policy v17_people_insert_assigned_community on public.v17_people
for insert to authenticated with check (
  created_by=(select auth.uid()) and public.v17_can_manage_community(community_id)
);
drop policy if exists v17_people_update_assigned_community on public.v17_people;
create policy v17_people_update_assigned_community on public.v17_people
for update to authenticated using (public.v17_can_manage_community(community_id))
with check (updated_by=(select auth.uid()) and public.v17_can_manage_community(community_id));

create or replace function public.v17_is_district_authority()
returns boolean
language sql stable
set search_path=''
as $authority$
  select exists(
    select 1 from public.v17_organization_assignments a
    where a.user_id=(select auth.uid())
      and a.function_code in ('RD','SRD','CO')
      and a.active and a.valid_from<=now()
      and (a.valid_until is null or a.valid_until>now())
  );
$authority$;
revoke all on function public.v17_is_district_authority() from public,anon;
grant execute on function public.v17_is_district_authority() to authenticated;

create trigger v17_organization_assignments_audit
after insert or update on public.v17_organization_assignments
for each row execute function public.v17_audit_operational_record();

drop policy if exists v17_commissions_read_district on public.v17_commissions;
create policy v17_commissions_read_district on public.v17_commissions
for select to authenticated using (public.v17_is_district_reader() or public.v17_is_district_authority());

drop policy if exists v17_commission_reports_read_district_authorities on public.v17_commission_reports;
create policy v17_commission_reports_read_district_authorities on public.v17_commission_reports
for select to authenticated
using (public.v17_is_admin() or ((public.v17_is_district_reader() or public.v17_is_district_authority()) and status in ('submitted','returned','validated')));

drop policy if exists v17_commission_reports_review_district on public.v17_commission_reports;
create policy v17_commission_reports_review_district on public.v17_commission_reports
for update to authenticated
using (public.v17_is_admin() or ((public.v17_is_district_reader() or public.v17_is_district_authority()) and status='submitted'))
with check (public.v17_is_admin() or ((public.v17_is_district_reader() or public.v17_is_district_authority()) and status in ('returned','validated')));

drop policy if exists v17_activities_read_scope on public.v17_activities;
create policy v17_activities_read_scope on public.v17_activities for select to authenticated
using (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_is_district_authority()
  or (community_id is not null and public.v17_can_manage_community(community_id)));

drop policy if exists v17_offerings_read_scope on public.v17_offerings;
create policy v17_offerings_read_scope on public.v17_offerings for select to authenticated
using (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_is_district_authority()
  or public.v17_can_manage_community(community_id));

drop policy if exists v17_secretariat_read_admin on public.v17_secretariat_records;
create policy v17_secretariat_read_authorities on public.v17_secretariat_records
for select to authenticated using (public.v17_is_admin() or public.v17_is_district_authority());
drop policy if exists v17_secretariat_insert_admin on public.v17_secretariat_records;
create policy v17_secretariat_insert_authorities on public.v17_secretariat_records
for insert to authenticated with check ((public.v17_is_admin() or public.v17_is_district_authority()) and created_by=(select auth.uid()));
drop policy if exists v17_secretariat_update_admin on public.v17_secretariat_records;
create policy v17_secretariat_update_authorities on public.v17_secretariat_records
for update to authenticated using (public.v17_is_admin() or public.v17_is_district_authority())
with check (public.v17_is_admin() or public.v17_is_district_authority());

drop policy if exists v17_archive_insert_scope on public.v17_archive_documents;
create policy v17_archive_insert_scope on public.v17_archive_documents for insert to authenticated
with check (
  created_by=(select auth.uid()) and
  ((visibility='district' and community_id is null and (public.v17_is_admin() or public.v17_is_district_authority()))
   or (visibility='community' and community_id is not null and (public.v17_is_admin() or public.v17_can_manage_community(community_id))))
);
drop policy if exists v17_archive_update_admin on public.v17_archive_documents;
create policy v17_archive_update_authorities on public.v17_archive_documents for update to authenticated
using (public.v17_is_admin() or (visibility='district' and public.v17_is_district_authority()))
with check (public.v17_is_admin() or (visibility='district' and public.v17_is_district_authority()));

drop policy if exists v17_archive_read_scope on public.v17_archive_documents;
create policy v17_archive_read_scope on public.v17_archive_documents for select to authenticated
using (public.v17_is_admin()
  or (visibility='district' and (public.v17_is_district_reader() or public.v17_is_district_authority()))
  or (visibility='community' and community_id is not null and public.v17_can_manage_community(community_id)));

create or replace function public.v17_district_stats()
returns table(
  community_id uuid,community_name text,active_count bigint,
  draft_count bigint,archived_count bigint,baptised_count bigint
)
language plpgsql stable security definer set search_path=''
as $stats$
begin
  if auth.uid() is null then raise exception 'V17 authenticated actor required' using errcode='42501'; end if;
  if not (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_is_district_authority()) then
    raise exception 'V17 district authority required' using errcode='42501';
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
$stats$;
revoke all on function public.v17_district_stats() from public,anon;
grant execute on function public.v17_district_stats() to authenticated;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists v17_archive_objects_read on storage.objects';
    execute 'create policy v17_archive_objects_read on storage.objects for select to authenticated using (bucket_id=''v17-archives'' and (public.v17_is_admin() or ((storage.foldername(name))[1]=''district'' and (public.v17_is_district_reader() or public.v17_is_district_authority())) or case when (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' then public.v17_can_manage_community(((storage.foldername(name))[1])::uuid) else false end))';
  end if;
end $$;



-- Commission membership, annual programmes and activity tracking.
create table public.v17_commission_members (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  member_function text not null default 'membre' check (member_function='membre'),
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_until>valid_from)
);
create unique index v17_commission_members_active_unique
  on public.v17_commission_members(commission_id,user_id)
  where active=true;

create table public.v17_commission_programs (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 180),
  description text,
  start_date date,
  end_date date,
  status text not null default 'draft' check (status in ('draft','planned','in_progress','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date>=start_date)
);
create index v17_commission_programs_idx on public.v17_commission_programs(commission_id,start_date desc);

create table public.v17_commission_activities (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  program_id uuid references public.v17_commission_programs(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 180),
  activity_date date not null,
  location text,
  description text,
  status text not null default 'planned' check (status in ('planned','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index v17_commission_activities_idx on public.v17_commission_activities(commission_id,activity_date desc);

create or replace function public.v17_can_manage_commission(p_commission uuid)
returns boolean language sql stable set search_path=''
as $commission_access$
  select public.v17_is_admin()
    or exists(
      select 1 from public.v17_commission_assignments a
      where a.commission_id=p_commission and a.user_id=(select auth.uid())
        and a.active and a.valid_from<=now()
        and (a.valid_until is null or a.valid_until>now())
    )
    or exists(
      select 1 from public.v17_organization_assignments o
      where o.commission_id=p_commission and o.user_id=(select auth.uid())
        and o.function_code='commission_responsible' and o.active
        and o.valid_from<=now() and (o.valid_until is null or o.valid_until>now())
    );
$commission_access$;
revoke all on function public.v17_can_manage_commission(uuid) from public,anon;
grant execute on function public.v17_can_manage_commission(uuid) to authenticated;

alter table public.v17_commission_members enable row level security;
alter table public.v17_commission_members force row level security;
alter table public.v17_commission_programs enable row level security;
alter table public.v17_commission_programs force row level security;
alter table public.v17_commission_activities enable row level security;
alter table public.v17_commission_activities force row level security;

create policy v17_commission_members_read_scope on public.v17_commission_members
for select to authenticated using (
  public.v17_is_admin() or public.v17_is_district_authority()
  or public.v17_can_manage_commission(commission_id)
);
create policy v17_commission_members_insert_admin on public.v17_commission_members
for insert to authenticated with check (public.v17_is_admin() and created_by=(select auth.uid()));
create policy v17_commission_members_update_admin on public.v17_commission_members
for update to authenticated using (public.v17_is_admin()) with check (public.v17_is_admin());

create policy v17_commission_programs_read_scope on public.v17_commission_programs
for select to authenticated using (
  public.v17_is_admin() or public.v17_is_district_authority()
  or public.v17_can_manage_commission(commission_id)
);
create policy v17_commission_programs_insert_scope on public.v17_commission_programs
for insert to authenticated with check (created_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));
create policy v17_commission_programs_update_scope on public.v17_commission_programs
for update to authenticated using (public.v17_can_manage_commission(commission_id))
with check (updated_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));

create policy v17_commission_activities_read_scope on public.v17_commission_activities
for select to authenticated using (
  public.v17_is_admin() or public.v17_is_district_authority()
  or public.v17_can_manage_commission(commission_id)
);
create policy v17_commission_activities_insert_scope on public.v17_commission_activities
for insert to authenticated with check (created_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));
create policy v17_commission_activities_update_scope on public.v17_commission_activities
for update to authenticated using (public.v17_can_manage_commission(commission_id))
with check (updated_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));

create or replace function public.v17_guard_commission_activity_program()
returns trigger language plpgsql set search_path=''
as $program_scope$
declare v_commission uuid;
begin
  if new.program_id is not null then
    select p.commission_id into v_commission
    from public.v17_commission_programs p where p.id=new.program_id;
    if v_commission is null or v_commission is distinct from new.commission_id then
      raise exception 'V17 activity programme must belong to the same commission' using errcode='23514';
    end if;
  end if;
  return new;
end;
$program_scope$;
revoke all on function public.v17_guard_commission_activity_program() from public,anon,authenticated;
create trigger v17_commission_activity_program_guard
before insert or update on public.v17_commission_activities
for each row execute function public.v17_guard_commission_activity_program();

create trigger v17_commission_members_audit after insert or update on public.v17_commission_members
for each row execute function public.v17_audit_operational_record();
create trigger v17_commission_programs_stamp before insert or update on public.v17_commission_programs
for each row execute function public.v17_stamp_actor();
create trigger v17_commission_programs_audit after insert or update on public.v17_commission_programs
for each row execute function public.v17_audit_operational_record();
create trigger v17_commission_activities_stamp before insert or update on public.v17_commission_activities
for each row execute function public.v17_stamp_actor();
create trigger v17_commission_activities_audit after insert or update on public.v17_commission_activities
for each row execute function public.v17_audit_operational_record();

revoke all on public.v17_commission_members,public.v17_commission_programs,
  public.v17_commission_activities from public,anon,authenticated;
grant select,insert,update on public.v17_commission_members,
  public.v17_commission_programs,public.v17_commission_activities to authenticated;
grant all on public.v17_commission_members,
  public.v17_commission_programs,public.v17_commission_activities to service_role;


commit;
' then public.v17_can_manage_community(((storage.foldername(name))[1])::uuid) else false end))';
    execute 'create policy v17_archive_objects_insert on storage.objects for insert to authenticated with check (bucket_id=''v17-archives'' and (public.v17_is_admin() or case when (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' then public.v17_can_manage_community(((storage.foldername(name))[1])::uuid) else false end))';
    execute 'drop policy if exists v17_archive_objects_update on storage.objects';
    execute 'create policy v17_archive_objects_update on storage.objects for update to authenticated using (bucket_id=''v17-archives'' and public.v17_is_admin()) with check (bucket_id=''v17-archives'' and public.v17_is_admin())';
  end if;
end $$;


-- Administrative and district-authority visibility for commission reporting.
drop policy if exists v17_commissions_read_admin on public.v17_commissions;
create policy v17_commissions_read_admin on public.v17_commissions
for select to authenticated using (public.v17_is_admin());
drop policy if exists v17_commissions_read_district on public.v17_commissions;
create policy v17_commissions_read_district on public.v17_commissions
for select to authenticated using (public.v17_is_district_reader());
drop policy if exists v17_commission_assignments_read_admin on public.v17_commission_assignments;
create policy v17_commission_assignments_read_admin on public.v17_commission_assignments
for select to authenticated using (public.v17_is_admin());

drop policy if exists v17_commissions_read_responsible on public.v17_commissions;
create policy v17_commissions_read_responsible on public.v17_commissions
for select to authenticated using (exists(
  select 1 from public.v17_organization_assignments a
  where a.commission_id=v17_commissions.id and a.user_id=(select auth.uid())
    and a.function_code='commission_responsible' and a.active
    and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
));
drop policy if exists v17_commission_reports_read_responsible on public.v17_commission_reports;
create policy v17_commission_reports_read_responsible on public.v17_commission_reports
for select to authenticated using (exists(
  select 1 from public.v17_organization_assignments a
  where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
    and a.function_code='commission_responsible' and a.active
    and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
));
drop policy if exists v17_commission_reports_insert_responsible on public.v17_commission_reports;
create policy v17_commission_reports_insert_responsible on public.v17_commission_reports
for insert to authenticated with check (
  created_by=(select auth.uid()) and status in ('draft','submitted') and exists(
    select 1 from public.v17_organization_assignments a
    where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
      and a.function_code='commission_responsible' and a.active
      and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  )
);
drop policy if exists v17_commission_reports_update_responsible_draft on public.v17_commission_reports;
create policy v17_commission_reports_update_responsible_draft on public.v17_commission_reports
for update to authenticated using (
  created_by=(select auth.uid()) and status in ('draft','returned') and exists(
    select 1 from public.v17_organization_assignments a
    where a.commission_id=v17_commission_reports.commission_id and a.user_id=(select auth.uid())
      and a.function_code='commission_responsible' and a.active
      and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
  )
) with check (created_by=(select auth.uid()) and updated_by=(select auth.uid())
  and status in ('draft','submitted'));
drop policy if exists v17_commission_reports_insert_admin on public.v17_commission_reports;
create policy v17_commission_reports_insert_admin on public.v17_commission_reports
for insert to authenticated with check (public.v17_is_admin() and created_by=(select auth.uid()));
drop policy if exists v17_commission_reports_update_admin_draft on public.v17_commission_reports;
create policy v17_commission_reports_update_admin_draft on public.v17_commission_reports
for update to authenticated using (public.v17_is_admin() and status in ('draft','returned'))
with check (public.v17_is_admin());
drop policy if exists v17_commission_reports_review_district on public.v17_commission_reports;
create policy v17_commission_reports_review_district on public.v17_commission_reports
for update to authenticated
using (public.v17_is_admin() or (public.v17_is_district_reader() and status='submitted'))
with check (public.v17_is_admin() or (public.v17_is_district_reader() and status in ('returned','validated')));

create or replace function public.v17_guard_commission_report_write()
returns trigger
language plpgsql
set search_path=''
as $report_guard$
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
  if old.status in ('draft','returned') then
    if old.created_by is distinct from auth.uid() and not public.v17_is_admin() then
      raise exception 'V17 report owner required' using errcode='42501';
    end if;
    new.updated_by:=auth.uid();new.updated_at:=now();
    if new.status='submitted' and old.status<>'submitted' then new.submitted_at:=now(); end if;
    return new;
  end if;
  if old.status='submitted' and (public.v17_is_admin() or public.v17_is_district_reader()) then
    if new.title is distinct from old.title
       or new.reporting_period_start is distinct from old.reporting_period_start
       or new.reporting_period_end is distinct from old.reporting_period_end
       or new.content is distinct from old.content
       or new.recipient_codes is distinct from old.recipient_codes then
      raise exception 'V17 district review cannot alter report content' using errcode='42501';
    end if;
    if new.status not in ('returned','validated') then
      raise exception 'V17 district review must validate or return the report' using errcode='22023';
    end if;
    new.updated_by:=auth.uid();new.updated_at:=now();
    return new;
  end if;
  raise exception 'V17 submitted or validated report is immutable' using errcode='42501';
end;
$report_guard$;
revoke all on function public.v17_guard_commission_report_write() from public,anon,authenticated;

drop trigger if exists v17_person_sacraments_stamp on public.v17_person_sacraments;
create trigger v17_person_sacraments_stamp before insert or update on public.v17_person_sacraments
for each row execute function public.v17_stamp_actor();
drop trigger if exists v17_person_sacraments_audit on public.v17_person_sacraments;
create trigger v17_person_sacraments_audit after insert or update on public.v17_person_sacraments
for each row execute function public.v17_audit_operational_record();


create or replace function public.v17_can_manage_community(p_community uuid)
returns boolean
language sql stable
set search_path=''
as $community_access$
  select
    (
      exists(
        select 1 from public.v17_community_assignments a
        where a.user_id=(select auth.uid()) and a.community_id=p_community
          and a.assignment_code='community_registrar' and a.active
          and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
      )
      and exists(
        select 1 from public.v17_user_roles r
        where r.user_id=(select auth.uid()) and r.role_code='community_registrar'
          and r.active and r.valid_from<=now() and (r.valid_until is null or r.valid_until>now())
      )
    )
    or exists(
      select 1 from public.v17_organization_assignments o
      where o.user_id=(select auth.uid()) and o.function_code='RC'
        and o.community_id=p_community and o.active
        and o.valid_from<=now() and (o.valid_until is null or o.valid_until>now())
    );
$community_access$;
revoke all on function public.v17_can_manage_community(uuid) from public,anon;
grant execute on function public.v17_can_manage_community(uuid) to authenticated;

drop policy if exists v17_people_read_assigned_community on public.v17_people;
create policy v17_people_read_assigned_community on public.v17_people
for select to authenticated using (public.v17_can_manage_community(community_id));
drop policy if exists v17_people_insert_assigned_community on public.v17_people;
create policy v17_people_insert_assigned_community on public.v17_people
for insert to authenticated with check (
  created_by=(select auth.uid()) and public.v17_can_manage_community(community_id)
);
drop policy if exists v17_people_update_assigned_community on public.v17_people;
create policy v17_people_update_assigned_community on public.v17_people
for update to authenticated using (public.v17_can_manage_community(community_id))
with check (updated_by=(select auth.uid()) and public.v17_can_manage_community(community_id));

create or replace function public.v17_is_district_authority()
returns boolean
language sql stable
set search_path=''
as $authority$
  select exists(
    select 1 from public.v17_organization_assignments a
    where a.user_id=(select auth.uid())
      and a.function_code in ('RD','SRD','CO')
      and a.active and a.valid_from<=now()
      and (a.valid_until is null or a.valid_until>now())
  );
$authority$;
revoke all on function public.v17_is_district_authority() from public,anon;
grant execute on function public.v17_is_district_authority() to authenticated;

create trigger v17_organization_assignments_audit
after insert or update on public.v17_organization_assignments
for each row execute function public.v17_audit_operational_record();

drop policy if exists v17_commissions_read_district on public.v17_commissions;
create policy v17_commissions_read_district on public.v17_commissions
for select to authenticated using (public.v17_is_district_reader() or public.v17_is_district_authority());

drop policy if exists v17_commission_reports_read_district_authorities on public.v17_commission_reports;
create policy v17_commission_reports_read_district_authorities on public.v17_commission_reports
for select to authenticated
using (public.v17_is_admin() or ((public.v17_is_district_reader() or public.v17_is_district_authority()) and status in ('submitted','returned','validated')));

drop policy if exists v17_commission_reports_review_district on public.v17_commission_reports;
create policy v17_commission_reports_review_district on public.v17_commission_reports
for update to authenticated
using (public.v17_is_admin() or ((public.v17_is_district_reader() or public.v17_is_district_authority()) and status='submitted'))
with check (public.v17_is_admin() or ((public.v17_is_district_reader() or public.v17_is_district_authority()) and status in ('returned','validated')));

drop policy if exists v17_activities_read_scope on public.v17_activities;
create policy v17_activities_read_scope on public.v17_activities for select to authenticated
using (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_is_district_authority()
  or (community_id is not null and public.v17_can_manage_community(community_id)));

drop policy if exists v17_offerings_read_scope on public.v17_offerings;
create policy v17_offerings_read_scope on public.v17_offerings for select to authenticated
using (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_is_district_authority()
  or public.v17_can_manage_community(community_id));

drop policy if exists v17_secretariat_read_admin on public.v17_secretariat_records;
create policy v17_secretariat_read_authorities on public.v17_secretariat_records
for select to authenticated using (public.v17_is_admin() or public.v17_is_district_authority());
drop policy if exists v17_secretariat_insert_admin on public.v17_secretariat_records;
create policy v17_secretariat_insert_authorities on public.v17_secretariat_records
for insert to authenticated with check ((public.v17_is_admin() or public.v17_is_district_authority()) and created_by=(select auth.uid()));
drop policy if exists v17_secretariat_update_admin on public.v17_secretariat_records;
create policy v17_secretariat_update_authorities on public.v17_secretariat_records
for update to authenticated using (public.v17_is_admin() or public.v17_is_district_authority())
with check (public.v17_is_admin() or public.v17_is_district_authority());

drop policy if exists v17_archive_insert_scope on public.v17_archive_documents;
create policy v17_archive_insert_scope on public.v17_archive_documents for insert to authenticated
with check (
  created_by=(select auth.uid()) and
  ((visibility='district' and community_id is null and (public.v17_is_admin() or public.v17_is_district_authority()))
   or (visibility='community' and community_id is not null and (public.v17_is_admin() or public.v17_can_manage_community(community_id))))
);
drop policy if exists v17_archive_update_admin on public.v17_archive_documents;
create policy v17_archive_update_authorities on public.v17_archive_documents for update to authenticated
using (public.v17_is_admin() or (visibility='district' and public.v17_is_district_authority()))
with check (public.v17_is_admin() or (visibility='district' and public.v17_is_district_authority()));

drop policy if exists v17_archive_read_scope on public.v17_archive_documents;
create policy v17_archive_read_scope on public.v17_archive_documents for select to authenticated
using (public.v17_is_admin()
  or (visibility='district' and (public.v17_is_district_reader() or public.v17_is_district_authority()))
  or (visibility='community' and community_id is not null and public.v17_can_manage_community(community_id)));

create or replace function public.v17_district_stats()
returns table(
  community_id uuid,community_name text,active_count bigint,
  draft_count bigint,archived_count bigint,baptised_count bigint
)
language plpgsql stable security definer set search_path=''
as $stats$
begin
  if auth.uid() is null then raise exception 'V17 authenticated actor required' using errcode='42501'; end if;
  if not (public.v17_is_admin() or public.v17_is_district_reader() or public.v17_is_district_authority()) then
    raise exception 'V17 district authority required' using errcode='42501';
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
$stats$;
revoke all on function public.v17_district_stats() from public,anon;
grant execute on function public.v17_district_stats() to authenticated;

do $$
begin
  if to_regclass('storage.objects') is not null then
    execute 'drop policy if exists v17_archive_objects_read on storage.objects';
    execute 'create policy v17_archive_objects_read on storage.objects for select to authenticated using (bucket_id=''v17-archives'' and (public.v17_is_admin() or ((storage.foldername(name))[1]=''district'' and (public.v17_is_district_reader() or public.v17_is_district_authority())) or case when (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' then public.v17_can_manage_community(((storage.foldername(name))[1])::uuid) else false end))';
  end if;
end $$;



-- Commission membership, annual programmes and activity tracking.
create table public.v17_commission_members (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  member_function text not null default 'membre' check (member_function='membre'),
  active boolean not null default true,
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_until>valid_from)
);
create unique index v17_commission_members_active_unique
  on public.v17_commission_members(commission_id,user_id)
  where active=true;

create table public.v17_commission_programs (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 180),
  description text,
  start_date date,
  end_date date,
  status text not null default 'draft' check (status in ('draft','planned','in_progress','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date>=start_date)
);
create index v17_commission_programs_idx on public.v17_commission_programs(commission_id,start_date desc);

create table public.v17_commission_activities (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.v17_commissions(id) on delete restrict,
  program_id uuid references public.v17_commission_programs(id) on delete restrict,
  title text not null check (length(trim(title)) between 3 and 180),
  activity_date date not null,
  location text,
  description text,
  status text not null default 'planned' check (status in ('planned','completed','cancelled')),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index v17_commission_activities_idx on public.v17_commission_activities(commission_id,activity_date desc);

create or replace function public.v17_can_manage_commission(p_commission uuid)
returns boolean language sql stable set search_path=''
as $commission_access$
  select public.v17_is_admin()
    or exists(
      select 1 from public.v17_commission_assignments a
      where a.commission_id=p_commission and a.user_id=(select auth.uid())
        and a.active and a.valid_from<=now()
        and (a.valid_until is null or a.valid_until>now())
    )
    or exists(
      select 1 from public.v17_organization_assignments o
      where o.commission_id=p_commission and o.user_id=(select auth.uid())
        and o.function_code='commission_responsible' and o.active
        and o.valid_from<=now() and (o.valid_until is null or o.valid_until>now())
    );
$commission_access$;
revoke all on function public.v17_can_manage_commission(uuid) from public,anon;
grant execute on function public.v17_can_manage_commission(uuid) to authenticated;

alter table public.v17_commission_members enable row level security;
alter table public.v17_commission_members force row level security;
alter table public.v17_commission_programs enable row level security;
alter table public.v17_commission_programs force row level security;
alter table public.v17_commission_activities enable row level security;
alter table public.v17_commission_activities force row level security;

create policy v17_commission_members_read_scope on public.v17_commission_members
for select to authenticated using (
  public.v17_is_admin() or public.v17_is_district_authority()
  or public.v17_can_manage_commission(commission_id)
);
create policy v17_commission_members_insert_admin on public.v17_commission_members
for insert to authenticated with check (public.v17_is_admin() and created_by=(select auth.uid()));
create policy v17_commission_members_update_admin on public.v17_commission_members
for update to authenticated using (public.v17_is_admin()) with check (public.v17_is_admin());

create policy v17_commission_programs_read_scope on public.v17_commission_programs
for select to authenticated using (
  public.v17_is_admin() or public.v17_is_district_authority()
  or public.v17_can_manage_commission(commission_id)
);
create policy v17_commission_programs_insert_scope on public.v17_commission_programs
for insert to authenticated with check (created_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));
create policy v17_commission_programs_update_scope on public.v17_commission_programs
for update to authenticated using (public.v17_can_manage_commission(commission_id))
with check (updated_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));

create policy v17_commission_activities_read_scope on public.v17_commission_activities
for select to authenticated using (
  public.v17_is_admin() or public.v17_is_district_authority()
  or public.v17_can_manage_commission(commission_id)
);
create policy v17_commission_activities_insert_scope on public.v17_commission_activities
for insert to authenticated with check (created_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));
create policy v17_commission_activities_update_scope on public.v17_commission_activities
for update to authenticated using (public.v17_can_manage_commission(commission_id))
with check (updated_by=(select auth.uid()) and public.v17_can_manage_commission(commission_id));

create or replace function public.v17_guard_commission_activity_program()
returns trigger language plpgsql set search_path=''
as $program_scope$
declare v_commission uuid;
begin
  if new.program_id is not null then
    select p.commission_id into v_commission
    from public.v17_commission_programs p where p.id=new.program_id;
    if v_commission is null or v_commission is distinct from new.commission_id then
      raise exception 'V17 activity programme must belong to the same commission' using errcode='23514';
    end if;
  end if;
  return new;
end;
$program_scope$;
revoke all on function public.v17_guard_commission_activity_program() from public,anon,authenticated;
create trigger v17_commission_activity_program_guard
before insert or update on public.v17_commission_activities
for each row execute function public.v17_guard_commission_activity_program();

create trigger v17_commission_members_audit after insert or update on public.v17_commission_members
for each row execute function public.v17_audit_operational_record();
create trigger v17_commission_programs_stamp before insert or update on public.v17_commission_programs
for each row execute function public.v17_stamp_actor();
create trigger v17_commission_programs_audit after insert or update on public.v17_commission_programs
for each row execute function public.v17_audit_operational_record();
create trigger v17_commission_activities_stamp before insert or update on public.v17_commission_activities
for each row execute function public.v17_stamp_actor();
create trigger v17_commission_activities_audit after insert or update on public.v17_commission_activities
for each row execute function public.v17_audit_operational_record();

revoke all on public.v17_commission_members,public.v17_commission_programs,
  public.v17_commission_activities from public,anon,authenticated;
grant select,insert,update on public.v17_commission_members,
  public.v17_commission_programs,public.v17_commission_activities to authenticated;
grant all on public.v17_commission_members,
  public.v17_commission_programs,public.v17_commission_activities to service_role;


commit;
