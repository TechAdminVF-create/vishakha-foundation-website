# Vishakha Foundation website

A static copy of https://vishakha-foundation.netlify.app as it stood on 20 Dec 2026. It has the same pages, URLs, text, images and look. The original is a Next.js app; this copy is plain HTML, CSS and JavaScript with no build step, set up to host on **Vercel**.

## What's in the repo

```
vercel.json           Vercel settings: serve the site/ folder, no build, noindex outside the real domain, blog and database addresses
api/blog.js           the blog pages (/blog and /blog/<article>), built on Vercel from the articles in the database
api/_blog-data.js     generated: the page around the articles, and the starter articles as a fallback
site/                 the website itself (this is what gets deployed)
  index.html          Home
  about/  services/  contact/  book/  team/   (each has index.html)
  team/<slug>/        20 expert profile pages
  404.html
  assets/css/styles.css      all styling (colours/fonts at the top)
  assets/js/main.js          header, splash, animations, modals, video player, forms, team search
  assets/js/book.js          the multi-step booking flow
  assets/js/vf-db.js         connection to Supabase (logins, reads/writes, database functions) via /sb/
  assets/js/expert-login.js  /expert-login: email + password, forgot password, new password from a reset link
  assets/js/expert-portal.js /expert: sessions, availability, add/remove open times, change password
  assets/js/session.js       /session/?id=…: lets the booking's client or expert into its private video room
  assets/images/...          same folder layout as the original /images/
  assets/fonts/              Open Sans (self-hosted, OFL licence)
  assets/videos/             hero-1080p.mp4 + hero-720p.mp4 (home hero loop)
  netlify.toml               only used if you ever host on Netlify instead
tools/
  content.py          every piece of copy (headings, bios, testimonials, experts…) and site settings
  build_site.py       regenerates all HTML pages from content.py
  legal/*.md          text of the Terms of Service, Privacy Policy and Responsible Disclosure Policy pages
  blog/*.md           the three starter articles; new ones are written on the admin page, not here
  shared/             used by both the website and the admin page: the HTML cleaner and the blog's templates
  admin/              sources of the admin page (build_site.py puts them together under SITE["admin_path"])
  icons_sprite.svg    Lucide icons used on the site
supabase/
  setup.sql           database tables, access rules and booking function (paste into Supabase SQL Editor; safe to re-run)
  admin.sql           admin system: who is an admin, the activity record, admin-only views, blog articles and photos (after setup.sql)
  blog-starters.sql   generated: the starter articles for the database (after admin.sql)
  add-experts.sql     template for approving an expert's email for an expert login
  functions/booking-emails/index.ts   Edge Function: emails the expert and client when a booking is saved
  functions/session-join/index.ts     Edge Function: makes the Daily.co room for a booking and a personal pass to enter it
  test-booking.sql    creates (and cleans up) a pretend booking to test the booking emails
  email-templates/    branded Supabase Auth emails (reset password)
SITE-STRUCTURE.md     page-by-page map of the existing site
```

## Deploy on Vercel (vercel.app address, no custom domain)

1. Go to https://vercel.com/new and sign in with GitHub.
2. Under **Import Git Repository**, pick this repo and click **Import**.
3. Leave every setting as it is. `vercel.json` already tells Vercel to serve the `site` folder with no build step.
4. Click **Deploy**. The site goes live at an address like `https://<project-name>.vercel.app`.

After that, every push to `main` redeploys automatically, and other branches get their own preview links.

If the deployed site shows a 404, open **Project → Settings → Build and Deployment**. Set **Framework Preset** to *Other*, and leave **Root Directory** empty (the repo root).

### Before connecting the real domain later

- `vercel.json` sends `X-Robots-Tag: noindex` on every address except `www.vishakhafoundation.co.in`, so search engines index only the real domain, not the vercel.app copy. Pages that should never be indexed (booking, account, expert portal, session) also carry their own noindex tag.
- Decide how the forms should send (next section).
- Fill in the Grievance Officer's email and phone (`SITE["grievance"]` in `tools/content.py`), and have a lawyer review the four policies in `tools/legal/`.

## Admin page and blog

