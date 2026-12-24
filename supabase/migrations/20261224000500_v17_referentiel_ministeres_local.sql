-- ============================================================================
-- V17 — migration 500 : référentiel des ministères tel que pratiqué dans le
-- District de Tala-Tala (trois ordres : diaconat, prêtrise, apostolat).
-- Migration ADDITIVE sur les objets V17 uniquement. Aucun objet V16/EG2026.
-- Garde-fou : refus si un ministre enregistré utilise déjà un code retiré.
-- ============================================================================

do $$
begin
  if exists (
    select 1 from public.v17_ministers
    where ministry_code in ('apotre_district','ancien_district','sous_diacre')
  ) then
    raise exception 'V17 : des ministres utilisent un code retiré ; migration à réviser';
  end if;
end $$;

delete from public.v17_ministry_codes;

insert into public.v17_ministry_codes (code, label_fr, level, sort_order) values
  -- Apostolat
  ('apotre_patriarche', 'Apôtre-patriarche', 'apotre', 10),
  ('apotre',            'Apôtre',            'apotre', 20),
  -- Prêtrise (ministère sacerdotal)
  ('eveque',            'Évêque',            'sacerdotal', 30),
  ('evangeliste_district', 'Évangéliste de district', 'sacerdotal', 40),
  ('ancien',            'Ancien',            'sacerdotal', 50),
  ('pasteur',           'Berger',            'sacerdotal', 60),
  ('evangeliste',       'Évangéliste',       'sacerdotal', 70),
  ('recteur',           'Recteur',           'sacerdotal', 80),
  ('pretre',            'Prêtre',            'sacerdotal', 90),
  -- Diaconat
  ('diacre',            'Diacre',            'diaconal', 100);
