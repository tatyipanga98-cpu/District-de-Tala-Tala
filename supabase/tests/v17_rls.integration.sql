-- PostgreSQL integration tests for V17 RLS. Run only against an ephemeral CI database.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003');

insert into public.v17_user_roles (user_id, role_code, created_by) values
  ('10000000-0000-4000-8000-000000000001','community_registrar','10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002','community_registrar','10000000-0000-4000-8000-000000000002');

insert into public.v17_community_assignments (user_id, community_id, assignment_code, created_by) values
  ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','community_registrar','10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','community_registrar','10000000-0000-4000-8000-000000000002');

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.v17_people (community_id, first_name, last_name, created_by)
values ('20000000-0000-4000-8000-000000000001','Alice','Communauté A','10000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
insert into public.v17_people (community_id, first_name, last_name, created_by)
values ('20000000-0000-4000-8000-000000000002','Benoît','Communauté B','10000000-0000-4000-8000-000000000002');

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
