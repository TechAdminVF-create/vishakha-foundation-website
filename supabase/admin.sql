-- =============================================================================
--  Vishakha Foundation: the admin system
--
--  Run after setup.sql: Supabase → SQL Editor → New query → paste → Run.
--  Safe to run again: it adds what is missing and refreshes the rules.
--
--  What it creates
--    private.admins     who may log in as an admin (their email)
--    private.activity   a record of everything that happens: times added or
--                       removed, bookings, payments, articles, new clients
--    public.posts       blog articles written on the admin page
--    storage "blog"     photos for those articles
--    private.messages   what people send with the forms on the website
--    admin_...()        the only way the admin page reads bookings and experts
--
--  Confidential details never leave the database through these functions. No
--  function here returns a client's name, phone, email, age, gender, occupation,
--  concern or note, or an expert's email. A client is only ever "Client 12".
--  Messages from the website's forms are the one exception: the sender wants a
--  reply, so admin_messages() returns their contact details.
-- =============================================================================

create schema if not exists private;


-- ------------------------------------------------------------------- admins --

create table if not exists private.admins (
  email       text primary key
              check (email = lower(trim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  name        text not null check (length(trim(name)) between 2 and 60),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
comment on table private.admins is
  'Who may use the admin page. The password belongs to the login with the same email (Authentication → Users). '
  'To take someone''s access away, set active to false.';

-- Is the logged-in person an admin? Checked against the login itself (its confirmed email), never against
-- anything the browser sends. A login made with a mobile number is never an admin.
create or replace function private.is_admin()
returns boolean
language sql stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.admins a
    join auth.users u on lower(u.email) = a.email
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and coalesce(u.raw_app_meta_data ->> 'provider', 'email') = 'email'
      and a.active
  )
$$;

create or replace function private.admin_name()
returns text
language sql stable
security definer
set search_path = ''
as $$
  select a.name from private.admins a join auth.users u on lower(u.email) = a.email
  where u.id = auth.uid() and a.active
$$;

create or replace function private.require_admin()
returns void
language plpgsql stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'This login doesn''t have admin access.' using errcode = '42501';
  end if;
end $$;

-- The sign-up gatekeeper also lets an admin's email in (same function as in setup.sql).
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
revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;


-- ------------------------------------------------------------ client numbers --

-- Each client gets a number the first time they fill in their profile. The admin page shows only this.
alter table public.profiles add column if not exists client_no bigint generated always as identity;


-- ----------------------------------------------------------------- activity --

create table if not exists private.activity (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  kind        text not null,
  expert_id   uuid references public.experts (id) on delete set null,
  booking_id  uuid references public.bookings (id) on delete set null,
  post_id     uuid,
  client_no   bigint,
  detail      jsonb not null default '{}'::jsonb
);
comment on table private.activity is
  'What happened on the website, newest last. Written by triggers. Holds no names, contact details or notes of clients.';
create index if not exists activity_at_idx     on private.activity (at desc, id desc);
create index if not exists activity_expert_idx on private.activity (expert_id, at desc);
create index if not exists activity_booking_idx on private.activity (booking_id);

-- Recording activity must never stop the thing being recorded: if a line can't be written, a warning is
-- logged and the booking (or the change of times) goes ahead.

-- Up to eight start times, earliest first, from two lists.
create or replace function private.join_times(a jsonb, b jsonb)
returns jsonb
language sql immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(t order by t::timestamptz), '[]'::jsonb)
  from (select distinct t from (
          select jsonb_array_elements_text(coalesce(a, '[]'::jsonb)) as t
          union all
          select jsonb_array_elements_text(coalesce(b, '[]'::jsonb))) u
        order by t limit 8) x
$$;

-- One line per expert for a batch of times. Batches within ten minutes of each other become one line, so
-- "removed 5 times" doesn't fill the page with five lines.
create or replace function private.log_times(
  p_kind text, p_expert uuid, p_count bigint, p_first timestamptz, p_last timestamptz, p_times jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_by   text := case when p_expert = private.my_expert_id() then 'expert' else 'admin' end;
  v_last private.activity%rowtype;
begin
  select * into v_last from private.activity a where a.expert_id = p_expert order by a.id desc limit 1;
  if found and v_last.kind = p_kind and v_last.at > now() - interval '10 minutes'
     and v_last.detail ->> 'by' = v_by then
    update private.activity set at = now(), detail = jsonb_build_object(
      'count', (v_last.detail ->> 'count')::bigint + p_count,
      'first', least((v_last.detail ->> 'first')::timestamptz, p_first),
      'last',  greatest((v_last.detail ->> 'last')::timestamptz, p_last),
      'times', private.join_times(v_last.detail -> 'times', p_times),
      'by', v_by)
    where id = v_last.id;
    return;
  end if;
  insert into private.activity (kind, expert_id, detail)
  values (p_kind, p_expert, jsonb_build_object('count', p_count, 'first', p_first, 'last', p_last, 'times', p_times, 'by', v_by));
end $$;

create or replace function private.log_slots_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare r record;
begin
  begin
    for r in select n.expert_id, count(*) as n, min(n.starts_at) as a, max(n.starts_at) as z,
                    to_jsonb((array_agg(n.starts_at order by n.starts_at))[1:8]) as t
             from changed n group by n.expert_id loop
      perform private.log_times('slots.added', r.expert_id, r.n, r.a, r.z, r.t);
    end loop;
  exception when others then
    raise warning 'activity not recorded (times added): %', sqlerrm;
  end;
  return null;
end $$;

create or replace function private.log_slots_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare r record;
begin
  begin
    for r in select n.expert_id, count(*) as n, min(n.starts_at) as a, max(n.starts_at) as z,
                    to_jsonb((array_agg(n.starts_at order by n.starts_at))[1:8]) as t
             from changed n join public.experts e on e.id = n.expert_id group by n.expert_id loop
      perform private.log_times('slots.removed', r.expert_id, r.n, r.a, r.z, r.t);
    end loop;
  exception when others then
    raise warning 'activity not recorded (times removed): %', sqlerrm;
  end;
  return null;
end $$;

create or replace function private.log_slot_moved()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into private.activity (kind, expert_id, detail)
    values ('slots.moved', new.expert_id, jsonb_build_object('from', old.starts_at, 'to', new.starts_at,
            'by', case when new.expert_id = private.my_expert_id() then 'expert' else 'admin' end));
  exception when others then
    raise warning 'activity not recorded (time moved): %', sqlerrm;
  end;
  return null;
end $$;

drop trigger if exists slots_log_added on public.slots;
create trigger slots_log_added after insert on public.slots
  referencing new table as changed for each statement execute function private.log_slots_added();
drop trigger if exists slots_log_removed on public.slots;
create trigger slots_log_removed after delete on public.slots
  referencing old table as changed for each statement execute function private.log_slots_removed();
drop trigger if exists slots_log_moved on public.slots;
create trigger slots_log_moved after update of starts_at on public.slots
  for each row when (old.starts_at is distinct from new.starts_at) execute function private.log_slot_moved();

create or replace function private.log_booking()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_at   timestamptz := now();
begin
  begin
    if tg_op = 'INSERT' then
      v_kind := case new.status when 'pending_payment' then 'booking.started' when 'confirmed' then 'booking.confirmed' end;
    elsif new.status is distinct from old.status then
      v_kind := case new.status
        when 'confirmed'  then 'booking.confirmed'
        when 'expired'    then 'booking.unpaid'
        when 'refund_due' then 'booking.refund_due'
        when 'cancelled'  then 'booking.cancelled'
        when 'completed'  then 'booking.completed'
        when 'no_show'    then 'booking.no_show' end;
      -- A hold is marked as run out the next time someone looks; record when it really ran out.
      if new.status = 'expired' then v_at := least(coalesce(old.hold_expires_at, now()), now()); end if;
    end if;
    if v_kind is not null then
      insert into private.activity (at, kind, expert_id, booking_id, client_no, detail)
      values (v_at, v_kind, new.expert_id, new.id, (select p.client_no from public.profiles p where p.id = new.client_id),
              jsonb_build_object('mode', new.mode, 'starts_at', new.starts_at, 'amount', new.amount));
    end if;
    if tg_op = 'UPDATE' and new.payment_status = 'refunded' and old.payment_status is distinct from 'refunded' then
      insert into private.activity (kind, expert_id, booking_id, client_no, detail)
      values ('booking.refunded', new.expert_id, new.id, (select p.client_no from public.profiles p where p.id = new.client_id),
              jsonb_build_object('mode', new.mode, 'starts_at', new.starts_at, 'amount', new.amount, 'by', private.admin_name()));
    end if;
  exception when others then
    raise warning 'activity not recorded (booking): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists bookings_log_new on public.bookings;
create trigger bookings_log_new after insert on public.bookings
  for each row execute function private.log_booking();
drop trigger if exists bookings_log_change on public.bookings;
create trigger bookings_log_change after update of status, payment_status on public.bookings
  for each row execute function private.log_booking();

create or replace function private.log_client()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    insert into private.activity (kind, client_no) values ('client.joined', new.client_no);
  exception when others then
    raise warning 'activity not recorded (new client): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists profiles_log_new on public.profiles;
create trigger profiles_log_new after insert on public.profiles
  for each row execute function private.log_client();

create or replace function private.log_expert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    if tg_op = 'INSERT' then
      insert into private.activity (kind, expert_id, detail)
      values ('expert.added', new.id, jsonb_build_object('fee', new.fee, 'voice_fee', new.voice_fee));
    else
      if new.active is distinct from old.active then
        insert into private.activity (kind, expert_id) values (case when new.active then 'expert.on' else 'expert.off' end, new.id);
      end if;
      if new.fee is distinct from old.fee or new.voice_fee is distinct from old.voice_fee or new.modes is distinct from old.modes then
        insert into private.activity (kind, expert_id, detail)
        values ('expert.fee', new.id, jsonb_build_object('fee', new.fee, 'voice_fee', new.voice_fee, 'modes', new.modes,
                'old_fee', old.fee, 'old_voice_fee', old.voice_fee));
      end if;
    end if;
  exception when others then
    raise warning 'activity not recorded (expert): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists experts_log on public.experts;
create trigger experts_log after insert or update on public.experts
  for each row execute function private.log_expert();


-- --------------------------------------------------------------------- blog --

create table if not exists public.posts (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique
                check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 90),
  title         text not null check (length(trim(title)) between 3 and 160),
  summary       text not null default '' check (length(summary) <= 320),
  category      text not null default 'tips' check (category in ('tips', 'guidance', 'stories')),
  author        text not null default 'team' check (author ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  body          text not null default '' check (length(body) <= 300000),
  cover         text check (cover is null or (cover ~ '^/sb/storage/v1/object/public/blog/[A-Za-z0-9/_.-]+$' and cover !~ '[.][.]')),
  cover_alt     text not null default '' check (length(cover_alt) <= 200),
  icon          text check (icon is null or icon ~ '^[a-z0-9-]{2,40}$'),
  status        text not null default 'draft' check (status in ('draft', 'published')),
  words         integer generated always as (   -- for "3 min read"
                  coalesce(array_length(regexp_split_to_array(trim(regexp_replace(body, '<[^>]*>', ' ', 'g')), '[[:space:]]+'), 1), 0)) stored,
  published_at  timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint posts_ready_to_publish check (
    status = 'draft' or (length(trim(summary)) >= 10 and length(body) >= 50 and published_at is not null))
);
comment on table public.posts is
  'Blog articles. Written on the admin page. The website shows only published ones; body is simple HTML that the website cleans again before showing.';
create index if not exists posts_published_idx on public.posts (published_at desc) where status = 'published';

create or replace function private.tidy_post()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title      := trim(new.title);
  new.summary    := trim(new.summary);
  new.slug       := lower(trim(new.slug));
  new.updated_at := now();
  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;
  return new;
end $$;
drop trigger if exists posts_tidy on public.posts;
create trigger posts_tidy before insert or update on public.posts
  for each row execute function private.tidy_post();

create or replace function private.log_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_row  public.posts%rowtype;
begin
  begin
    if tg_op = 'DELETE' then v_row := old; else v_row := new; end if;
    if tg_op = 'INSERT' then
      v_kind := case when new.status = 'published' then 'post.published' else 'post.drafted' end;
    elsif tg_op = 'DELETE' then
      v_kind := 'post.deleted';
    elsif new.status = 'published' and old.status <> 'published' then
      v_kind := 'post.published';
    elsif new.status = 'draft' and old.status = 'published' then
      v_kind := 'post.unpublished';
    elsif new.status = 'published'
      and (new.title, new.summary, new.body, new.category, new.author, new.cover) is distinct from
          (old.title, old.summary, old.body, old.category, old.author, old.cover)
      and not exists (select 1 from private.activity a where a.post_id = new.id
                      and a.kind in ('post.updated', 'post.published') and a.at > now() - interval '10 minutes') then
      v_kind := 'post.updated';
    end if;
    if v_kind is not null then
      insert into private.activity (kind, post_id, detail)
      values (v_kind, v_row.id, jsonb_build_object('title', v_row.title, 'slug', v_row.slug, 'by', private.admin_name()));
    end if;
  exception when others then
    raise warning 'activity not recorded (article): %', sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists posts_log on public.posts;
create trigger posts_log after insert or update or delete on public.posts
  for each row execute function private.log_post();

alter table public.posts enable row level security;
revoke all on table public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;
grant insert (slug, title, summary, category, author, body, cover, cover_alt, icon, status) on public.posts to authenticated;
grant update (slug, title, summary, category, author, body, cover, cover_alt, icon, status) on public.posts to authenticated;
grant delete on public.posts to authenticated;
drop policy if exists posts_public_read on public.posts;
create policy posts_public_read on public.posts
  for select to anon, authenticated
  using (status = 'published' and published_at <= now());
drop policy if exists posts_admin_all on public.posts;
create policy posts_admin_all on public.posts
  for all to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- Photos for articles: anyone can see them, only an admin can add or remove them.
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('blog', 'blog', true, 4194304, array['image/webp', 'image/jpeg', 'image/png'])
  on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
exception when others then
  raise notice 'The photo folder could not be made here: %', sqlerrm;
end $$;
do $$
begin
  drop policy if exists "vf blog photos: admin adds" on storage.objects;
  create policy "vf blog photos: admin adds" on storage.objects
    for insert to authenticated with check (bucket_id = 'blog' and (select private.is_admin()));
  drop policy if exists "vf blog photos: admin sees" on storage.objects;
  create policy "vf blog photos: admin sees" on storage.objects
    for select to authenticated using (bucket_id = 'blog' and (select private.is_admin()));
  drop policy if exists "vf blog photos: admin removes" on storage.objects;
  create policy "vf blog photos: admin removes" on storage.objects
    for delete to authenticated using (bucket_id = 'blog' and (select private.is_admin()));
exception when others then
  raise notice 'The rules for photos could not be set here: %', sqlerrm;
end $$;


-- --------------------------------------------- what the admin page can read --

-- Holds that ran out are marked as "not paid", so the lists are right. A late payment still goes through:
-- confirm_booking_payment() accepts it as long as the time is free.
create or replace function private.close_old_holds()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.bookings set status = 'expired'
  where status = 'pending_payment' and hold_expires_at < now() - interval '1 minute'
$$;

-- One booking, without anything confidential.
create or replace function private.booking_json(b public.bookings)
returns jsonb
language sql stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', b.id,
    'ref', 'VF-' || upper(substr(replace(b.id::text, '-', ''), 1, 6)),
    'expert', e.slug,
    'expert_name', e.name,
    'client', (select p.client_no from public.profiles p where p.id = b.client_id),
    'visit', (select count(*) from public.bookings x
              where x.client_id = b.client_id and x.status in ('confirmed', 'completed', 'no_show')
                and (x.starts_at, x.id) <= (b.starts_at, b.id)),
    'starts_at', b.starts_at,
    'ends_at', b.ends_at,
    'mode', b.mode,
    'status', b.status,
    'paid', b.payment_status,
    'amount', b.amount,
    'created_at', b.created_at,
    'paid_at', b.paid_at,
    'hold_until', case when b.status = 'pending_payment' then b.hold_expires_at end,
    'expert_emailed', b.expert_emailed_at is not null,
    'client_emailed', b.client_notified_at is not null,
    -- Needed to find the payment in Razorpay, so shown only when money may have to go back.
    'payment_ref', case when b.payment_status <> 'unpaid' and b.status in ('refund_due', 'cancelled') then b.razorpay_payment_id end
  )
  from public.experts e where e.id = b.expert_id
$$;

-- The logged-in admin and the experts who can be booked, or null. p_login records the log-in, so an unexpected
-- one can be noticed.
create or replace function public.admin_me(p_login boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then return null; end if;
  if p_login then
    insert into private.activity (kind, detail) values ('admin.signed_in', jsonb_build_object('by', private.admin_name()));
  end if;
  return jsonb_build_object('name', private.admin_name(),
    'experts', (select coalesce(jsonb_agg(jsonb_build_object('slug', e.slug, 'name', e.name) order by e.name), '[]') from public.experts e where e.active));
end $$;

create or replace function public.admin_overview()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  tz       constant text := 'Asia/Kolkata';
  v_today  date := (now() at time zone tz)::date;
  t0       timestamptz := v_today::timestamp at time zone tz;                     -- today, 00:00 in India
  v_month  timestamptz := date_trunc('month', now() at time zone tz) at time zone tz;
  v_prev   timestamptz := (date_trunc('month', now() at time zone tz) - interval '1 month') at time zone tz;
begin
  perform private.require_admin();
  perform private.close_old_holds();
  return jsonb_build_object(
    'now', now(),
    'counts', jsonb_build_object(
      'today',        (select count(*) from public.bookings where status in ('confirmed', 'completed', 'no_show') and starts_at >= t0 and starts_at < t0 + interval '1 day'),
      'today_left',   (select count(*) from public.bookings where status = 'confirmed' and ends_at > now() and starts_at < t0 + interval '1 day'),
      'upcoming',     (select count(*) from public.bookings where status = 'confirmed' and ends_at > now()),
      'booked_7d',    (select count(*) from public.bookings where status in ('confirmed', 'completed', 'no_show') and created_at >= t0 - interval '6 days'),
      'booked_prev',  (select count(*) from public.bookings where status in ('confirmed', 'completed', 'no_show') and created_at >= t0 - interval '13 days' and created_at < t0 - interval '6 days'),
      'money',        (select coalesce(sum(amount), 0) from public.bookings where payment_status = 'paid' and status in ('confirmed', 'completed', 'no_show') and paid_at >= v_month),
      'money_prev',   (select coalesce(sum(amount), 0) from public.bookings where payment_status = 'paid' and status in ('confirmed', 'completed', 'no_show') and paid_at >= v_prev and paid_at < v_month),
      'open_7d',      (select count(*) from public.slots s join public.experts e on e.id = s.expert_id and e.active
                       where s.status = 'open' and s.starts_at > now() + public.booking_notice() and s.starts_at < t0 + interval '7 days'),
      'open_experts', (select count(distinct s.expert_id) from public.slots s join public.experts e on e.id = s.expert_id and e.active
                       where s.status = 'open' and s.starts_at > now() + public.booking_notice() and s.starts_at < t0 + interval '7 days'),
      'clients',      (select count(*) from public.profiles),
      'clients_7d',   (select count(*) from public.profiles where created_at >= t0 - interval '6 days'),
      'refunds',      (select count(*) from public.bookings where status = 'refund_due' and payment_status = 'paid')
    ),
    'attention', jsonb_build_object(
      'refunds',  (select coalesce(jsonb_agg(private.booking_json(b) order by b.paid_at), '[]') from public.bookings b
                   where b.status = 'refund_due' and b.payment_status = 'paid'),
      'no_times', (select coalesce(jsonb_agg(e.slug order by e.name), '[]') from public.experts e
                   where e.active and not exists (select 1 from public.slots s where s.expert_id = e.id
                     and s.starts_at > now() and s.starts_at < t0 + interval '7 days')),
      'no_login', (select coalesce(jsonb_agg(e.slug order by e.name), '[]') from public.experts e
                   where e.active and not exists (select 1 from auth.users u where lower(u.email) = e.email and u.email_confirmed_at is not null)),
      'no_email', (select coalesce(jsonb_agg(private.booking_json(b) order by b.starts_at), '[]') from public.bookings b
                   where b.status = 'confirmed' and b.starts_at > now() and b.expert_emailed_at is null
                     and coalesce(b.paid_at, b.created_at) < now() - interval '10 minutes')
    ),
    'days', (select jsonb_agg(jsonb_build_object('d', d::date,
                'paid',   (select count(*) from public.bookings b where b.status in ('confirmed', 'completed', 'no_show', 'cancelled', 'refund_due') and b.payment_status <> 'unpaid'
                             and (b.created_at at time zone tz)::date = d::date),
                'unpaid', (select count(*) from public.bookings b where b.status in ('expired', 'pending_payment')
                             and (b.created_at at time zone tz)::date = d::date)) order by d)
             from generate_series(v_today - 29, v_today, interval '1 day') d),
    'next', (select coalesce(jsonb_agg(j order by s), '[]') from (
               select private.booking_json(b) as j, b.starts_at as s from public.bookings b
               where b.status = 'confirmed' and b.ends_at > now() order by b.starts_at limit 6) x)
  );
end $$;

create or replace function public.admin_bookings(
  p_view   text    default 'upcoming',
  p_expert text    default null,
  p_limit  integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expert uuid;
  v_rows   jsonb;
begin
  perform private.require_admin();
  perform private.close_old_holds();
  if p_expert is not null then
    select id into v_expert from public.experts where slug = p_expert;
    if v_expert is null then v_expert := '00000000-0000-0000-0000-000000000000'; end if;
  end if;
  p_limit := least(greatest(coalesce(p_limit, 50), 1), 200);
  p_offset := greatest(coalesce(p_offset, 0), 0);

  select coalesce(jsonb_agg(private.booking_json(b) order by o), '[]') into v_rows
  from (
    select b as b, row_number() over (order by
             case when p_view = 'upcoming' then b.starts_at end asc,
             case when p_view = 'past' then b.starts_at end desc,
             b.created_at desc) as o
    from public.bookings b
    where (v_expert is null or b.expert_id = v_expert)
      and case p_view
            when 'upcoming'  then b.status = 'confirmed' and b.ends_at > now()
            when 'past'      then b.status in ('completed', 'no_show') or (b.status = 'confirmed' and b.ends_at <= now())
            when 'unpaid'    then b.status in ('expired', 'pending_payment')
            when 'cancelled' then b.status = 'cancelled'
            when 'refunds'   then b.status = 'refund_due'
            else true end
    order by o
    limit p_limit offset p_offset
  ) q;

  return jsonb_build_object(
    'rows', v_rows,
    'totals', (select jsonb_build_object(
        'upcoming',  count(*) filter (where b.status = 'confirmed' and b.ends_at > now()),
        'past',      count(*) filter (where b.status in ('completed', 'no_show') or (b.status = 'confirmed' and b.ends_at <= now())),
        'unpaid',    count(*) filter (where b.status in ('expired', 'pending_payment')),
        'cancelled', count(*) filter (where b.status = 'cancelled'),
        'refunds',   count(*) filter (where b.status = 'refund_due'),
        'all',       count(*))
      from public.bookings b where v_expert is null or b.expert_id = v_expert)
  );
end $$;

-- One booking with everything that happened to it.
create or replace function public.admin_booking(p_booking uuid)
returns jsonb
language plpgsql stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select private.booking_json(b) || jsonb_build_object(
      'expert_emailed_at', b.expert_emailed_at,
      'client_emailed_at', b.client_notified_at,
      'steps', (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'kind', a.kind) order by a.at, a.id), '[]')
                from private.activity a where a.booking_id = b.id))
    from public.bookings b where b.id = p_booking
  );
