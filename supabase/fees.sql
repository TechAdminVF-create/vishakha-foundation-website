-- =============================================================================
--  Session fees (generated from tools/content.py: run python3 tools/build_site.py)
--
--  Run in Supabase → SQL Editor after changing a fee. Sets each expert's fee
--  for a video session in rupees; a voice call costs 200 less. Experts not
--  yet in the experts table are skipped.
-- =============================================================================

update public.experts e set fee = v.fee
from (values
  ('khyati-nayak', 2000),
  ('naveen-mandhotra', 2000),
  ('devika-sharma', 1500),
  ('simran-solanki', 2000),
  ('manu-jain', 1500),
  ('sravani-gaddi', 900),
  ('muskan-taparia', 1200),
  ('trivendra-kumar-sharma', 1100),
  ('abhishek-jindal', 800),
  ('archana-patel', 700)
) as v(slug, fee)
where e.slug = v.slug;

select slug, fee from public.experts order by slug;
