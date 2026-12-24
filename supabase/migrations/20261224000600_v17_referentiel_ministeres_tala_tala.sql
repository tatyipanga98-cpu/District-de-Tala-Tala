-- ============================================================================
-- V17 — migration 600 : ajustement du référentiel des ministères selon la
-- pratique du District de Tala-Tala (instruction du responsable).
--   - retour de « Ancien de district » et « Apôtre de district » ;
--   - retrait définitif du code « pasteur » et du code « sous_diacre » ;
--     le libellé « Berger » est conservé sous le code « berger » ;
--   - marqueur « active_in_district » : ancien de district et évangéliste de
--     district ne sont pas exercés dans le District de Tala-Tala.
-- Migration ADDITIVE sur les objets V17 uniquement. Aucun objet V16/EG2026.
-- Garde-fou : refus si un ministre enregistré utilise un code retiré.
-- ============================================================================

do $$
begin
  if exists (
    select 1 from public.v17_ministers
    where ministry_code in ('pasteur','sous_diacre')
  ) then
    raise exception 'V17 : des ministres utilisent un code retiré ; migration à réviser';
  end if;
end $$;

alter table public.v17_ministry_codes
  add column if not exists active_in_district boolean not null default true;

-- Retrait définitif des codes retirés.
delete from public.v17_ministry_codes where code in ('pasteur','sous_diacre');

-- Référentiel complet (idempotent : insertion ou mise à jour).
insert into public.v17_ministry_codes (code, label_fr, level, sort_order, active_in_district) values
  ('apotre_patriarche',    'Apôtre-patriarche',        'apotre',     10, true),
  ('apotre_district',      'Apôtre de district',       'apotre',     20, true),
  ('apotre',               'Apôtre',                   'apotre',     30, true),
  ('eveque',               'Évêque',                   'sacerdotal', 40, true),
  ('ancien_district',      'Ancien de district',       'sacerdotal', 50, false),
  ('evangeliste_district', 'Évangéliste de district',  'sacerdotal', 60, false),
  ('ancien',               'Ancien',                   'sacerdotal', 70, true),
  ('berger',               'Berger',                   'sacerdotal', 80, true),
  ('evangeliste',          'Évangéliste',              'sacerdotal', 90, true),
  ('recteur',              'Recteur',                  'sacerdotal', 100, true),
  ('pretre',               'Prêtre',                   'sacerdotal', 110, true),
  ('diacre',               'Diacre',                   'diaconal',   120, true)
on conflict (code) do update set
  label_fr = excluded.label_fr,
  level = excluded.level,
  sort_order = excluded.sort_order,
  active_in_district = excluded.active_in_district;
