// Vishakha Foundation: booking-emails (Supabase Edge Function)
//
// Called by the database (trigger bookings_notify in supabase/setup.sql) whenever a booking is saved, with
// { "booking_id": "<uuid>" }. It emails the expert and, if they gave an email address, the client.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor → name it "booking-emails" → paste this
// file → Deploy. Then open the function's details and switch OFF "Verify JWT" (the database calls it without a
// login token). Secret needed (Edge Functions → Secrets): RESEND_API_KEY. Optional: SITE_URL.
//
// Video sessions link to the website's /session page, which lets in only the booking's client and expert
// (see the session-join function).
//
// Safe to call more than once: before sending, it marks the booking as emailed (expert_emailed_at /
// client_notified_at) only if it wasn't already, so each email goes out once. Anyone calling it can at most cause
// the first, normal email for a real booking. It never reveals booking details in its response.

const FROM = "Vishakha Foundation <no-reply@notifications.vishakhafoundation.co.in>";
const REPLY_TO = "hr@vishakhafoundation.in";
const HELP_PHONE = "+91 70166 48075";
const TZ = "Asia/Kolkata";
const SITE_URL = (Deno.env.get("SITE_URL") || "https://vishakha-foundation-website.vercel.app").replace(/\/$/, "");
const MODES: Record<string, string> = { video: "Video call", phone: "Phone call", chat: "Chat session" };

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

// ---------------------------------------------------------------- database (as service_role, via the secret key)
function secretKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    if (keys.default) return keys.default;
  } catch (_) { /* fall through to the legacy key */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

// deno-lint-ignore no-explicit-any
async function db(path: string, opts: { method?: string; body?: Row; prefer?: string } = {}): Promise<any> {
  const key = secretKey();
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers.Authorization = "Bearer " + key; // legacy service_role JWT
  if (opts.prefer) headers.Prefer = opts.prefer;
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    method: opts.method || "GET",
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error("database " + res.status + ": " + text.slice(0, 300));
  return text ? JSON.parse(text) : null;
}

// Mark a booking as emailed (column = expert_emailed_at or client_notified_at) if nobody has yet.
// Returns true only for the one call that wins, so the email is sent exactly once.
async function claim(id: string, column: string): Promise<boolean> {
  const rows = await db(`bookings?id=eq.${id}&${column}=is.null`, {
    method: "PATCH", body: { [column]: new Date().toISOString() }, prefer: "return=representation",
  });
  return Array.isArray(rows) && rows.length === 1;
}
async function unclaim(id: string, column: string): Promise<void> {
  await db(`bookings?id=eq.${id}`, { method: "PATCH", body: { [column]: null } });
}

// ---------------------------------------------------------------- email
async function send(to: string, subject: string, html: string, text: string, idempotencyKey: string): Promise<void> {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + Deno.env.get("RESEND_API_KEY"),
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({ from: FROM, to: [to], reply_to: REPLY_TO, subject, html, text }),
  });
  if (!res.ok) throw new Error("resend " + res.status + ": " + (await res.text()).slice(0, 300));
}

