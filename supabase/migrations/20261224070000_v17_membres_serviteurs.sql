-- ============================================================================
-- V17 — extension de l'application existante : membres du district et
-- serviteurs (ministres). Migration ADDITIVE : nouvelles tables v17_* et
-- nouvelles politiques uniquement. Aucun objet V16 ou EG2026 n'est modifié.
-- Accès : administrateur du district (district_admin) = lecture et écriture
-- sur tout ; responsable de communauté (community_clerk) = sa communauté.
-- ============================================================================

create or replace function public.v17_is_district_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'district_admin' and p.active
  )
$$;

create or replace function public.v17_clerk_community_id()
returns uuid language sql stable security definer set search_path = ''
as $$
  select p.community_id from public.profiles p
  where p.id = (select auth.uid()) and p.role = 'community_clerk' and p.active
$$;

create or replace function public.v17_can_see_community(p_community uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.v17_is_district_admin()
      or (p_community is not null and p_community = public.v17_clerk_community_id())
$$;

revoke all on function public.v17_is_district_admin() from public, anon;
revoke all on function public.v17_clerk_community_id() from public, anon;
revoke all on function public.v17_can_see_community(uuid) from public, anon;
grant execute on function public.v17_is_district_admin() to authenticated;
grant execute on function public.v17_clerk_community_id() to authenticated;
grant execute on function public.v17_can_see_community(uuid) to authenticated;

-- Référentiel des ministères (ordre : apostolat, prêtrise, diaconat).
create table public.v17_ministry_codes (
  code text primary key,
  label_fr text not null,
  level text not null check (level in ('apotre','sacerdotal','diaconal')),
  sort_order integer not null,
  active_in_district boolean not null default true
);
alter table public.v17_ministry_codes enable row level security;
alter table public.v17_ministry_codes force row level security;
revoke all on public.v17_ministry_codes from public, anon, authenticated;
grant select on public.v17_ministry_codes to authenticated;
create policy v17_ministry_codes_read on public.v17_ministry_codes
  for select to authenticated using ((select auth.uid()) is not null);

insert into public.v17_ministry_codes (code, label_fr, level, sort_order, active_in_district) values
  ('apotre_patriarche', 'Apôtre-patriarche',       'apotre',     10, true),
  ('apotre_district',   'Apôtre de district',      'apotre',     20, true),
  ('apotre',            'Apôtre',                  'apotre',     30, true),
  ('eveque',            'Évêque',                  'sacerdotal', 40, true),
  ('ancien_district',   'Ancien de district',      'sacerdotal', 50, false),
  ('evangeliste_district', 'Évangéliste de district', 'sacerdotal', 60, false),
  ('ancien',            'Ancien',                  'sacerdotal', 70, true),
  ('berger',            'Berger',                  'sacerdotal', 80, true),
  ('evangeliste',       'Évangéliste',             'sacerdotal', 90, true),
  ('recteur',           'Recteur',                 'sacerdotal', 100, true),
  ('pretre',            'Prêtre',                  'sacerdotal', 110, true),
  ('diacre',            'Diacre',                  'diaconal',   120, true);

-- Membres du district (fidèles, serviteurs et personnes en situation sociale).
create table public.v17_people (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  postnom text,
  prenom text,
  sexe text check (sexe in ('homme','femme')),
  age_declare integer check (age_declare between 0 and 120),
  telephone text,
  community_id uuid not null references public.communities(id),
  categorie text not null default 'membre' check (categorie in ('membre','orphelin')),
  observation text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index v17_people_community_idx on public.v17_people (community_id);
alter table public.v17_people enable row level security;
alter table public.v17_people force row level security;
revoke all on public.v17_people from public, anon, authenticated;
grant select, insert, update on public.v17_people to authenticated;
create policy v17_people_read on public.v17_people
  for select to authenticated using (public.v17_can_see_community(community_id));
create policy v17_people_insert on public.v17_people
  for insert to authenticated with check (public.v17_can_see_community(community_id));
create policy v17_people_update on public.v17_people
  for update to authenticated
  using (public.v17_can_see_community(community_id))
  with check (public.v17_can_see_community(community_id));

-- Ministères exercés (un ministère actif au plus par personne).
create table public.v17_ministers (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.v17_people(id),
  ministry_code text not null references public.v17_ministry_codes(code),
  community_id uuid not null references public.communities(id),
  ordained_on date,
  active boolean not null default true,
  note text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create unique index v17_ministers_one_active_idx
  on public.v17_ministers (person_id) where active;
create index v17_ministers_community_idx on public.v17_ministers (community_id);
alter table public.v17_ministers enable row level security;
alter table public.v17_ministers force row level security;
revoke all on public.v17_ministers from public, anon, authenticated;
grant select, insert, update on public.v17_ministers to authenticated;
create policy v17_ministers_read on public.v17_ministers
  for select to authenticated using (public.v17_can_see_community(community_id));
create policy v17_ministers_insert on public.v17_ministers
  for insert to authenticated with check (public.v17_can_see_community(community_id));
create policy v17_ministers_update on public.v17_ministers
  for update to authenticated
  using (public.v17_can_see_community(community_id))
  with check (public.v17_can_see_community(community_id));
