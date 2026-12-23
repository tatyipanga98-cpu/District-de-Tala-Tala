-- V17 audit compatibility bridge.
-- Additive only: keeps legacy audit columns and supports the target_id/details API.
begin;

alter table public.v17_audit_log
  add column if not exists target_user_id uuid,
  add column if not exists role_code text,
  add column if not exists community_id uuid,
  add column if not exists target_id uuid,
  add column if not exists details jsonb not null default '{}'::jsonb;

update public.v17_audit_log
set target_id = coalesce(target_id, target_user_id),
    target_user_id = coalesce(target_user_id, target_id),
    details = coalesce(details, '{}'::jsonb)
      || case
           when role_code is not null and not (coalesce(details, '{}'::jsonb) ? 'role_code')
           then jsonb_build_object('role_code', role_code)
           else '{}'::jsonb
         end
      || case
           when community_id is not null and not (coalesce(details, '{}'::jsonb) ? 'community_id')
           then jsonb_build_object('community_id', community_id)
           else '{}'::jsonb
         end;

create or replace function public.v17_apply_role_change(
  p_action text,
  p_actor_id uuid,
  p_target_user_id uuid,
  p_role_code text,
  p_community_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := now();
  v_details jsonb;
begin
  if p_action not in ('grant','revoke') then
    raise exception 'Invalid action' using errcode='22023';
  end if;
  if p_role_code not in ('community_registrar','district_reader','commission_reporter','technical_admin') then
    raise exception 'Invalid role' using errcode='22023';
  end if;
  if (p_role_code='community_registrar' and p_community_id is null)
     or (p_role_code<>'community_registrar' and p_community_id is not null) then
    raise exception 'Invalid community scope' using errcode='22023';
  end if;
  if not exists(select 1 from auth.users u where u.id=p_actor_id)
     or not exists(select 1 from auth.users u where u.id=p_target_user_id) then
    raise exception 'Unknown actor or target user' using errcode='23503';
  end if;
  if p_community_id is not null
     and not exists(select 1 from public.communities c where c.id=p_community_id) then
    raise exception 'Unknown community' using errcode='23503';
  end if;

  if p_action='grant' then
    insert into public.v17_user_roles(user_id,role_code,active,valid_from,valid_until,created_by)
    values(p_target_user_id,p_role_code,true,v_now,null,p_actor_id)
    on conflict(user_id,role_code) where active=true do nothing;

    if p_role_code='community_registrar' then
      insert into public.v17_community_assignments(
        user_id,community_id,assignment_code,active,valid_from,valid_until,created_by
      )
      values(p_target_user_id,p_community_id,p_role_code,true,v_now,null,p_actor_id)
      on conflict(user_id,community_id,assignment_code) where active=true do nothing;
    end if;
  else
    if p_role_code='community_registrar' then
      update public.v17_community_assignments
      set active=false,valid_until=v_now
      where user_id=p_target_user_id and assignment_code=p_role_code
        and community_id=p_community_id and active=true;

      if not exists(
        select 1 from public.v17_community_assignments a
        where a.user_id=p_target_user_id and a.assignment_code=p_role_code
          and a.active and a.valid_from<=v_now
          and (a.valid_until is null or a.valid_until>v_now)
      ) then
        update public.v17_user_roles
        set active=false,valid_until=v_now
        where user_id=p_target_user_id and role_code=p_role_code and active=true;
      end if;
    else
      update public.v17_user_roles
      set active=false,valid_until=v_now
      where user_id=p_target_user_id and role_code=p_role_code and active=true;
    end if;
  end if;

  v_details:=jsonb_build_object(
    'role_code',p_role_code,
    'community_id',p_community_id,
    'action',p_action
  );

  -- Populate both legacy and current columns. This is safe whether the
  -- existing audit table originated from the first draft or the compatible schema.
  insert into public.v17_audit_log(
    actor_id,action,target_user_id,role_code,community_id,target_id,details
  )
  values(
    p_actor_id,
    case when p_action='grant' then 'role_granted' else 'role_revoked' end,
    p_target_user_id,
    p_role_code,
    p_community_id,
    p_target_user_id,
    v_details
  );
end;
$$;

revoke all on function public.v17_apply_role_change(text,uuid,uuid,text,uuid)
  from public, anon, authenticated;
grant execute on function public.v17_apply_role_change(text,uuid,uuid,text,uuid)
  to service_role;

commit;