- The admin page shows bookings, experts' times and the activity record, and is where blog articles are written. Nothing on the public site links to it. Its address is `SITE["admin_path"]` in `tools/content.py`; if you change it, change it in `vercel.json` too, then rebuild.
- It asks only for a password. Behind it is one login in Supabase, `SITE["admin_login"]`, which must be the active email in `private.admins`. Expert logins are refused. To replace a lost password, reset that user's password in Supabase.
- **Messages** lists what people send with the Contact and "Request a proposal" forms, with their contact details, until someone marks a message as contacted.
- Clients' names, contact details, concerns and notes never reach the page: the database functions in `supabase/admin.sql` don't return them.
- Articles are stored in `public.posts`, their photos in the `blog` storage bucket. Everything typed or pasted passes through `tools/shared/clean-html.js`, both when it is saved and again when it is shown.
- An article's photo goes behind its title, on its card and in link previews. When an expert wrote the article, their portrait (the one on their profile) stands beside the title.
- A picture that comes with the website, rather than from the admin page, is in `site/assets/images/blog/`. As an article's photo (`cover`) its address is `/sb/storage/v1/object/public/blog/site/<file>`, which `vercel.json` sends to that folder. Browsers keep it for a year, so give a changed picture a new file name.

## Prices

Sessions are one-to-one, 45 minutes, by **video call** or **voice call** (chat sessions were dropped in Dec 2026).
Each expert sets their own fees: `fee=` (video call) and `voice_fee=` (voice call) on their entry in `EXPERTS`
(`tools/content.py`), from Profiles.xlsx (22 Dec 2026). No `voice_fee` means video calls only (`modes`). Experts with `fee=None` show "On request". Fees appear on the
expert cards and profiles, and each step of `/book` (the separate Pricing page was removed on 31 Dec 2026). Rescheduling and refund rules are in
`tools/legal/cancellation-refund.md` (`/cancellation-refund`), which the Terms link to.

## Forms

**Request a proposal** (homepage pop-up and the Schools, Colleges and Corporates pages) and the **Contact** form are saved in the database by `send_proposal()` and `send_message()`. The team reads them on the admin page under Messages (`private.messages`, see `supabase/admin.sql`). No email is involved. If saving fails, the visitor is asked to try again or call.

## Accounts (log in with mobile number + OTP)

**Moving to Supabase (in progress).** The database is defined in `supabase/setup.sql`, hosted in Supabase's Mumbai region:
`experts` (approved emails, never public), `profiles` (client details), `slots` (expert availability) and `bookings`.
Row Level Security is on for every table; bookings are created only through `book_slot()`, which locks the slot so it
can't be double-booked. A "Before User Created" auth hook (`hook_before_user_created`) lets clients sign up with a mobile
number and allows an email login only for an approved, active expert. To onboard an expert: run their line in
`supabase/add-experts.sql`, then create their login under Authentication → Users with "Auto Confirm User" ticked.
Only the Project URL and the publishable key (`sb_publishable_…`) belong in the site's code; never commit a secret key.

**Expert portal (live).** Experts log in at `/expert-login` with their approved email and the password the admin set,
and land on `/expert`: upcoming and past sessions with the client's details, their open times by day, an "Add available
times" form (date, from–to, 45-minute sessions with a 5/10/15-minute break, repeat weekly), and Change password. Times are
India time. The site talks to Supabase only through `/sb/…` on its own domain (a rewrite in `vercel.json`), so a block on
`supabase.co` by an Indian ISP doesn't break it. "Earliest available" on the Experts page and profiles comes from
`next_available()`. Auth emails go out through Resend (custom SMTP, set up 21 Dec) from `no-reply@notifications.vishakhafoundation.co.in`
(Tokyo region, DNS on GoDaddy). The branded password-reset email is `supabase/email-templates/reset-password.html`
(paste into Authentication → Emails → Templates → Reset Password).