end $$;

create or replace function public.admin_experts()
returns jsonb
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  tz constant text := 'Asia/Kolkata';
  t0 timestamptz := ((now() at time zone tz)::date)::timestamp at time zone tz;
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'slug', e.slug, 'name', e.name, 'active', e.active,
      'fee', e.fee, 'voice_fee', e.voice_fee, 'modes', e.modes, 'added_at', e.created_at,
      'login', u.id is not null,
      'last_login', u.last_sign_in_at,
      'own_password', coalesce((u.raw_user_meta_data ->> 'password_changed')::boolean, false),
      'open_14d',  (select count(*) from public.slots s where s.expert_id = e.id and s.status = 'open'
                      and s.starts_at > now() + public.booking_notice() and s.starts_at < t0 + interval '14 days'),
      'next_open', (select min(s.starts_at) from public.slots s where s.expert_id = e.id and s.status = 'open'
                      and s.starts_at > now() + public.booking_notice()),
      'upcoming',  (select count(*) from public.bookings b where b.expert_id = e.id and b.status = 'confirmed' and b.ends_at > now()),
      'next_session', (select min(b.starts_at) from public.bookings b where b.expert_id = e.id and b.status = 'confirmed' and b.ends_at > now()),
      'done',      (select count(*) from public.bookings b where b.expert_id = e.id
                      and (b.status in ('completed', 'no_show') or (b.status = 'confirmed' and b.ends_at <= now()))),
      'last_change', (select jsonb_build_object('at', a.at, 'kind', a.kind, 'count', a.detail -> 'count', 'by', a.detail ->> 'by')
                      from private.activity a where a.expert_id = e.id and a.kind like 'slots.%' order by a.at desc, a.id desc limit 1)
    ) order by e.name), '[]')
    from public.experts e
    left join auth.users u on lower(u.email) = e.email and u.email_confirmed_at is not null
  );
