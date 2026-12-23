-- V17 additive : file de demandes de rôle + validation par un administrateur V17.
-- Ne modifie aucun objet V16 ou EG2026. Objets préfixés v17_.
-- À appliquer d'abord sur base locale/test uniquement.
begin;

-- 1. Demandes : un utilisateur connecté demande un rôle ; il ne peut jamais l'obtenir lui-même.
create table public.v17_role_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  requested_role text not null check (requested_role in (
    'community_registrar','district_reader','commission_reporter'
  )),
  community_id uuid references public.communities(id) on delete restrict,
  justification text check (char_length(justification) <= 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete restrict,
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 1000),
  constraint v17_role_requests_community_scope
    check ((requested_role = 'community_registrar') = (community_id is not null)),
  constraint v17_role_requests_decision_state
    check ((status = 'pending') = (decided_at is null and decided_by is null))
);
create unique index v17_role_requests_one_pending
  on public.v17_role_requests (user_id, requested_role, coalesce(community_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where status = 'pending';

-- 2. Journal des opérations sensibles V17 : écrit uniquement par les fonctions.
create table public.v17_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete restrict,
  action text not null check (char_length(action) between 1 and 100),
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. Admin V17 : uniquement un rôle technical_admin actif, attribué hors de l'application.
create function public.v17_is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.v17_user_roles r
    where r.user_id = (select auth.uid())
      and r.role_code = 'technical_admin'
      and r.active
      and r.valid_from <= now()
      and (r.valid_until is null or r.valid_until > now())
  );
$$;

-- 4. Décision : seul un admin, jamais sur sa propre demande, jamais deux fois.
create function public.v17_decide_role_request(
  p_request_id uuid,
  p_decision text,
  p_note text default null
)
returns public.v17_role_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.v17_role_requests;
begin
  if auth.uid() is null or not public.v17_is_admin() then
    raise exception 'V17 admin required' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') then
    raise exception 'invalid decision' using errcode = '22023';
  end if;

  select * into r from public.v17_role_requests where id = p_request_id for update;
  if not found then
    raise exception 'request not found' using errcode = 'P0002';
  end if;
  if r.status <> 'pending' then
    raise exception 'request already decided' using errcode = '55000';
  end if;
  if r.user_id = auth.uid() then
    raise exception 'self-approval forbidden' using errcode = '42501';
  end if;

  update public.v17_role_requests
     set status = p_decision,
         decided_by = auth.uid(),
         decided_at = now(),
         decision_note = p_note
   where id = p_request_id
   returning * into r;

  if p_decision = 'approved' then
    insert into public.v17_user_roles (user_id, role_code, created_by)
    values (r.user_id, r.requested_role, auth.uid());
    if r.community_id is not null then
      insert into public.v17_community_assignments (user_id, community_id, assignment_code, created_by)
      values (r.user_id, r.community_id, 'community_registrar', auth.uid());
    end if;
  end if;

  insert into public.v17_audit_log (actor_id, action, target_id, details)
  values (auth.uid(), 'role_request_' || p_decision, p_request_id,
          jsonb_build_object('user_id', r.user_id, 'role', r.requested_role, 'community_id', r.community_id));

  return r;
end;
$$;

-- 5. RLS et privilèges
alter table public.v17_role_requests enable row level security;
alter table public.v17_role_requests force row level security;
alter table public.v17_audit_log enable row level security;
alter table public.v17_audit_log force row level security;

revoke all on public.v17_role_requests from public, anon, authenticated;
revoke all on public.v17_audit_log from public, anon, authenticated;
grant select, insert (user_id, requested_role, community_id, justification) on public.v17_role_requests to authenticated;
grant select on public.v17_audit_log to authenticated;

create policy v17_role_requests_read_own
  on public.v17_role_requests for select to authenticated
  using (user_id = (select auth.uid()));

create policy v17_role_requests_read_admin
  on public.v17_role_requests for select to authenticated
  using ((select public.v17_is_admin()));

create policy v17_role_requests_insert_own_pending
  on public.v17_role_requests for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy v17_audit_log_read_admin
  on public.v17_audit_log for select to authenticated
  using ((select public.v17_is_admin()));

revoke all on function public.v17_is_admin() from public, anon;
grant execute on function public.v17_is_admin() to authenticated;
revoke all on function public.v17_decide_role_request(uuid, text, text) from public, anon;
grant execute on function public.v17_decide_role_request(uuid, text, text) to authenticated;

commit;
