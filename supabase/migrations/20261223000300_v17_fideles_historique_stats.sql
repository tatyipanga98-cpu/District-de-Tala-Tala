-- ============================================================================
-- V17 — migration 300 : fiches fidèles, historique sacramentel, communautés
-- et statistiques agrégées.
-- Migration ADDITIVE : aucun objet V16 ou EG2026 n'est créé, modifié ou supprimé.
-- Préfixe v17_ sur tous les nouveaux objets.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Colonnes complémentaires sur la fiche fidèle (nullable = inconnu)
-- ---------------------------------------------------------------------------
alter table public.v17_people
  add column phone text check (phone is null or char_length(phone) between 3 and 40),
  add column arrival_date date,
  add column family_situation text check (
    family_situation is null
    or family_situation in ('celibataire','marie','veuf','separe','autre')
  );

-- ---------------------------------------------------------------------------
-- 2. Rattachement communautaire : fonction d'autorisation (invoker, lit ses
--    propres lignes sous RLS)
-- ---------------------------------------------------------------------------
create or replace function public.v17_can_manage_community(p_community uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.v17_community_assignments a
    where a.user_id = (select auth.uid())
      and a.community_id = p_community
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
  );
$$;

revoke all on function public.v17_can_manage_community(uuid) from public, anon;
grant execute on function public.v17_can_manage_community(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Historique religieux : une ligne par étape. L'absence de ligne signifie
--    « inconnu », jamais « absent ».
-- ---------------------------------------------------------------------------
create table public.v17_person_sacraments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.v17_people(id) on delete restrict,
  sacrament text not null check (sacrament in ('saint_bapteme_eau','saint_scelle','sainte_cene')),
  event_date date,
  verification_status text not null default 'to_confirm'
    check (verification_status in ('declared','partially_verified','verified','to_confirm')),
  note text check (note is null or char_length(note) <= 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (person_id, sacrament)
);

create or replace function public.v17_guard_sacrament_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'V17 authenticated actor required' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and (
       new.person_id is distinct from old.person_id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at) then
    raise exception 'V17 sacrament identity is immutable' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.v17_guard_sacrament_write() from public, anon, authenticated;

create trigger v17_sacraments_guard_write
before insert or update on public.v17_person_sacraments
for each row execute function public.v17_guard_sacrament_write();

alter table public.v17_person_sacraments enable row level security;
alter table public.v17_person_sacraments force row level security;

revoke all on public.v17_person_sacraments from public, anon, authenticated;
grant select, insert, update on public.v17_person_sacraments to authenticated;
grant all on public.v17_person_sacraments to service_role;

create policy v17_sacraments_read_assigned
  on public.v17_person_sacraments for select to authenticated
  using (
    exists (
      select 1 from public.v17_people p
      where p.id = v17_person_sacraments.person_id
        and public.v17_can_manage_community(p.community_id)
    )
  );

create policy v17_sacraments_insert_assigned
  on public.v17_person_sacraments for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.v17_people p
      where p.id = v17_person_sacraments.person_id
        and public.v17_can_manage_community(p.community_id)
    )
  );

create policy v17_sacraments_update_assigned
  on public.v17_person_sacraments for update to authenticated
  using (
    exists (
      select 1 from public.v17_people p
      where p.id = v17_person_sacraments.person_id
        and public.v17_can_manage_community(p.community_id)
    )
  )
  with check (
    updated_by = (select auth.uid())
    and exists (
      select 1 from public.v17_people p
      where p.id = v17_person_sacraments.person_id
        and public.v17_can_manage_community(p.community_id)
    )
  );

-- Aucune politique DELETE : une étape sacramentelle n'est jamais supprimée.

-- ---------------------------------------------------------------------------
-- 4. Journal des modifications des fiches (sans copie des données personnelles)
-- ---------------------------------------------------------------------------
create or replace function public.v17_audit_people_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.v17_audit_log (actor_id, action, target_id, details)
  values (
    auth.uid(),
    tg_table_name || ':' || lower(tg_op),
    coalesce(new.id, old.id),
    jsonb_build_object('table', tg_table_name)
  );
  return null;
end;
$$;

revoke all on function public.v17_audit_people_change() from public, anon, authenticated;

create trigger v17_people_audit
after insert or update on public.v17_people
for each row execute function public.v17_audit_people_change();

create trigger v17_sacraments_audit
after insert or update on public.v17_person_sacraments
for each row execute function public.v17_audit_people_change();

-- Historique d'une fiche : réservé au responsable de la communauté et à l'administrateur.
create or replace function public.v17_person_history(p_person uuid)
returns table (action text, actor_id uuid, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_community uuid;
begin
  if auth.uid() is null then
    raise exception 'V17 authenticated actor required' using errcode = '42501';
  end if;
  select p.community_id into v_community from public.v17_people p where p.id = p_person;
  if v_community is null then
    raise exception 'V17 person not found' using errcode = 'P0002';
  end if;
  if not (public.v17_can_manage_community(v_community) or public.v17_is_admin()) then
    raise exception 'V17 access denied' using errcode = '42501';
  end if;
  return query
    select l.action, l.actor_id, l.created_at
    from public.v17_audit_log l
    where l.target_id = p_person
    order by l.created_at desc
    limit 200;
end;
$$;

revoke all on function public.v17_person_history(uuid) from public, anon;
grant execute on function public.v17_person_history(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Liste des communautés (la table V16 n'a pas de politique de lecture pour
--    les utilisateurs authentifiés V17 ; on n'en ajoute pas, on expose seulement
--    id et nom via une fonction dédiée)
-- ---------------------------------------------------------------------------
create or replace function public.v17_list_communities()
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.name
  from public.communities c
  where (select auth.uid()) is not null
  order by c.name;
$$;

revoke all on function public.v17_list_communities() from public, anon;
grant execute on function public.v17_list_communities() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Statistiques agrégées du District : aucune donnée nominative.
--    Accès : administrateur technique ou lecteur du district.
-- ---------------------------------------------------------------------------
create or replace function public.v17_district_stats()
returns table (
  community_id uuid,
  community_name text,
  active_count bigint,
  draft_count bigint,
  archived_count bigint,
  baptised_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'V17 authenticated actor required' using errcode = '42501';
  end if;
  if not (
    public.v17_is_admin()
    or exists (
      select 1 from public.v17_user_roles r
      where r.user_id = (select auth.uid())
        and r.role_code = 'district_reader'
        and r.active
        and r.valid_from <= now()
        and (r.valid_until is null or r.valid_until > now())
    )
  ) then
    raise exception 'V17 district reader required' using errcode = '42501';
  end if;

  return query
    select
      c.id,
      c.name,
      count(p.id) filter (where p.record_status = 'active'),
      count(p.id) filter (where p.record_status = 'draft'),
      count(p.id) filter (where p.record_status = 'archived'),
      count(p.id) filter (where exists (
        select 1 from public.v17_person_sacraments s
        where s.person_id = p.id and s.sacrament = 'saint_bapteme_eau'
      ))
    from public.communities c
    left join public.v17_people p on p.community_id = c.id
    group by c.id, c.name
    order by c.name;
end;
$$;

revoke all on function public.v17_district_stats() from public, anon;
grant execute on function public.v17_district_stats() to authenticated;