end $$;

-- Every expert's times for a range of days: open, being paid for, or booked.
create or replace function public.admin_times(p_from date default null, p_days integer default 7, p_expert text default null)
returns jsonb
language plpgsql stable
security definer
set search_path = ''
as $$
declare
  tz constant text := 'Asia/Kolkata';
  t0 timestamptz := coalesce(p_from, (now() at time zone tz)::date)::timestamp at time zone tz;
  t1 timestamptz := (coalesce(p_from, (now() at time zone tz)::date) + least(greatest(coalesce(p_days, 7), 1), 35))::timestamp at time zone tz;
begin
  perform private.require_admin();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'e', e.slug, 's', s.starts_at,
        'st', case when b.id is not null and b.status <> 'pending_payment' then 'booked'
                   when b.id is not null then 'paying'
                   when s.status = 'booked' then 'blocked'
                   else 'open' end,
        'id', b.id,
        'mode', b.mode,
        'client', (select p.client_no from public.profiles p where p.id = b.client_id)
      ) order by s.starts_at), '[]')
    from public.slots s
    join public.experts e on e.id = s.expert_id
    left join lateral (
      select x.* from public.bookings x
      where x.slot_id = s.id
        and (x.status in ('confirmed', 'completed', 'no_show') or (x.status = 'pending_payment' and x.hold_expires_at > now()))
      order by (x.status = 'pending_payment'), x.created_at desc limit 1) b on true
    where s.starts_at >= t0 and s.starts_at < t1
      and (p_expert is null or e.slug = p_expert)
  );
