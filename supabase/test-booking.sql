-- =============================================================================
--  Test a booking: the emails and the video room (run in Supabase → SQL Editor)
--
--  Creates one pretend 30-minute VIDEO booking with Naveen as the expert,
--  starting 10 minutes from now, so its video room is already open.
--  The expert email goes to Naveen's registered email; the client email goes
--  to the address you put in place of YOUR-EMAIL (an inbox you can open).
--
--  Then: log in to /expert as Naveen → Upcoming → "Join video session".
--  (Or open the link in either email.) Run the clean-up part at the bottom
--  when you're done.
-- =============================================================================

-- remove an earlier test booking first, if there is one
with b as (delete from public.bookings where concern = 'Test booking (please ignore)' returning slot_id)
delete from public.slots where id in (select slot_id from b);

with s as (
  insert into public.slots (expert_id, starts_at, ends_at, status)
  select id,
         date_trunc('minute', now()) + interval '10 minutes',
         date_trunc('minute', now()) + interval '40 minutes',
         'booked'
  from public.experts where slug = 'naveen-mandhotra'
  returning *
)
insert into public.bookings (client_id, expert_id, slot_id, starts_at, ends_at, mode,
                             concern, client_name, client_phone, client_email, client_age)
select (select id from auth.users where email = 'psychologist.naveen@gmail.com'),
       s.expert_id, s.id, s.starts_at, s.ends_at, 'video',
       'Test booking (please ignore)', 'Test Client', '919800000000', 'YOUR-EMAIL', 30
from s
returning id, starts_at;

-- If this stops with "Naveen already has a time that overlaps", he has an open
-- time in the next 40 minutes: remove it in the Expert Portal, or try later.


-- ---------------------------------------------------------------- clean-up --
-- Run this afterwards to remove the test booking and its time slot:
--
-- with b as (delete from public.bookings where concern = 'Test booking (please ignore)' returning slot_id)
-- delete from public.slots where id in (select slot_id from b);
