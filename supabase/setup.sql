-- =============================================================================
--  Vishakha Foundation: database setup for Supabase
--
--  How to run: Supabase dashboard → SQL Editor → New query → paste this whole
--  file → Run. It is safe to run again: it adds what is missing and refreshes
--  the access rules.
--
--  What it creates
--    experts   who may log in as an expert (their registered email), plus the
--              public name and page address (slug) used on the website
--    profiles  a client's details, filled in once at sign-up
--    slots     times an expert is free; clients book these
--    bookings  booked sessions, visible only to that client and that expert
--
--  Access rules (Row Level Security) are on for every table. The website uses
--  the public "publishable" key, so these rules are what keep data private.
-- =============================================================================

create extension if not exists btree_gist with schema extensions;

-- Helpers the access rules use. This schema is not part of the website's API,
-- so these can't be called from a browser.
create schema if not exists private;


-- ----------------------------------------------------------------- settings --

-- How far ahead a session must be booked. Open times closer than this are
-- hidden from clients and can't be booked.
create or replace function public.booking_notice()
returns interval
language sql immutable
set search_path = ''
as $$ select interval '2 hours' $$;

-- Most upcoming sessions one client can hold at a time.
create or replace function public.max_upcoming_per_client()
returns integer
language sql immutable
set search_path = ''
as $$ select 3 $$;


-- ------------------------------------------------------------------ experts --

