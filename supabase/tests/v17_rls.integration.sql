-- PostgreSQL integration tests for V17 RLS. Run only against an ephemeral CI database.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003');

-- The role-provisioning RPC must write both audit schema variants.
select public.v17_apply_role_change(
  'grant',
  '10000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000003',
  'district_reader',
  null
);
do $audit$
begin
  if not exists (
    select 1 from public.v17_audit_log
    where actor_id='10000000-0000-4000-8000-000000000001'
      and target_id='10000000-0000-4000-8000-000000000003'
      and target_user_id='10000000-0000-4000-8000-000000000003'
      and details->>'role_code'='district_reader'
  ) then
    raise exception 'AUDIT-01 failed: role change did not populate compatible audit fields';
  end if;
end $audit$;

insert into public.v17_user_roles (user_id, role_code, created_by) values
  ('10000000-0000-4000-8000-000000000001','community_registrar','10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002','community_registrar','10000000-0000-4000-8000-000000000002');

insert into public.v17_community_assignments (user_id, community_id, assignment_code, created_by) values
  ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','community_registrar','10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','community_registrar','10000000-0000-4000-8000-000000000002');

insert into public.v17_commissions (id,code,name,created_by) values
  ('30000000-0000-4000-8000-000000000001','MUSIQUE','Commission de musique','10000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002','SOCIAL','Commission sociale','10000000-0000-4000-8000-000000000002');
insert into public.v17_commission_assignments (commission_id,user_id,created_by) values
  ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.v17_people (community_id, first_name, last_name, created_by)
values ('20000000-0000-4000-8000-000000000001','Alice','Communauté A','10000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
insert into public.v17_people (community_id, first_name, last_name, created_by)
values ('20000000-0000-4000-8000-000000000002','Benoît','Communauté B','10000000-0000-4000-8000-000000000002');

-- Commission assignments are independent from community registrar mandates.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.v17_commission_reports (commission_id,title,reporting_period_start,reporting_period_end,content,status,created_by)
values ('30000000-0000-4000-8000-000000000001','Rapport de novembre','2026-11-01','2026-11-30','Compte rendu de la commission de musique pour le mois.', 'submitted','10000000-0000-4000-8000-000000000001');

-- RC A can read only A.
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$
declare n integer;
begin
  select count(*) into n from public.v17_people;
  if n <> 1 then raise exception 'RLS-01 failed: RC A sees % rows, expected 1', n; end if;
  if exists (select 1 from public.v17_people where first_name = 'Benoît') then
    raise exception 'RLS-02 failed: RC A sees community B';
  end if;
  if (select count(*) from public.v17_commissions) <> 1 then
    raise exception 'RLS-09 failed: commission visibility is not limited to assigned commission';
  end if;
  if (select count(*) from public.v17_commission_reports) <> 1 then
    raise exception 'RLS-10 failed: assigned commission report is not visible';
  end if;
  begin
    insert into public.v17_commission_reports (commission_id,title,reporting_period_start,reporting_period_end,content,created_by)
    values ('30000000-0000-4000-8000-000000000002','Rapport interdit','2026-11-01','2026-11-30','Tentative de dépôt hors périmètre.','10000000-0000-4000-8000-000000000001');
    raise exception 'RLS-11 failed: report insert outside commission accepted';
  exception when insufficient_privilege then null;
  end;
  update public.v17_commission_reports set content='Modification après soumission.'
    where title='Rapport de novembre';
  if found then
    raise exception 'RLS-12 failed: submitted report was editable';
  end if;
  begin
    insert into public.v17_people (community_id, first_name, last_name, created_by)
    values ('20000000-0000-4000-8000-000000000002','Intrus','Test','10000000-0000-4000-8000-000000000001');
    raise exception 'RLS-03 failed: cross-community insert was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.v17_people set community_id='20000000-0000-4000-8000-000000000002'
      where first_name='Alice';
    raise exception 'RLS-04 failed: community reassignment was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.v17_user_roles (user_id, role_code)
    values ('10000000-0000-4000-8000-000000000001','technical_admin');
    raise exception 'RLS-05 failed: self role escalation was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

-- RC B can read only B.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
do $$
declare n integer;
begin
  select count(*) into n from public.v17_people;
  if n <> 1 or not exists (select 1 from public.v17_people where first_name='Benoît') then
    raise exception 'RLS-06 failed: RC B community boundary';
  end if;
end $$;

-- Authenticated user with no V17 mandate sees no people and cannot write.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$
declare n integer;
begin
  select count(*) into n from public.v17_people;
  if n <> 0 then raise exception 'RLS-07 failed: unassigned user sees rows'; end if;
  begin
    insert into public.v17_people (community_id, first_name, last_name, created_by)
    values ('20000000-0000-4000-8000-000000000001','Sans','Mandat','10000000-0000-4000-8000-000000000003');
    raise exception 'RLS-08 failed: unassigned user inserted a person';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
