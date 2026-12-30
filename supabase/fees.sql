-- =============================================================================
--  Session fees (generated from tools/content.py: run python3 tools/build_site.py)
--
--  Run in Supabase → SQL Editor after changing a fee. Sets each expert's fee in
--  rupees for a video call (fee) and a voice call (voice_fee), and the session
--  types they offer. No voice_fee = video calls only. Experts not yet in the
--  experts table are skipped.
-- =============================================================================

update public.experts e set fee = v.fee, voice_fee = v.voice_fee, modes = v.modes
from (values
  ('khyati-nayak', 2800::integer, 2500::integer, array['video', 'phone']::text[]),
  ('naveen-mandhotra', 3000::integer, 2800::integer, array['video', 'phone']::text[]),
  ('devika-sharma', 1000::integer, 800::integer, array['video', 'phone']::text[]),
  ('simran-solanki', 2000::integer, 1500::integer, array['video', 'phone']::text[]),
  ('manu-jain', 1500::integer, 1200::integer, array['video', 'phone']::text[]),
  ('sravani-gaddi', 1000::integer, 900::integer, array['video', 'phone']::text[]),
  ('muskan-taparia', 1200::integer, 1000::integer, array['video', 'phone']::text[]),
  ('trivendra-kumar-sharma', 1100::integer, 1100::integer, array['video', 'phone']::text[]),
  ('abhishek-jindal', 800::integer, 500::integer, array['video', 'phone']::text[]),
  ('archana-patel', 700::integer, 500::integer, array['video', 'phone']::text[]),
  ('sargam-mittal', 2000::integer, null::integer, array['video']::text[]),
  ('kamlesh-pisalkar', 2000::integer, 1000::integer, array['video', 'phone']::text[]),
  ('jaspreet', 2000::integer, 1500::integer, array['video', 'phone']::text[])
) as v(slug, fee, voice_fee, modes)
where e.slug = v.slug;

select slug, fee, voice_fee, modes from public.experts order by slug;