create table if not exists public.experts (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique
                  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name            text not null
                  check (length(trim(name)) between 2 and 100),
  email           text not null unique
                  check (email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  active          boolean not null default true,
  session_minutes integer not null default 45
                  check (session_minutes = 45),
  modes           text[] not null default array['video', 'phone']
                  check (modes <@ array['video', 'phone'] and cardinality(modes) > 0),
  created_at      timestamptz not null default now()
);

-- Every session is 45 minutes (decided 21 Dec 2026; was 30–35).
alter table public.experts drop constraint if exists experts_session_minutes_check;
update public.experts set session_minutes = 45 where session_minutes is distinct from 45;
alter table public.experts alter column session_minutes set default 45;
alter table public.experts add constraint experts_session_minutes_check check (session_minutes = 45);

-- Session types: video call and voice call ('phone'). Chat sessions were dropped in Dec 2026.
update public.experts set modes = array_remove(modes, 'chat') where 'chat' = any (modes);
update public.experts set modes = array['video', 'phone'] where cardinality(modes) = 0;
alter table public.experts alter column modes set default array['video', 'phone'];
alter table public.experts drop constraint if exists experts_modes_check;
alter table public.experts add constraint experts_modes_check check (modes <@ array['video', 'phone'] and cardinality(modes) > 0);

comment on table public.experts is
  'Experts approved by the tech admin. Only these emails can sign up for an expert login. '
  'slug must match the expert''s page on the website (/team/<slug>). email is never shown publicly. '
  'To remove someone''s access, set active to false (keeps their past bookings).';

-- Store emails and slugs in lower case, whatever was typed.
create or replace function public.tidy_expert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.email := lower(trim(new.email));
  new.slug  := lower(trim(new.slug));
  new.name  := trim(new.name);
  return new;
end $$;

drop trigger if exists experts_tidy on public.experts;
create trigger experts_tidy
  before insert or update on public.experts
  for each row execute function public.tidy_expert();

-- The expert record of whoever is logged in, or null. An expert is linked by
-- the confirmed email of their login, so the admin can create the login and
-- the experts row in either order.
create or replace function private.my_expert_id()
returns uuid
language sql stable
security definer
set search_path = ''
as $$
  select e.id
  from public.experts e
  join auth.users u on lower(u.email) = e.email
  where u.id = auth.uid()
    and u.email_confirmed_at is not null
    and e.active
$$;


-- ----------------------------------------------------------------- profiles --

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null
              check (length(trim(full_name)) between 2 and 100),
  email       text
              check (email is null or email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  age         integer not null
              check (age between 5 and 110),
  gender      text
              check (gender in ('Female', 'Male', 'Other', 'Prefer not to say')),
  occupation  text
              check (length(occupation) <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.profiles is
  'Client details, filled in once at sign-up. The mobile number is the login itself (auth.users.phone).';

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch
  before update on public.profiles
  for each row execute function public.touch_updated_at();


-- -------------------------------------------------------------------- slots --

create table if not exists public.slots (
  id          uuid primary key default gen_random_uuid(),
  expert_id   uuid not null references public.experts (id) on delete cascade,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  status      text not null default 'open'
              check (status in ('open', 'booked')),
  created_at  timestamptz not null default now(),
  constraint slots_valid_length
    check (ends_at = starts_at + interval '45 minutes'),
  -- An expert can't have two slots that overlap.
  constraint slots_no_overlap
    exclude using gist (expert_id with =, tstzrange(starts_at, ends_at) with &&)
);

-- Every session is 45 minutes. Applies to new and changed times straight away; older times are
-- brought into line after the bookings table below, then the rule is checked on every row.
alter table public.slots drop constraint if exists slots_valid_length;
alter table public.slots add constraint slots_valid_length
  check (ends_at = starts_at + interval '45 minutes') not valid;

comment on table public.slots is
  'Times an expert is free. Experts add and remove their own open slots; '
  'a slot becomes booked only when its payment is confirmed (confirm_booking_payment()).';

create index if not exists slots_open_starts_idx
  on public.slots (starts_at) where status = 'open';


-- ----------------------------------------------------------------- bookings --

create table if not exists public.bookings (
  id                 uuid primary key default gen_random_uuid(),
  client_id          uuid not null references auth.users (id) on delete cascade,
  expert_id          uuid not null references public.experts (id),
  slot_id            uuid references public.slots (id) on delete set null,
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  mode               text not null
                     check (mode in ('video', 'phone')),
  status             text not null default 'confirmed'
                     check (status in ('confirmed', 'completed', 'cancelled', 'no_show')),
  concern            text check (length(concern) <= 200),
  note               text check (length(note) <= 2000),
  -- A copy of the client's details at the time of booking, for the expert.
  client_name        text not null,
  client_phone       text,
  client_email       text,
  client_age         integer,
  -- Filled in later by the booking-email and Zoom step.
  zoom_meeting_id    text,
  zoom_join_url      text,
  expert_emailed_at  timestamptz,
  client_notified_at timestamptz,
  created_at         timestamptz not null default now()
);

comment on table public.bookings is
  'Booked sessions. Created by hold_slot() when a client starts paying, confirmed by confirm_booking_payment(). Visible to the client who booked and the expert.';

-- The last guard against double booking: one live booking per slot.
create unique index if not exists bookings_one_per_slot
  on public.bookings (slot_id) where status <> 'cancelled';
create index if not exists bookings_client_idx
  on public.bookings (client_id, starts_at desc);

-- No new chat bookings (older rows, if any, are kept: NOT VALID skips them).
alter table public.bookings drop constraint if exists bookings_mode_check;
alter table public.bookings add constraint bookings_mode_check check (mode in ('video', 'phone')) not valid;
create index if not exists bookings_expert_idx
  on public.bookings (expert_id, starts_at desc);


-- ----------------------------------------------------------------- payments --

-- Fees. experts.fee is the expert's fee in rupees for one video session, and
-- experts.voice_fee their fee for one voice call: each expert sets both
-- (Profiles.xlsx, Dec 2026). No voice_fee = no voice calls. Prices are worked
-- out here, never taken from the browser. Fill fees in with fees.sql.
alter table public.experts add column if not exists fee integer
  check (fee is null or fee between 100 and 100000);
alter table public.experts add column if not exists voice_fee integer
  check (voice_fee is null or voice_fee between 100 and 100000);

-- No longer used for prices (each expert has their own voice_fee); kept so nothing that still asks breaks.
create or replace function public.voice_discount()
returns integer
language sql immutable
set search_path = ''
as $$ select 200 $$;

-- How long a time is held for a client while they pay.
create or replace function public.payment_hold()
returns interval
language sql immutable
set search_path = ''
as $$ select interval '10 minutes' $$;

alter table public.bookings add column if not exists amount              integer;  -- in paise
alter table public.bookings add column if not exists currency            text not null default 'INR';
alter table public.bookings add column if not exists payment_status      text not null default 'unpaid';
alter table public.bookings add column if not exists razorpay_order_id   text;
alter table public.bookings add column if not exists razorpay_payment_id text;
alter table public.bookings add column if not exists hold_expires_at     timestamptz;
alter table public.bookings add column if not exists paid_at             timestamptz;

-- pending_payment: time held while the client pays. expired: they didn't pay in
-- time. refund_due: paid, but the time had already gone to someone else.
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('pending_payment', 'expired', 'confirmed', 'completed', 'cancelled', 'no_show', 'refund_due'));
alter table public.bookings drop constraint if exists bookings_payment_status_check;
alter table public.bookings add constraint bookings_payment_status_check
  check (payment_status in ('unpaid', 'paid', 'refunded'));
create unique index if not exists bookings_order_idx
  on public.bookings (razorpay_order_id) where razorpay_order_id is not null;

-- One live booking (or active hold) per slot.
drop index if exists public.bookings_one_per_slot;
create unique index bookings_one_per_slot
  on public.bookings (slot_id) where status not in ('cancelled', 'expired', 'refund_due');

-- Is someone paying for this time right now? (Used by the public listing.)
create or replace function private.slot_is_held(p_slot uuid)
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.slot_id = p_slot and b.status = 'pending_payment' and b.hold_expires_at > now()
  )
$$;

-- Every session is 45 minutes (decided 21 Dec 2026; was 30–35). Open times from now on are set to
-- 45 minutes where nothing else of the expert's is in the way, and removed where something is (the
-- expert adds them again in the portal). Booked times keep their length. Once no time of another
-- length is left, the rule covers every row, old ones included.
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