function esc(s: unknown): string {
  const map: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(s ?? "").replace(/[&<>"']/g, (c) => map[c]);
}
function when(b: Row) {
  const s = new Date(b.starts_at), e = new Date(b.ends_at);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(s);
  const short = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" }).format(s);
  const t = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  return { day, short, start: t.format(s), range: t.format(s) + " – " + t.format(e) + " IST" };
}
function phoneLabel(p: unknown): string {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 12 && d.startsWith("91") ? "+91 " + d.slice(2, 7) + " " + d.slice(7) : (d ? "+" + d : "");
}

function layout(title: string, intro: string, rows: [string, string][], after: string): string {
  const table = rows.filter((r) => r[1]).map(([k, v]) =>
    `<tr><td style="padding:7px 12px 7px 0;color:#6b8280;font-size:13px;vertical-align:top;white-space:nowrap">${k}</td>` +
    `<td style="padding:7px 0;color:#0c2c2e;font-size:15px;font-weight:bold">${v}</td></tr>`).join("");
  return `<div style="margin:0;padding:32px 16px;background:#f3f7f6;font-family:Arial,Helvetica,sans-serif;color:#33504e">
  <div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dfe9e7">
    <div style="background:#065b5e;padding:22px 28px"><p style="margin:0;font-size:20px;font-weight:bold;color:#ffffff">Vishakha Foundation</p></div>
    <div style="padding:28px">
      <h1 style="margin:0 0 12px;font-size:22px;color:#0c2c2e">${title}</h1>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6">${intro}</p>
      <table role="presentation" style="border-collapse:collapse;margin:0 0 18px">${table}</table>
      ${after}
    </div>
    <div style="padding:16px 28px;background:#f3f7f6;font-size:12px;line-height:1.5;color:#6b8280">
      Vishakha Foundation · Ahmedabad, India · <a href="mailto:${REPLY_TO}" style="color:#065b5e">${REPLY_TO}</a> · ${HELP_PHONE}<br>
      This is an automatic email. To reach us, reply to this email or write to ${REPLY_TO}.
    </div>
  </div>
</div>`;
}
const button = (href: string, label: string) =>
  `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;background:#065b5e;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:13px 24px;border-radius:10px">${label}</a></p>`;
const small = (html: string) => `<p style="margin:0 0 10px;font-size:13.5px;line-height:1.6;color:#5b7472">${html}</p>`;

function joining(b: Row, forExpert: boolean): string {
  if (b.mode === "video") {
    const link = SITE_URL + "/session/?id=" + b.id;
    return `Join the video session here: <a href="${link}" style="color:#065b5e;font-weight:bold">${link}</a><br>` +
      `The room opens 15 minutes before the start time. ` +
      (forExpert ? "Log in with your expert email to enter as the host." : "Log in with your registered mobile number to enter.");
  }
  if (b.mode === "phone") {
    return forExpert ? "Please call the client at the session time. Their number is in your Expert Portal."
                     : "Your expert will call you on your registered mobile number at the session time.";
  }
  return "Chat details will be shared before the session.";
}

function firstName(name: string): string {
  const n = String(name || "").trim();
  return /^dr\.?\s/i.test(n) ? n : n.split(/\s+/)[0];
}

export function expertEmail(b: Row, expert: Row) {
  const w = when(b), mode = MODES[b.mode] || b.mode;
  const subject = `New booking: ${mode} with ${b.client_name}, ${w.short}, ${w.start}`;
  const html = layout(
    "You have a new booking",
    `Hello ${esc(firstName(expert.name))}, a client has booked one of your open times.`,
    [["When", `${esc(w.day)}<br>${esc(w.range)}`], ["Session", esc(mode)], ["Client", esc(b.client_name)],
     ["Age", b.client_age ? esc(b.client_age) : ""], ["Concern", esc(b.concern)]],
    small(joining(b, true)) +
    (b.note ? small("The client left a note for you. You can read it in your Expert Portal.") : "") +
    button(SITE_URL + "/expert/", "Open the Expert Portal") +
    small("For privacy, the client's contact details and note are only shown in the portal."));
  const lines = [`You have a new booking.`, ``, `When: ${w.day}, ${w.range}`, `Session: ${mode}`, `Client: ${b.client_name}`];
  if (b.client_age) lines.push(`Age: ${b.client_age}`);
  if (b.concern) lines.push(`Concern: ${b.concern}`);
  lines.push(``, joining(b, true).replace(/<[^>]+>/g, ""));
  if (b.note) lines.push(`The client left a note for you. You can read it in your Expert Portal.`);
  lines.push(``, `Expert Portal: ${SITE_URL}/expert/`);
  const text = lines.join("\n");
  return { subject, html, text };
}

export function clientEmail(b: Row, expert: Row) {
  const w = when(b), mode = MODES[b.mode] || b.mode;
  const subject = `Your session is booked: ${w.short}, ${w.start} with ${expert.name}`;
  const html = layout(
    "Your session is booked",
    `Hello ${esc(firstName(b.client_name))}, thank you for booking with Vishakha Foundation. Here are your details.`,
    [["When", `${esc(w.day)}<br>${esc(w.range)}`], ["Session", esc(mode)], ["Expert", esc(expert.name)]],
    small(joining(b, false)) +
    button(SITE_URL + "/account/", "View my sessions") +
    small(`Need to reschedule or cancel? Reply to this email or call ${HELP_PHONE}.`) +
    small("We are not an emergency service. If you feel unsafe, call Tele-MANAS on 14416 (free, 24x7) or the emergency number 112."));
  const text = [`Your session is booked.`, ``, `When: ${w.day}, ${w.range}`, `Session: ${mode}`, `Expert: ${expert.name}`, ``,
    joining(b, false).replace(/<[^>]+>/g, ""), ``, `My sessions: ${SITE_URL}/account/`,
    `Need to reschedule or cancel? Reply to this email or call ${HELP_PHONE}.`, ``,
    `Not an emergency service. If you feel unsafe, call Tele-MANAS 14416 (free, 24x7) or 112.`].join("\n");
  return { subject, html, text };
}

// ---------------------------------------------------------------- handler
const ok = (body: Row, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return ok({ error: "POST only" }, 405);
  let id = "";
  try { id = String((await req.json()).booking_id || ""); } catch (_) { /* bad JSON */ }
  if (!UUID.test(id)) return ok({ error: "booking_id missing" }, 400);

  const rows = await db(`bookings?id=eq.${id}&select=*`);
  const b = rows && rows[0];
  if (!b) return ok({ error: "not found" }, 404);
  if (b.status !== "confirmed") return ok({ skipped: "not confirmed" });
  const experts = await db(`experts?id=eq.${b.expert_id}&select=name,email,slug`);
  const expert = experts && experts[0];
  if (!expert) return ok({ error: "expert not found" }, 404);

  const result: Record<string, string> = {};
  const jobs: [string, string, string | null, () => { subject: string; html: string; text: string }][] = [
    ["expert", "expert_emailed_at", expert.email, () => expertEmail(b, expert)],
    ["client", "client_notified_at", b.client_email, () => clientEmail(b, expert)],
  ];
  for (const [who, column, to, build] of jobs) {
    if (!to) { result[who] = "no email address"; continue; }
    if (b[column] || !(await claim(id, column))) { result[who] = "already sent"; continue; }
    try {
      const m = build();
      await send(to, m.subject, m.html, m.text, `booking-${id}-${who}`);
      result[who] = "sent";
    } catch (err) {
      console.error(`booking ${id}: ${who} email failed`, err);
      await unclaim(id, column).catch(() => {});
      result[who] = "failed";
    }
  }
  return ok(result);
}

Deno.serve((req) => handle(req).catch((err) => {
  console.error("booking-emails error", err);
  return ok({ error: "server error" }, 500);
}));
