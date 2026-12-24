-- ============================================================================
-- V17 — migration 400 : ministères ordonnés, sexe des fidèles, rapprochement
-- des noms saisis dans V16 (sans lien avec les fiches V17).
-- Migration ADDITIVE : aucun objet V16 ou EG2026 n'est modifié.
--
-- Référence des niveaux : structure officielle de l'Église néo-apostolique
-- (niveau apôtre, niveau sacerdotal, niveau diaconal). Les libellés français
-- sont des propositions à faire valider localement.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Sexe sur la fiche fidèle (nullable = inconnu)
-- ---------------------------------------------------------------------------
alter table public.v17_people
  add column sex text check (sex is null or sex in ('homme','femme'));

-- ---------------------------------------------------------------------------
-- 2. Référentiel des ministères (lecture ouverte aux comptes V17 authentifiés)
-- ---------------------------------------------------------------------------
create table public.v17_ministry_codes (
  code text primary key,
  label_fr text not null,
  level text not null check (level in ('apotre','sacerdotal','diaconal')),
  sort_order integer not null
);

insert into public.v17_ministry_codes (code, label_fr, level, sort_order) values
  ('apotre_patriarche', 'Apôtre-patriarche', 'apotre', 10),
  ('apotre_district',   'Apôtre de district', 'apotre', 20),
  ('apotre',            'Apôtre', 'apotre', 30),
  ('eveque',            'Évêque', 'sacerdotal', 40),
  ('ancien_district',   'Ancien de district', 'sacerdotal', 50),
  ('evangeliste_district', 'Évangéliste de district', 'sacerdotal', 60),
  ('pasteur',           'Pasteur', 'sacerdotal', 70),
  ('evangeliste',       'Évangéliste', 'sacerdotal', 80),
  ('pretre',            'Prêtre', 'sacerdotal', 90),
  ('diacre',            'Diacre', 'diaconal', 100),
  ('sous_diacre',       'Sous-diacre', 'diaconal', 110);

alter table public.v17_ministry_codes enable row level security;
alter table public.v17_ministry_codes force row level security;
revoke all on public.v17_ministry_codes from public, anon, authenticated;
grant select on public.v17_ministry_codes to authenticated;
create policy v17_ministry_codes_read on public.v17_ministry_codes
  for select to authenticated using ((select auth.uid()) is not null);

-- ---------------------------------------------------------------------------
-- 3. Ministres ordonnés : une ligne par ministère exercé.
--    Un ministre actif a au plus un ministère actif à la fois.
--    Un changement de communauté ferme la ligne active et en ouvre une autre.
-- ---------------------------------------------------------------------------
create table public.v17_ministers (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.v17_people(id) on delete restrict,
  ministry_code text not null references public.v17_ministry_codes(code),
  community_id uuid not null references public.communities(id) on delete restrict,
  ordained_on date,
  active_from date not null default current_date,
  active_until date,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  updated_by uuid references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (active_until is null or active_until >= active_from)
);

create unique index v17_ministers_one_active_per_person
  on public.v17_ministers (person_id) where active_until is null;

create or replace function public.v17_guard_minister_write()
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
    raise exception 'V17 minister identity is immutable' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  end if;
  new.updated_by := auth.uid();
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.v17_guard_minister_write() from public, anon, authenticated;

create trigger v17_ministers_guard_write
before insert or update on public.v17_ministers
for each row execute function public.v17_guard_minister_write();

create trigger v17_ministers_audit
after insert or update on public.v17_ministers
for each row execute function public.v17_audit_people_change();

alter table public.v17_ministers enable row level security;
alter table public.v17_ministers force row level security;
revoke all on public.v17_ministers from public, anon, authenticated;
grant select, insert, update on public.v17_ministers to authenticated;
grant all on public.v17_ministers to service_role;

-- Lecture et écriture : responsable de la communauté d'affectation uniquement.
create policy v17_ministers_read_assigned on public.v17_ministers
  for select to authenticated
  using (public.v17_can_manage_community(community_id));

create policy v17_ministers_insert_assigned on public.v17_ministers
  for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and public.v17_can_manage_community(community_id)
    and exists (
      select 1 from public.v17_people p
      where p.id = person_id and p.community_id = v17_ministers.community_id
    )
  );

create policy v17_ministers_update_assigned on public.v17_ministers
  for update to authenticated
  using (public.v17_can_manage_community(community_id))
  with check (
    updated_by = (select auth.uid())
    and public.v17_can_manage_community(community_id)
  );

-- ---------------------------------------------------------------------------
-- 4. Rapprochement des noms V16 (texte libre) avec un ministre V17.
--    Le responsable de la communauté du ministre confirme le rapprochement ;
--    l'administrateur peut tout lire. Les noms restent dans le périmètre communautaire.
-- ---------------------------------------------------------------------------
create table public.v17_minister_name_aliases (
  id uuid primary key default gen_random_uuid(),
  alias_name text not null check (char_length(alias_name) between 2 and 200),
  minister_id uuid not null references public.v17_ministers(id) on delete restrict,
  confirmed_by uuid not null references auth.users(id) on delete restrict,
  confirmed_at timestamptz not null default now(),
  unique (alias_name, minister_id)
);

alter table public.v17_minister_name_aliases enable row level security;
alter table public.v17_minister_name_aliases force row level security;
revoke all on public.v17_minister_name_aliases from public, anon, authenticated;
grant select, insert on public.v17_minister_name_aliases to authenticated;
grant all on public.v17_minister_name_aliases to service_role;

create policy v17_aliases_read on public.v17_minister_name_aliases
  for select to authenticated
  using (
    public.v17_is_admin()
    or exists (
      select 1 from public.v17_ministers m
      where m.id = v17_minister_name_aliases.minister_id
        and public.v17_can_manage_community(m.community_id)
    )
  );

create policy v17_aliases_insert on public.v17_minister_name_aliases
  for insert to authenticated
  with check (
    confirmed_by = (select auth.uid())
    and exists (
      select 1 from public.v17_ministers m
      where m.id = v17_minister_name_aliases.minister_id
        and public.v17_can_manage_community(m.community_id)
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Vue agrégée des ministres par communauté et par niveau : aucun nom.
--    Accès : administrateur technique ou lecteur du district.
-- ---------------------------------------------------------------------------
create or replace function public.v17_ministers_summary()
returns table (
  community_id uuid,
  community_name text,
  ministry_code text,
  ministry_label text,
  level text,
  ministers_count bigint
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
    select c.id, c.name, mc.code, mc.label_fr, mc.level, count(m.id)
    from public.communities c
    cross join public.v17_ministry_codes mc
    left join public.v17_ministers m
      on m.community_id = c.id and m.ministry_code = mc.code and m.active_until is null
    group by c.id, c.name, mc.code, mc.label_fr, mc.level, mc.sort_order
    having count(m.id) > 0
    order by c.name, mc.sort_order;
end;
$$;

revoke all on function public.v17_ministers_summary() from public, anon;
grant execute on function public.v17_ministers_summary() to authenticated;