-- -------------------------------------------------------- booking functions --

-- Book an open slot for the logged-in client. Locks the slot, so two people
-- can never book the same time.
create or replace function public.book_slot(
  p_slot_id uuid,
  p_mode    text,
  p_concern text default null,
  p_note    text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_profile  public.profiles%rowtype;
  v_slot     public.slots%rowtype;
  v_expert   public.experts%rowtype;
  v_phone    text;
  v_booking  public.bookings%rowtype;
begin
  if v_uid is null then
    raise exception 'Please log in to book a session.' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Please complete your profile before booking.';
  end if;

  if p_mode is null or p_mode not in ('video', 'phone') then
    raise exception 'Please choose a session type: video call or voice call.';
  end if;

  if (select count(*) from public.bookings b
      where b.client_id = v_uid and b.status = 'confirmed' and b.starts_at > now())
     >= public.max_upcoming_per_client() then
    raise exception 'You already have % upcoming sessions. Please attend one before booking another.',
      public.max_upcoming_per_client();
  end if;

  select * into v_slot from public.slots where id = p_slot_id for update;
  if not found or v_slot.status <> 'open' or v_slot.starts_at <= now() + public.booking_notice() then
    raise exception 'Sorry, that time is no longer available. Please choose another time.';
  end if;

  select * into v_expert from public.experts where id = v_slot.expert_id;
  if not v_expert.active then
    raise exception 'Sorry, that time is no longer available. Please choose another time.';
  end if;
  if not (p_mode = any (v_expert.modes)) then
    raise exception 'This expert doesn''t offer that type of session. Please choose another.';
  end if;

  update public.slots set status = 'booked' where id = v_slot.id;

  select phone into v_phone from auth.users where id = v_uid;

  insert into public.bookings (
    client_id, expert_id, slot_id, starts_at, ends_at, mode, concern, note,
    client_name, client_phone, client_email, client_age
  ) values (
    v_uid, v_slot.expert_id, v_slot.id, v_slot.starts_at, v_slot.ends_at, p_mode,
    nullif(trim(p_concern), ''), nullif(trim(p_note), ''),
    v_profile.full_name, nullif(v_phone, ''), v_profile.email, v_profile.age
  )
  returning * into v_booking;

  return v_booking;
end $$;

-- Earliest bookable time for each expert, for "Earliest available" on the
-- Experts page.
create or replace function public.next_available()
returns table (slug text, next_at timestamptz)
language sql stable
set search_path = ''
as $$
  select e.slug, min(s.starts_at)
  from public.experts e
  join public.slots s on s.expert_id = e.id
  where e.active
    and s.status = 'open'
    and s.starts_at > now() + public.booking_notice()
    and not private.slot_is_held(s.id)
  group by e.slug
$$;

-- The logged-in expert's own record, or no row if this login isn't an expert.
create or replace function public.my_expert()
returns table (id uuid, slug text, name text, session_minutes integer, modes text[])
language sql stable
set search_path = ''
as $$
  select e.id, e.slug, e.name, e.session_minutes, e.modes
  from public.experts e
  where e.id = private.my_expert_id()
$$;


-- Hold a time for a client while they pay (called by the create-order Edge
-- Function with the project's secret key, never from a browser). Same checks
-- as book_slot(); the booking starts as pending_payment with the price.
create or replace function public.hold_slot(
  p_client  uuid,
  p_slot_id uuid,
  p_mode    text,
  p_concern text default null,
  p_note    text default null
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile  public.profiles%rowtype;
  v_slot     public.slots%rowtype;
  v_expert   public.experts%rowtype;
  v_phone    text;
  v_fee      integer;
  v_booking  public.bookings%rowtype;
begin
  if p_client is null then
    raise exception 'Please log in to book a session.' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = p_client;
  if not found then
    raise exception 'Please complete your profile before booking.';
  end if;

  if p_mode is null or p_mode not in ('video', 'phone') then
    raise exception 'Please choose a session type: video call or voice call.';
  end if;

  -- Holds that ran out, and this client's earlier unfinished checkout.
  update public.bookings set status = 'expired'
  where status = 'pending_payment' and (hold_expires_at <= now() or client_id = p_client);

  if (select count(*) from public.bookings b
      where b.client_id = p_client and b.status = 'confirmed' and b.starts_at > now())
     >= public.max_upcoming_per_client() then
    raise exception 'You already have % upcoming sessions. Please attend one before booking another.',
      public.max_upcoming_per_client();
  end if;

  select * into v_slot from public.slots where id = p_slot_id for update;
  if not found or v_slot.status <> 'open' or v_slot.starts_at <= now() + public.booking_notice() then
    raise exception 'Sorry, that time is no longer available. Please choose another time.';
  end if;
  if private.slot_is_held(v_slot.id) then
    raise exception 'Someone else is booking this time right now. Please choose another time.';
  end if;

  select * into v_expert from public.experts where id = v_slot.expert_id;
  if not v_expert.active then
    raise exception 'Sorry, that time is no longer available. Please choose another time.';
  end if;
  if not (p_mode = any (v_expert.modes)) then
    raise exception 'This expert doesn''t offer that type of session. Please choose another.';
  end if;
  if v_expert.fee is null then
    raise exception 'This expert''s fee isn''t set yet. Please contact us to book.';
  end if;

  if p_mode = 'phone' and v_expert.voice_fee is null then
    raise exception 'This expert''s voice call fee isn''t set yet. Please choose a video call or contact us to book.';
  end if;

  v_fee := case when p_mode = 'phone' then v_expert.voice_fee else v_expert.fee end;

  select phone into v_phone from auth.users where id = p_client;

  insert into public.bookings (
    client_id, expert_id, slot_id, starts_at, ends_at, mode, concern, note,
    client_name, client_phone, client_email, client_age,
    status, amount, currency, payment_status, hold_expires_at
  ) values (
    p_client, v_slot.expert_id, v_slot.id, v_slot.starts_at, v_slot.ends_at, p_mode,
    nullif(trim(p_concern), ''), nullif(trim(p_note), ''),
    v_profile.full_name, nullif(v_phone, ''), v_profile.email, v_profile.age,
    'pending_payment', v_fee * 100, 'INR', 'unpaid', now() + public.payment_hold()
  )
  returning * into v_booking;

  return v_booking;
end $$;

-- Record a successful payment (called by the Edge Functions after checking
-- Razorpay's signature). Confirms the booking if its time is still free;
-- otherwise marks it refund_due so the team can refund it. Safe to call twice.
create or replace function public.confirm_booking_payment(
  p_booking uuid,
  p_order   text,
  p_payment text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking public.bookings%rowtype;
  v_slot    public.slots%rowtype;
begin
  select * into v_booking from public.bookings where id = p_booking for update;
  if not found or v_booking.razorpay_order_id is distinct from p_order then
    raise exception 'Booking not found for this payment.';
  end if;
  if v_booking.payment_status = 'paid' then
    return v_booking.status;
  end if;

  update public.bookings
  set payment_status = 'paid', razorpay_payment_id = p_payment, paid_at = now()
  where id = v_booking.id;

  select * into v_slot from public.slots where id = v_booking.slot_id for update;
  if v_booking.status in ('pending_payment', 'expired') and found and v_slot.status = 'open'
     and not exists (
       select 1 from public.bookings x
       where x.slot_id = v_booking.slot_id and x.id <> v_booking.id
         and x.status not in ('cancelled', 'expired', 'refund_due')
     ) then
    update public.slots set status = 'booked' where id = v_slot.id;
    update public.bookings set status = 'confirmed', hold_expires_at = null where id = v_booking.id;
    return 'confirmed';
  end if;

  update public.bookings set status = 'refund_due', hold_expires_at = null where id = v_booking.id;
  return 'refund_due';
end $$;


-- ------------------------------------------------------- sign-up gatekeeper --

-- Runs before any new login is created (switch it on under Authentication →
-- Hooks → "Before User Created"). Clients sign up with a mobile number.
-- An email login is allowed only for an approved, active expert (or an admin, see admin.sql).
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(event -> 'user' ->> 'email', '')));
  v_phone text := trim(coalesce(event -> 'user' ->> 'phone', ''));
  v_admin boolean := false;
begin
  if v_email = '' and v_phone <> '' then
    return '{}'::jsonb;
  end if;

  if v_email <> '' and exists (
    select 1 from public.experts e where e.email = v_email and e.active
  ) then
    return '{}'::jsonb;
  end if;

  -- Admins (added by admin.sql) may have a login too.
  if v_email <> '' and to_regclass('private.admins') is not null then
    execute 'select exists (select 1 from private.admins a where a.email = $1 and a.active)' into v_admin using v_email;
    if v_admin then
      return '{}'::jsonb;
    end if;
  end if;

  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'This email is not registered with Vishakha Foundation. Please contact us to get access.'
  ));
end $$;


-- ------------------------------------------------------------ booking emails --

-- When a booking is saved, ask the booking-emails Edge Function to email the
-- expert and the client. Only the booking's id is sent; the function looks up
-- the rest itself and records when each email went out, so an email is never
-- sent twice. If the request can't be queued, the booking is still saved.
create extension if not exists pg_net;

create or replace function private.notify_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform net.http_post(
      url := 'https://fhnlpqvegzbwobptpwnh.supabase.co/functions/v1/booking-emails',
      body := jsonb_build_object('booking_id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  exception when others then
    raise warning 'booking email request not queued for %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists bookings_notify on public.bookings;
drop trigger if exists bookings_notify_new on public.bookings;
drop trigger if exists bookings_notify_paid on public.bookings;
create trigger bookings_notify_new
  after insert on public.bookings
  for each row when (new.status = 'confirmed')
  execute function private.notify_booking();
create trigger bookings_notify_paid
  after update of status on public.bookings
  for each row when (new.status = 'confirmed' and old.status is distinct from 'confirmed')
  execute function private.notify_booking();


-- ------------------------------------------------------------- access rules --

alter table public.experts  enable row level security;
alter table public.profiles enable row level security;
alter table public.slots    enable row level security;
alter table public.bookings enable row level security;

-- Start from nothing, then open only what the website needs.
revoke all on table public.experts, public.profiles, public.slots, public.bookings
  from anon, authenticated;

grant usage on schema public to anon, authenticated;
grant usage on schema private to anon, authenticated;

-- experts: anyone may read the public columns of active experts (never email).
grant select (id, slug, name, active, session_minutes, modes, fee, voice_fee) on public.experts to anon, authenticated;
drop policy if exists experts_public_read on public.experts;
create policy experts_public_read on public.experts
  for select to anon, authenticated
  using (active);

-- profiles: a client reads and edits only their own.
grant select on public.profiles to authenticated;
grant insert (id, full_name, email, age, gender, occupation) on public.profiles to authenticated;
grant update (full_name, email, age, gender, occupation) on public.profiles to authenticated;
drop policy if exists profiles_own_read on public.profiles;
create policy profiles_own_read on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists profiles_own_insert on public.profiles;
create policy profiles_own_insert on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));
drop policy if exists profiles_own_update on public.profiles;
create policy profiles_own_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- slots: anyone may see bookable open times; experts manage their own open slots.
grant select on public.slots to anon, authenticated;
grant insert (expert_id, starts_at, ends_at) on public.slots to authenticated;
grant update (starts_at, ends_at) on public.slots to authenticated;
grant delete on public.slots to authenticated;
drop policy if exists slots_public_read on public.slots;
create policy slots_public_read on public.slots
  for select to anon, authenticated
  using (
    status = 'open'
    and starts_at > now() + public.booking_notice()
    and exists (select 1 from public.experts e where e.id = expert_id and e.active)
    and not private.slot_is_held(id)
  );
drop policy if exists slots_expert_read on public.slots;
create policy slots_expert_read on public.slots
  for select to authenticated
  using (expert_id = (select private.my_expert_id()));
drop policy if exists slots_expert_insert on public.slots;
create policy slots_expert_insert on public.slots
  for insert to authenticated
  with check (expert_id = (select private.my_expert_id()) and status = 'open' and starts_at > now());
drop policy if exists slots_expert_update on public.slots;
create policy slots_expert_update on public.slots
  for update to authenticated
  using (expert_id = (select private.my_expert_id()) and status = 'open')
  with check (expert_id = (select private.my_expert_id()) and status = 'open' and starts_at > now());
drop policy if exists slots_expert_delete on public.slots;
create policy slots_expert_delete on public.slots
  for delete to authenticated
  using (expert_id = (select private.my_expert_id()) and status = 'open');

-- bookings: read-only to the client who booked and to the expert. New bookings
-- go through book_slot().
grant select on public.bookings to authenticated;
drop policy if exists bookings_client_read on public.bookings;
create policy bookings_client_read on public.bookings
  for select to authenticated
  using (client_id = (select auth.uid()));
drop policy if exists bookings_expert_read on public.bookings;
create policy bookings_expert_read on public.bookings
  for select to authenticated
  using (expert_id = (select private.my_expert_id()));

-- Functions: nobody may call any of them unless granted below.
revoke all on function
  public.booking_notice(),
  public.max_upcoming_per_client(),
  public.tidy_expert(),
  private.my_expert_id(),
  public.touch_updated_at(),
  public.book_slot(uuid, text, text, text),
  public.next_available(),
  public.my_expert(),
  public.voice_discount(),
  public.payment_hold(),
  private.slot_is_held(uuid),
  public.hold_slot(uuid, uuid, text, text, text),
  public.confirm_booking_payment(uuid, text, text),
  public.hook_before_user_created(jsonb),
  private.notify_booking()
  from public, anon, authenticated;

grant execute on function public.booking_notice()          to anon, authenticated;
grant execute on function public.max_upcoming_per_client() to authenticated;
grant execute on function private.my_expert_id()           to anon, authenticated;
grant execute on function public.next_available()          to anon, authenticated;
grant execute on function public.my_expert()               to authenticated;
grant execute on function private.slot_is_held(uuid)       to anon, authenticated;
grant execute on function public.voice_discount()          to anon, authenticated;
-- Booking now goes through payment: clients can't call book_slot() directly.
-- hold_slot() and confirm_booking_payment() are for the Edge Functions only.
grant execute on function public.hold_slot(uuid, uuid, text, text, text)        to service_role;
grant execute on function public.confirm_booking_payment(uuid, text, text)      to service_role;

-- The booking-emails Edge Function (project secret key = service_role) reads
-- bookings and expert emails, and records when emails and Zoom links are done.
grant usage on schema public to service_role;
grant select on public.bookings, public.experts to service_role;
grant update (expert_emailed_at, client_notified_at, zoom_meeting_id, zoom_join_url) on public.bookings to service_role;
grant select on public.profiles, public.slots to service_role;
grant update (razorpay_order_id) on public.bookings to service_role;

-- Only Supabase Auth may run the sign-up gatekeeper.
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;


-- That's it. Next: Authentication → Hooks → add a "Before User Created" hook,
-- type Postgres, schema public, function hook_before_user_created.
