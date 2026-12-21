// Vishakha Foundation: session-join (Supabase Edge Function)
//
// Gives the logged-in client or expert their own link into the private Daily.co video room for a booking.
// Called by the website's /session page with { "booking_id": "<uuid>" } and the person's login token.
//
//   - Only the booking's client, or the expert it is booked with, gets a link. Anyone else is refused.
//   - The room opens 15 minutes before the session and closes 15 minutes after it ends.
//   - Each booking gets one private room (named after the booking), in Daily's Mumbai region, no recording.
//   - Each person gets their own pass (meeting token). The expert joins as the room's owner.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor → name it "session-join" → paste this file
// → Deploy. Then switch OFF "Verify JWT" in its settings (this function checks the login itself).
// Secret needed (Edge Functions → Secrets): DAILY_API_KEY.

const EARLY_MIN = 15;   // room opens this many minutes before the start
const LATE_MIN = 15;    // and closes this many minutes after the end
const DAILY = "https://api.daily.co/v1";

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

function keyFrom(listVar: string, legacyVar: string): string {
  try {
    const keys = JSON.parse(Deno.env.get(listVar) || "{}");
    if (keys.default) return keys.default;
  } catch (_) { /* fall back */ }
  return Deno.env.get(legacyVar) || "";
}
const secretKey = () => keyFrom("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
const publishableKey = () => keyFrom("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");

// The logged-in person behind this request, checked by Supabase Auth itself. Null if not logged in.
async function currentUser(authHeader: string): Promise<Row | null> {
  if (!/^Bearer\s+\S+/.test(authHeader)) return null;
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
    headers: { apikey: publishableKey() || secretKey(), Authorization: authHeader },
  });
  return res.ok ? await res.json() : null;
}

// Database reads with the project's secret key (service_role).
async function db(path: string): Promise<Row[]> {
  const key = secretKey();
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_")) headers.Authorization = "Bearer " + key; // legacy service_role JWT
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, { headers });
  if (!res.ok) throw new Error("database " + res.status + ": " + (await res.text()).slice(0, 300));
  return await res.json();
}

async function daily(path: string, method = "GET", body?: Row): Promise<{ status: number; data: Row }> {
  const res = await fetch(DAILY + path, {
    method,
    headers: { Authorization: "Bearer " + Deno.env.get("DAILY_API_KEY"), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: Row = {};
  try { data = await res.json(); } catch (_) { /* empty */ }
  return { status: res.status, data };
}

// The booking's room: created the first time anyone joins, reused after that.
export async function ensureRoom(bookingId: string, nbf: number, exp: number): Promise<Row> {
  const name = "vf-" + bookingId.replace(/-/g, "");
  const created = await daily("/rooms", "POST", {
    name,
    privacy: "private",
    // Only settings that work on Daily's free plan without a card on file. Not set on purpose:
    //  - max_participants: a paid-plan setting; rooms using it ask for a payment method. Not needed,
    //    because the room is private and only the booking's client and expert ever get a pass.
    //  - geo: Daily already uses the servers nearest the first person to join (Mumbai for India).
    properties: {
      nbf, exp, eject_at_room_exp: true,
      enable_prejoin_ui: true,      // camera / microphone check before entering
      enable_chat: true,
      enable_screenshare: true,
      enable_knocking: false,       // nobody without a pass can ask to be let in
      lang: "en",
    },
  });
  if (created.status === 200 && created.data.url) return created.data;
  const existing = await daily("/rooms/" + name);    // already made by the other person, or a retry
  if (existing.status === 200 && existing.data.url) return existing.data;
  throw new Error("daily room " + created.status + ": " + JSON.stringify(created.data).slice(0, 300));
}

export async function passFor(room: Row, person: { name: string; id: string; owner: boolean }, exp: number): Promise<string> {
  const res = await daily("/meeting-tokens", "POST", {
    properties: {
      room_name: room.name,
      user_name: person.name,
      user_id: person.id.slice(0, 36),
      is_owner: person.owner,
      exp,
      eject_at_token_exp: true,
    },
  });
  if (res.status !== 200 || !res.data.token) throw new Error("daily token " + res.status + ": " + JSON.stringify(res.data).slice(0, 300));
  return res.data.token;
}

const reply = (body: Row, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const user = await currentUser(req.headers.get("Authorization") || "");
  if (!user || !user.id) return reply({ status: "login", error: "Please log in to join your session." }, 401);

  let id = "";
  try { id = String((await req.json()).booking_id || ""); } catch (_) { /* bad JSON */ }
  if (!UUID.test(id)) return reply({ status: "not_found", error: "We couldn't find this session." }, 404);

  const b = (await db(`bookings?id=eq.${id}&select=id,client_id,expert_id,mode,status,starts_at,ends_at,client_name`))[0];
  if (!b) return reply({ status: "not_found", error: "We couldn't find this session." }, 404);
  const expert = (await db(`experts?id=eq.${b.expert_id}&select=name,email`))[0];

  const email = String(user.email || "").toLowerCase();
  const isClient = user.id === b.client_id;
  const isExpert = !!(expert && email && user.email_confirmed_at && email === String(expert.email).toLowerCase());
  if (!isClient && !isExpert) {
    return reply({ status: "not_yours", error: "This session isn't linked to the account you're logged in with." }, 403);
  }
  const role = isExpert ? "expert" : "client";
  if (b.status !== "confirmed") return reply({ status: "cancelled", role, error: "This session is no longer active." });
  if (b.mode !== "video") return reply({ status: "not_video", role, mode: b.mode });

  const start = Date.parse(b.starts_at), end = Date.parse(b.ends_at), now = Date.now();
  const opens = start - EARLY_MIN * 60e3, closes = end + LATE_MIN * 60e3;
  if (now < opens) return reply({ status: "early", role, opens_at: new Date(opens).toISOString(), starts_at: b.starts_at });
  if (now > closes) return reply({ status: "ended", role, starts_at: b.starts_at });

  const exp = Math.floor(closes / 1000);
  const room = await ensureRoom(b.id, Math.floor(opens / 1000), exp);
  const firstName = (s: string) => String(s || "").trim().split(/\s+/)[0] || "Client";
  const person = isExpert
    ? { name: expert.name, id: user.id, owner: true }
    : { name: firstName(b.client_name), id: user.id, owner: false };
  const token = await passFor(room, person, exp);
  return reply({ status: "ready", role, url: room.url + "?t=" + encodeURIComponent(token) });
}

Deno.serve((req) => handle(req).catch((err) => {
  console.error("session-join error", err);
  return reply({ status: "error", error: "We couldn't open the video room. Please try again in a minute." }, 500);
}));