end $$;

create or replace function public.admin_activity(
  p_group     text        default null,   -- bookings | times | blog | people, or null for everything
  p_expert    text        default null,
  p_before    timestamptz default null,   -- for "Show older": the last line's time and id
  p_before_id bigint      default null,
  p_limit     integer     default 40
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  perform private.close_old_holds();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', a.id, 'at', a.at, 'kind', a.kind,
        'expert', e.slug, 'expert_name', e.name, 'client', a.client_no,
        'post_id', p.id, 'booking', b.id,
        'detail', a.detail) order by a.at desc, a.id desc), '[]')
    from (
      select x.* from private.activity x
      where (p_before is null or (x.at, x.id) < (p_before, coalesce(p_before_id, 0)))
        -- once a booking is paid for or runs out it has a line saying so; "is paying" would only repeat it
        and not (x.kind = 'booking.started' and exists (select 1 from public.bookings y where y.id = x.booking_id and y.status <> 'pending_payment'))
        and (p_expert is null or x.expert_id = (select id from public.experts where slug = p_expert))
        and case p_group
              when 'bookings' then x.kind like 'booking.%'
              when 'times'    then x.kind like 'slots.%'
              when 'blog'     then x.kind like 'post.%'
              when 'people'   then x.kind like 'client.%' or x.kind like 'expert.%' or x.kind like 'admin.%'
              else true end
      order by x.at desc, x.id desc
      limit least(greatest(coalesce(p_limit, 40), 1), 200)
    ) a
    left join public.experts  e on e.id = a.expert_id
    left join public.bookings b on b.id = a.booking_id
    left join public.posts    p on p.id = a.post_id
  );