**Booking emails.** A trigger on `bookings` (in `setup.sql`) sends the new booking's id to the `booking-emails` Edge
Function (deployed from the dashboard, "Verify JWT" off, secret `RESEND_API_KEY`). It emails the expert (time, session
type, client name, age, concern; contact details and the client's note stay in the portal) and the client if they gave
an email (time, expert, how to join, reschedule contact, helpline). Each email is sent once: the booking is marked
(`expert_emailed_at`, `client_notified_at`) before sending and un-marked if the send fails. Video bookings link both people
to `/session/?id=<booking id>`.

**Session length.** Every counselling session is 45 minutes (`SESSION_MINUTES` in `tools/content.py`; it was 30–35
until 21 Dec 2026). The database accepts only 45-minute open times (`slots_valid_length`), and the portal adds only
45-minute times. `supabase/sessions-45.sql` moves an existing database over: open times become 45 minutes where
nothing is in the way, and the rest are removed.

**Video sessions (Daily.co).** `/session/?id=…` asks the `session-join` Edge Function (deployed from the dashboard,
"Verify JWT" off, secret `DAILY_API_KEY`) for a way in. It checks that the person logged in is the booking's client or
its expert, then creates one private room per booking (`vf-<booking id>`, no recording; only settings that work on Daily's free plan without a card, so no `max_participants` or `geo`) and
a personal pass for them; the expert's pass makes them the host. The room opens 15 minutes before the start and closes
15 minutes after the end, then everyone is removed. Before it opens the page counts down and enters by itself.
Daily's free tier is 10,000 participant-minutes a month (a 30-minute session with two people uses 60).

**Client accounts and booking: two modes.** `"accounts"` in `SITE` (`tools/content.py`) picks one when the site is built.

- `"preview"` (what `main` runs today): `/login`, `/account` and booking are a front-end preview. The one-time code appears
  on screen and the profile and bookings stay in the visitor's browser (`auth.js`, `book.js`). Nothing is paid.
- `"live"` (branch `live-booking`): real accounts and paid bookings, through `vf-db.js`, `auth-live.js`, `book-live.js`.
  1. **Log in with WhatsApp.** `/login` asks Supabase for a code (`/auth/v1/otp`). Supabase's Send SMS hook calls the
     `send-otp` Edge Function, which sends the `login_code` WhatsApp template from the Foundation's number (Meta Cloud API).
     New numbers fill in a short profile (`profiles`). Test numbers set under Authentication → Phone work with no message sent.
  2. **Book.** The booking page shows the expert's real open times (IST) and fee: video at the expert's fee, voice call
     ₹200 less. "Confirm and pay" calls `create-order`, which runs `hold_slot()` (holds the time for 10 minutes as
     `pending_payment`, price worked out in the database, never sent by the browser) and creates a Razorpay order.
  3. **Pay.** Razorpay Checkout opens (UPI, cards, net banking, wallets). On success `confirm-payment` checks Razorpay's
     signature and runs `confirm_booking_payment()`, which confirms the booking, or marks it `refund_due` if the hold had
     lapsed and someone else took the time. The `razorpay-webhook` function does the same from Razorpay's side, so a
     closed tab still ends in a confirmed booking. Booking emails go out only once a booking is confirmed.
  4. **My Account** lists real bookings: Join video session (from 15 minutes before), "your expert will call you" for
     voice calls, amount paid, and refund notes.

  Secrets (Supabase → Edge Functions → Secrets, never in this repo): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
  `RAZORPAY_WEBHOOK_SECRET`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `SEND_SMS_HOOK_SECRETS`. Expert fees are in
  `EXPERTS` (`tools/content.py`); the build writes `supabase/fees.sql` to copy them into the database.

  **Go-live checks.** Opening `/sb/functions/v1/create-order` in a browser shows `{"payments": "live" | "test" | "off"}`
  and `/sb/functions/v1/send-otp` shows whether the hook secret and WhatsApp settings are filled in (never the values).
  `create-order` refuses test keys for bookings that come from www (`LIVE_SITE_HOSTS`), so the live site can never
  confirm a session with a pretend payment.

**Booking times are real in both modes.** In `"preview"`, `/book` shows each expert's open times from the database (`slots`, in IST): only open
times at least 2 hours away (`booking_notice()`), and only the session types the expert offers. Choosing a time sends
a request, which the team confirms by call or email. An expert with no open times online (anyone not yet in the
database) can still be requested with "Request a time", and so can anyone if the times can't be loaded.
Times of another length can't be booked: `supabase/sessions-45.sql` sets them to 45 minutes.

## Preview locally

```bash
cd site && python3 -m http.server 8000
# open http://localhost:8000
```

## Edit and rebuild

Change text or settings in `tools/content.py`, or shared layout in `tools/build_site.py`, then run:

```bash
pip install markdown          # once; used to turn tools/legal/*.md into the policy pages
python3 tools/build_site.py
```

The policy pages are written in `tools/legal/<page>.md`. Each `## 1. Heading` becomes a section in the "On this page" list. `{{email}}`, `{{website}}`, `{{address}}`, `{{phone1}}`, `{{security_email}}` and `{{grievance_block}}` are filled from `SITE` in `content.py`, so contact details only ever need changing in one place.

This rewrites every `.html` file in `site/`. CSS and JS files are edited directly. Commit and push, and Vercel redeploys.

## How this copy differs from the original

- **Images**: every image was captured from the live site. Most are at their original size. The About photo is 1200×900 instead of 1248×936. The wings logo was cut out from Shubhajit's upload (Dec 2026).
- **Forms**: they send by email, as described above.
- **Booking confirmation**: the original's confirmation wasn't tested, to avoid sending a fake booking.
- **Naveen's story pop-up**: this reuses his profile bio. Its subtitle line is assumed.
- **Mobile layout and menu**: the original mobile view wasn't checked. This copy has its own responsive layout and a hamburger menu.
- **Meta description**: rewritten close to the original wording.
