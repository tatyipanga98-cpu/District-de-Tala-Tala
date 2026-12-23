-- PostgreSQL integration tests for V17 RLS. Run only against an ephemeral CI database.
\set ON_ERROR_STOP on
begin;

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003'),
  ('10000000-0000-4000-8000-000000000004'),
  ('10000000-0000-4000-8000-000000000005');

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
insert into public.v17_organization_assignments(user_id,function_code,community_id,commission_id,created_by) values
 ('10000000-0000-4000-8000-000000000004','RC','20000000-0000-4000-8000-000000000002',null,'10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000004','commission_responsible',null,'30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000005','RD',null,null,'10000000-0000-4000-8000-000000000001');
insert into public.v17_commission_members(commission_id,user_id,member_function,created_by)
values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','membre','10000000-0000-4000-8000-000000000001');
insert into public.v17_people (community_id, first_name, last_name, created_by)
values ('20000000-0000-4000-8000-000000000001','Alice','Communauté A','10000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
insert into public.v17_people (community_id, first_name, last_name, created_by)
values ('20000000-0000-4000-8000-000000000002','Benoît','Communauté B','10000000-0000-4000-8000-000000000002');

-- New operational modules: family records, activities, offerings and archive metadata.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
insert into public.v17_families(community_id,family_label,created_by)
values('20000000-0000-4000-8000-000000000001','Famille de test','10000000-0000-4000-8000-000000000001');
insert into public.v17_family_members(family_id,person_id,relationship_code,created_by)
select f.id,p.id,'parent','10000000-0000-4000-8000-000000000001'
from public.v17_families f join public.v17_people p on p.first_name='Alice'
where f.family_label='Famille de test';
insert into public.v17_activities(community_id,title,activity_type,activity_date,created_by)
values('20000000-0000-4000-8000-000000000001','Activité communautaire A','Réunion','2026-12-01','10000000-0000-4000-8000-000000000001');
insert into public.v17_offerings(community_id,offering_date,offering_type,amount_cdf,created_by)
values('20000000-0000-4000-8000-000000000001','2026-12-01','Offrande ordinaire',1000,'10000000-0000-4000-8000-000000000001');
insert into public.v17_archive_documents(community_id,title,category,file_name,content_type,byte_size,storage_path,visibility,created_by)
values('20000000-0000-4000-8000-000000000001','Document communautaire','Correspondance','test.pdf','application/pdf',1200,
'20000000-0000-4000-8000-000000000001/30000000-0000-4000-8000-000000000001/test.pdf','community',
'10000000-0000-4000-8000-000000000001');
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
insert into public.v17_commission_programs(commission_id,title,start_date,end_date,status,created_by)
values('30000000-0000-4000-8000-000000000001','Programme annuel de musique','2027-01-01','2027-12-31','planned','10000000-0000-4000-8000-000000000004');
insert into public.v17_commission_activities(commission_id,program_id,title,activity_date,created_by)
select p.commission_id,p.id,'Répétition générale','2027-01-15','10000000-0000-4000-8000-000000000004'
from public.v17_commission_programs p where p.title='Programme annuel de musique';

select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',true);
insert into public.v17_activities(community_id,title,activity_type,activity_date,created_by)
values('20000000-0000-4000-8000-000000000002','Activité communautaire B','Réunion','2026-12-02','10000000-0000-4000-8000-000000000002');
insert into public.v17_offerings(community_id,offering_date,offering_type,amount_usd,created_by)
values('20000000-0000-4000-8000-000000000002','2026-12-02','Offrande ordinaire',5,'10000000-0000-4000-8000-000000000002');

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
  if (select count(*) from public.v17_families) <> 1 then
    raise exception 'RLS-13 failed: family scope not restricted to own community';
  end if;
  if (select count(*) from public.v17_family_members) <> 1 then
    raise exception 'RLS-14 failed: family-member scope not restricted';
  end if;
  if (select count(*) from public.v17_activities) <> 1 then
    raise exception 'RLS-15 failed: activity scope not restricted to own community';
  end if;
  if (select count(*) from public.v17_offerings) <> 1 then
    raise exception 'RLS-16 failed: offering scope not restricted to own community';
  end if;
  if (select count(*) from public.v17_archive_documents) <> 1 then
    raise exception 'RLS-17 failed: archive scope not restricted to own community';
  end if;
  begin
    insert into public.v17_offerings(community_id,offering_date,offering_type,amount_cdf,created_by)
    values('20000000-0000-4000-8000-000000000002','2026-12-03','Offrande hors périmètre',500,'10000000-0000-4000-8000-000000000001');
    raise exception 'RLS-18 failed: cross-community offering insert accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.v17_secretariat_records(direction,reference_number,correspondence_date,correspondent,subject,category,created_by)
    values('incoming','TEST-001','2026-12-01','Correspondant test','Courrier confidentiel','Correspondance','10000000-0000-4000-8000-000000000001');
    raise exception 'RLS-19 failed: community registrar accessed secretariat';
  exception when insufficient_privilege then null;
  end;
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
  if (select count(*) from public.v17_families) <> 0 then
    raise exception 'RLS-20 failed: RC B sees family A';
  end if;
  if (select count(*) from public.v17_activities) <> 1 then
    raise exception 'RLS-21 failed: RC B activity scope';
  end if;
  if (select count(*) from public.v17_offerings) <> 1 then
    raise exception 'RLS-22 failed: RC B offering scope';
  end if;
end $$;

-- RC assigned only through the organizational function has its community scope and commission.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000004',true);
do $rc_org$
begin
  if (select count(*) from public.v17_people)<>1 or not exists(select 1 from public.v17_people where first_name='Benoît') then
    raise exception 'ORG-01 failed: RC organizational assignment did not grant its community scope';
  end if;
  if (select count(*) from public.v17_commissions)<>1 then
    raise exception 'ORG-02 failed: commission responsible cannot see its commission';
  end if;
  if (select count(*) from public.v17_commission_programs)<>1
     or (select count(*) from public.v17_commission_activities)<>1 then
    raise exception 'ORG-03 failed: commission responsible cannot access programmes and activities';
  end if;
  if (select count(*) from public.v17_commission_members)<>1 then
    raise exception 'ORG-04 failed: commission responsible cannot see its members';
  end if;
end $rc_org$;

-- RD has district authority access without being granted a technical role.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000005',true);
do $rd_authority$
begin
  if (select count(*) from public.v17_people)<>0 then
    raise exception 'ORG-05 failed: RD must not get individual people records by default';
  end if;
  if (select count(*) from public.v17_district_stats())<>2 then
    raise exception 'ORG-06 failed: RD cannot read district aggregates';
  end if;
  if (select count(*) from public.v17_commission_reports)<>1 then
    raise exception 'ORG-07 failed: RD cannot receive commission reports';
  end if;
  if (select count(*) from public.v17_commissions)<>2 then
    raise exception 'ORG-08 failed: RD cannot view commissions';
  end if;
  if (select count(*) from public.v17_secretariat_records)<>0 then
    raise exception 'ORG-09 failed: secretariat initially empty';
  end if;
  insert into public.v17_secretariat_records(direction,reference_number,correspondence_date,correspondent,subject,category,created_by)
  values('incoming','RD-TEST-001','2026-12-01','Correspondant test','Courrier destiné au district','Correspondance','10000000-0000-4000-8000-000000000005');
  if (select count(*) from public.v17_secretariat_records)<>1 then
    raise exception 'ORG-10 failed: RD cannot create secretariat record';
  end if;
  insert into public.v17_archive_documents(community_id,title,category,file_name,content_type,byte_size,storage_path,visibility,created_by)
  values(null,'Archive du district','Correspondance','rd-test.pdf','application/pdf',1400,
    'district/30000000-0000-4000-8000-000000000099/rd-test.pdf','district',
    '10000000-0000-4000-8000-000000000005');
  if (select count(*) from public.v17_archive_documents where visibility='district')<>1 then
    raise exception 'ORG-11 failed: RD cannot add a district archive document';
  end if;
end $rd_authority$;

-- Authenticated user with no V17 mandate sees no people and cannot write.
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$
declare n integer;
begin
  select count(*) into n from public.v17_people;
  if n <> 0 then raise exception 'RLS-07 failed: unassigned user sees rows'; end if;
  if (select count(*) from public.v17_families) <> 0
     or (select count(*) from public.v17_archive_documents where visibility='community') <> 0
     or (select count(*) from public.v17_archive_documents where visibility='district') <> 1 then
    raise exception 'RLS-23 failed: district reader archive scope';
  end if;
  if (select count(*) from public.v17_activities) <> 2
     or (select count(*) from public.v17_offerings) <> 2 then
    raise exception 'RLS-24 failed: district reader should see district activities and offerings';
  end if;
  begin
    insert into public.v17_people (community_id, first_name, last_name, created_by)
    values ('20000000-0000-4000-8000-000000000001','Sans','Mandat','10000000-0000-4000-8000-000000000003');
    raise exception 'RLS-08 failed: unassigned user inserted a person';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