end $$;

-- After refunding in Razorpay: note it here, so the booking leaves the "to refund" list.
create or replace function public.admin_mark_refunded(p_booking uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v public.bookings%rowtype;
begin
  perform private.require_admin();
  select * into v from public.bookings where id = p_booking for update;
  if not found then raise exception 'We couldn''t find that booking.'; end if;
  if v.payment_status <> 'paid' or v.status not in ('refund_due', 'cancelled') then
    raise exception 'Only a paid booking that was cancelled, or is waiting for a refund, can be marked as refunded.';
  end if;
  update public.bookings set payment_status = 'refunded',
         status = case when status = 'refund_due' then 'cancelled' else status end
  where id = v.id returning * into v;
  return private.booking_json(v);
end $$;


-- ------------------------------------------------------------- access rules --

alter table private.admins   enable row level security;   -- no policies: nobody reads these two directly
alter table private.activity enable row level security;
revoke all on table private.admins, private.activity from public, anon, authenticated;

grant usage on schema private to authenticated;
revoke all on function
  private.is_admin(), private.admin_name(), private.require_admin(), private.close_old_holds(),
  private.booking_json(public.bookings), private.join_times(jsonb, jsonb),
  private.log_times(text, uuid, bigint, timestamptz, timestamptz, jsonb),
  private.log_slots_added(), private.log_slots_removed(), private.log_slot_moved(), private.log_booking(),
  private.log_client(), private.log_expert(), private.tidy_post(), private.log_post()
  from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;   -- used by the rules on posts and photos

revoke all on function
  public.admin_me(boolean), public.admin_overview(), public.admin_bookings(text, text, integer, integer),
  public.admin_booking(uuid), public.admin_experts(), public.admin_times(date, integer, text),
  public.admin_activity(text, text, timestamptz, bigint, integer), public.admin_mark_refunded(uuid)
  from public, anon, authenticated;
grant execute on function
  public.admin_me(boolean), public.admin_overview(), public.admin_bookings(text, text, integer, integer),
  public.admin_booking(uuid), public.admin_experts(), public.admin_times(date, integer, text),
  public.admin_activity(text, text, timestamptz, bigint, integer), public.admin_mark_refunded(uuid)
  to authenticated;                                              -- each one checks for an admin first


-- ---------------------------------------------------------------- messages --

-- What people send with the forms on the website: "Request a proposal" (kind proposal) and the Contact page (kind
-- contact). The website can only add one, through send_proposal() and send_message(); only an admin can read them,
-- through admin_messages().
create table if not exists private.messages (
  id            bigint generated always as identity primary key,
  at            timestamptz not null default now(),
  kind          text not null check (kind in ('proposal', 'contact')),
  name          text not null check (length(name) between 1 and 120),
  email         text not null check (length(email) <= 200 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  phone         text not null check (length(phone) between 6 and 40),
  message       text not null default '' check (length(message) <= 4000),
  org_type      text check (length(org_type) between 1 and 60),       -- these four: proposal requests only
  organisation  text check (length(organisation) between 1 and 200),
  designation   text check (length(designation) between 1 and 120),
  requirement   text check (length(requirement) between 1 and 500),
  age           text check (length(age) <= 10),                       -- these three: the Contact page only
  occupation    text check (length(occupation) <= 120),
  gender        text check (length(gender) <= 40),
  contacted_at  timestamptz,
  contacted_by  text,
  constraint messages_complete check (case kind
    when 'proposal' then num_nulls(org_type, organisation, designation, requirement) = 0
    else message <> '' end)
);
comment on table private.messages is
  'Messages from the website''s "Request a proposal" and Contact forms. contacted_at is set when an admin marks one as contacted.';
create index if not exists messages_at_idx on private.messages (at desc, id desc);
alter table private.messages enable row level security;   -- no policies: nobody reads it directly
revoke all on table private.messages from public, anon, authenticated;

-- Saves one message. The limits keep a robot from filling the table.
create or replace function private.save_message(p_kind text, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v private.messages%rowtype;
begin
  select * into v from jsonb_populate_record(null::private.messages,
    (select jsonb_object_agg(k, nullif(trim(x), '')) from jsonb_each_text(p) as t(k, x)));
  v.email := lower(v.email);
  v.message := coalesce(v.message, '');
  -- The same message again within ten minutes (a second click): it is already saved.
  if exists (select 1 from private.messages m where m.at > now() - interval '10 minutes' and m.kind = p_kind and m.email = v.email
             and m.message = v.message and m.organisation is not distinct from v.organisation
             and m.requirement is not distinct from v.requirement) then
    return;
  end if;
  if (select count(*) from private.messages m where m.at > now() - interval '1 hour' and m.email = v.email) >= 5
     or (select count(*) from private.messages m where m.at > now() - interval '1 hour') >= 60 then
    raise exception 'Too many messages were sent just now. Please try again later, or call us.';
  end if;
  insert into private.messages (kind, name, email, phone, message, org_type, organisation, designation, requirement, age, occupation, gender)
  values (p_kind, v.name, v.email, v.phone, v.message, v.org_type, v.organisation, v.designation, v.requirement, v.age, v.occupation, v.gender);
exception when check_violation or not_null_violation then
  raise exception 'Please check the details you entered and try again.';
end $$;

create or replace function public.send_proposal(
  p_type text, p_organisation text, p_name text, p_designation text,
  p_email text, p_phone text, p_requirement text, p_message text default ''
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.save_message('proposal', jsonb_build_object('org_type', p_type, 'organisation', p_organisation, 'name', p_name,
    'designation', p_designation, 'email', p_email, 'phone', p_phone, 'requirement', p_requirement, 'message', p_message))
$$;

create or replace function public.send_message(
  p_name text, p_email text, p_phone text, p_message text,
  p_age text default '', p_occupation text default '', p_gender text default ''
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.save_message('contact', jsonb_build_object('name', p_name, 'email', p_email, 'phone', p_phone,
    'message', p_message, 'age', p_age, 'occupation', p_occupation, 'gender', p_gender))
$$;

create or replace function public.admin_messages(p_view text default 'new', p_limit integer default 50)
returns jsonb
language plpgsql stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'rows', (select coalesce(jsonb_agg(to_jsonb(x) order by x.at desc, x.id desc), '[]') from (
               select m.* from private.messages m
               where case p_view when 'new' then m.contacted_at is null when 'contacted' then m.contacted_at is not null else true end
               order by m.at desc, m.id desc
               limit least(greatest(coalesce(p_limit, 50), 1), 500)) x),
    'totals', (select jsonb_build_object(
                 'new',       count(*) filter (where m.contacted_at is null),
                 'contacted', count(*) filter (where m.contacted_at is not null),
                 'all',       count(*)) from private.messages m));
end $$;

-- Mark a message as contacted, or put it back with the new ones.
create or replace function public.admin_message_contacted(p_id bigint, p_contacted boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v private.messages%rowtype;
begin
  perform private.require_admin();
  update private.messages m set
    contacted_at = case when p_contacted then coalesce(m.contacted_at, now()) end,
    contacted_by = case when p_contacted then coalesce(m.contacted_by, private.admin_name()) end
  where m.id = p_id returning * into v;
  if not found then raise exception 'We couldn''t find that message.'; end if;
  return to_jsonb(v);
end $$;

revoke all on function
  private.save_message(text, jsonb),
  public.send_proposal(text, text, text, text, text, text, text, text),
  public.send_message(text, text, text, text, text, text, text),
  public.admin_messages(text, integer), public.admin_message_contacted(bigint, boolean)
  from public, anon, authenticated;
grant execute on function
  public.send_proposal(text, text, text, text, text, text, text, text),
  public.send_message(text, text, text, text, text, text, text)
  to anon, authenticated;
grant execute on function public.admin_messages(text, integer), public.admin_message_contacted(bigint, boolean)
  to authenticated;                                              -- each one checks for an admin first


-- ------------------------------------------------------ what happened so far --

-- The first time this runs, fill the activity list from what is already in the database.
do $$
begin
  if exists (select 1 from private.activity) then return; end if;

  insert into private.activity (at, kind, expert_id, detail)
  select e.created_at, 'expert.added', e.id, jsonb_build_object('fee', e.fee, 'voice_fee', e.voice_fee) from public.experts e;

  insert into private.activity (at, kind, expert_id, detail)
  select s.created_at, 'slots.added', s.expert_id,
         jsonb_build_object('count', count(*), 'first', min(s.starts_at), 'last', max(s.starts_at),
                            'times', to_jsonb((array_agg(s.starts_at order by s.starts_at))[1:8]), 'by', 'expert')
  from public.slots s group by s.expert_id, s.created_at;

  insert into private.activity (at, kind, client_no) select p.created_at, 'client.joined', p.client_no from public.profiles p;

  insert into private.activity (at, kind, expert_id, booking_id, client_no, detail)
  select x.at, x.kind, b.expert_id, b.id, (select p.client_no from public.profiles p where p.id = b.client_id),
         jsonb_build_object('mode', b.mode, 'starts_at', b.starts_at, 'amount', b.amount)
  from public.bookings b
  cross join lateral (values
    (b.created_at, case when b.amount is null then 'booking.confirmed' else 'booking.started' end),
    (b.paid_at, case when b.status in ('confirmed', 'completed', 'no_show', 'cancelled') and b.payment_status <> 'unpaid' then 'booking.confirmed' end),
    (b.paid_at, case when b.status = 'refund_due' then 'booking.refund_due' end),
    (b.hold_expires_at, case when b.status = 'expired' then 'booking.unpaid' end)
  ) as x(at, kind)
  where x.at is not null and x.kind is not null
  order by x.at;
end $$;
