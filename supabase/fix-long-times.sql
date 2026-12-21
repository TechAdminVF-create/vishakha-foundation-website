-- =============================================================================
--  Fix open times longer than 35 minutes (run once in Supabase → SQL Editor)
--
--  Sessions became 30–35 minutes on 21 Dec 2026. Open times added before that
--  can still be longer (for example 10:00–10:50), and clients could book them.
--  This shortens each open time to the expert's own session length (30 or 35
--  minutes). Booked times are left as they are. Safe to run more than once.
-- =============================================================================

update public.slots s
   set ends_at = s.starts_at + make_interval(mins => least(coalesce(e.session_minutes, 30), 35))
  from public.experts e
 where e.id = s.expert_id
   and s.status = 'open'
   and s.ends_at > s.starts_at + interval '35 minutes';

-- If nothing is longer than 35 minutes any more, apply the rule to every time, old ones included.
do $$
begin
  if not exists (select 1 from public.slots where ends_at > starts_at + interval '35 minutes') then
    alter table public.slots validate constraint slots_valid_length;
  end if;
end $$;

-- Every open time from now on, in Indian time, to compare with the expert portal.
select e.name as expert,
       to_char(s.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') as starts_ist,
       extract(epoch from s.ends_at - s.starts_at)::int / 60 as minutes,
       s.status
  from public.slots s
  join public.experts e on e.id = s.expert_id
 where s.ends_at > now()
 order by s.starts_at;
