-- =============================================================================
--  Every session is 45 minutes (decided 21 Dec 2026; was 30–35).
--  Run once in Supabase → SQL Editor → New query. Safe to run more than once.
--  (The same rules are in setup.sql, for a fresh install.)
--
--  1. Experts: session length 45 minutes.
--  2. The database accepts only 45-minute times from now on.
--  3. Open times from now on become 45 minutes long, where nothing else of the
--     expert's is in the way. Ones that would run into another time are removed
--     (the expert adds them again in the portal). Booked times keep their length.
--  4. The list at the end shows every open time from now on, in Indian time.
-- =============================================================================

alter table public.experts drop constraint if exists experts_session_minutes_check;
update public.experts set session_minutes = 45 where session_minutes is distinct from 45;
alter table public.experts alter column session_minutes set default 45;
alter table public.experts add constraint experts_session_minutes_check check (session_minutes = 45);

alter table public.slots drop constraint if exists slots_valid_length;
alter table public.slots add constraint slots_valid_length
  check (ends_at = starts_at + interval '45 minutes') not valid;

update public.slots s
   set ends_at = s.starts_at + interval '45 minutes'
 where s.status = 'open'
   and s.starts_at > now()
   and s.ends_at <> s.starts_at + interval '45 minutes'
   and not exists (
     select 1 from public.slots o
      where o.expert_id = s.expert_id and o.id <> s.id
        and tstzrange(o.starts_at, o.ends_at) && tstzrange(s.starts_at, s.starts_at + interval '45 minutes'));

delete from public.slots s
 where s.status = 'open'
   and s.ends_at <> s.starts_at + interval '45 minutes'
   and not exists (select 1 from public.bookings b where b.slot_id = s.id);

do $$
begin
  if not exists (select 1 from public.slots where ends_at <> starts_at + interval '45 minutes') then
    alter table public.slots validate constraint slots_valid_length;
  end if;
end $$;

select e.name as expert,
       to_char(s.starts_at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI AM') as starts_ist,
       extract(epoch from s.ends_at - s.starts_at)::int / 60 as minutes,
       s.status
  from public.slots s
  join public.experts e on e.id = s.expert_id
 where s.ends_at > now()
 order by s.starts_at;
