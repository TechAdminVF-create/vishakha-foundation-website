-- =============================================================================
--  Test the booking emails (run in Supabase → SQL Editor)
--
--  Creates one pretend booking tomorrow with Naveen as the expert. The expert
--  email goes to Naveen's registered email; the client email goes to the
--  address you put in place of YOUR-EMAIL (use an inbox you can open).
--  Check Resend → Emails, or Edge Functions → booking-emails → Logs, to see
--  what happened. Then run the clean-up part at the bottom.
-- =============================================================================

with s as (
  insert into public.slots (expert_id, starts_at, ends_at, status)
  select id,
         date_trunc('hour', now()) + interval '1 day 3 hours',
         date_trunc('hour', now()) + interval '1 day 3 hours 50 minutes',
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


-- ---------------------------------------------------------------- clean-up --
-- Run this afterwards to remove the test booking and its time slot:
--
-- with b as (delete from public.bookings where concern = 'Test booking (please ignore)' returning slot_id)
-- delete from public.slots where id in (select slot_id from b);
