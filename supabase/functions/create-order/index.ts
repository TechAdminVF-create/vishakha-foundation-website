// Vishakha Foundation: create-order (Supabase Edge Function)
//
// Starts payment for a session. Called by the website's /book page with
// { "slot_id", "mode", "concern", "note" } and the client's login token.
//
//   1. Holds the time for this client for 10 minutes (database function hold_slot). The price is worked out
//      by the database from the expert's fee, never taken from the browser.
//   2. Creates a Razorpay order for that price and saves its id on the booking.
//   3. Returns what the page needs to open Razorpay Checkout.
//
// The booking is confirmed only after payment, by confirm-payment (or razorpay-webhook as a back-up).
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor → name it "create-order" → paste this
// file → Deploy. Then switch OFF "Verify JWT" in its settings (this function checks the login itself).
// Secrets (Edge Functions → Secrets): RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (test keys first, live keys later).
// Optional: LIVE_SITE_HOSTS (comma-separated, default "www.vishakhafoundation.co.in,vishakhafoundation.co.in").
//
// Safety: test keys never take payments on the live website. A booking that comes from one of LIVE_SITE_HOSTS
// while the keys are test keys is refused, so a real client can't get a confirmed session with a pretend payment.
// Status check: opening this function's address in a browser (GET) shows {"payments": "live" | "test" | "off"}
// and whether the webhook secret is set. No key or secret is ever shown.

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const RAZORPAY = "https://api.razorpay.com/v1";
const MODES: Record<string, string> = { video: "Video call", phone: "Voice call" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

// Database calls with the project's secret key (service_role).
async function db(path: string, method = "GET", body?: Row): Promise<{ status: number; data: Row }> {
  const key = secretKey();
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers.Authorization = "Bearer " + key; // legacy service_role JWT
  if (method === "PATCH") headers.Prefer = "return=minimal";
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  });
  let data: Row = {};
  try { data = await res.json(); } catch (_) { /* empty */ }
  return { status: res.status, data };
}

const reply = (body: Row, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** "live", "test" or "off", from the key id's prefix (rzp_live_ / rzp_test_). */
export function paymentsMode(keyId: string, keySecret: string): string {
  if (!keyId || !keySecret) return "off";
  return keyId.startsWith("rzp_live_") ? "live" : "test";
}
/** Did this request come from the live website? Uses the browser's Origin, else its Referer. */
export function fromLiveSite(req: Request): boolean {
  const hosts = (Deno.env.get("LIVE_SITE_HOSTS") || "www.vishakhafoundation.co.in,vishakhafoundation.co.in")
    .split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  for (const h of [req.headers.get("Origin"), req.headers.get("Referer")]) {
    if (!h || h === "null") continue;
    try { return hosts.indexOf(new URL(h).hostname.toLowerCase()) > -1; } catch (_) { /* not a URL */ }
  }
  return false;
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "GET") {
    const keyId = Deno.env.get("RAZORPAY_KEY_ID") || "", keySecret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";
    return reply({ payments: paymentsMode(keyId, keySecret), webhook_secret: !!Deno.env.get("RAZORPAY_WEBHOOK_SECRET") });
  }
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const user = await currentUser(req.headers.get("Authorization") || "");
  if (!user || !user.id) return reply({ status: "login", error: "Please log in to book a session." }, 401);

  let body: Row = {};
  try { body = await req.json(); } catch (_) { /* bad JSON */ }
  const slot = String(body.slot_id || ""), mode = String(body.mode || "");
  if (!UUID.test(slot)) return reply({ status: "unavailable", error: "Please choose a time." }, 400);
  if (!MODES[mode]) return reply({ status: "unavailable", error: "Please choose a session type: video call or voice call." }, 400);

  const keyId = Deno.env.get("RAZORPAY_KEY_ID") || "", keySecret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";
  const payMode = paymentsMode(keyId, keySecret);
  if (payMode === "off" || (payMode === "test" && fromLiveSite(req))) {
    if (payMode === "test") console.error("test Razorpay keys refused on the live website: add the live keys");
    return reply({ status: "payments_off", error: "Online payment isn't switched on yet. Please call or email us to book." }, 503);
  }

  // 1. Hold the time (the database checks the profile, the time, the expert and works out the price).
  const held = await db("rpc/hold_slot", "POST", {
    p_client: user.id, p_slot_id: slot, p_mode: mode,
    p_concern: text(body.concern, 200) || null, p_note: text(body.note, 2000) || null,
  });
  if (held.status !== 200) {
    const known = held.data && (held.data.code === "P0001" || held.data.code === "42501") && held.data.message;
    if (!known) console.error("hold_slot failed", held.status, JSON.stringify(held.data).slice(0, 300));
    return reply({ status: "unavailable", error: known || "We couldn't hold this time. Please try again." }, 409);
  }
  const b = held.data as Row;

  // 2. A Razorpay order for that amount.
  const expert = (await db(`experts?id=eq.${b.expert_id}&select=name`)).data?.[0] || {};
  const description = `${MODES[b.mode]} with ${expert.name || "your expert"}`;
  const res = await fetch(RAZORPAY + "/orders", {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(keyId + ":" + keySecret), "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: b.amount, currency: b.currency || "INR", receipt: b.id,
      notes: { booking_id: b.id, session: description, starts_at: b.starts_at },
    }),
  });
  let order: Row = {};
  try { order = await res.json(); } catch (_) { /* empty */ }
  if (!res.ok || !order.id) {
    console.error("razorpay order failed", res.status, JSON.stringify(order).slice(0, 300));
    return reply({ status: "error", error: "We couldn't start the payment. Please try again in a minute." }, 502);
  }

  // 3. Remember the order on the booking, so the payment can be matched to it.
  const saved = await db(`bookings?id=eq.${b.id}`, "PATCH", { razorpay_order_id: order.id });
  if (saved.status >= 300) {
    console.error("saving order id failed", saved.status, JSON.stringify(saved.data).slice(0, 300));
    return reply({ status: "error", error: "We couldn't start the payment. Please try again in a minute." }, 500);
  }

  return reply({
    status: "ready",
    key_id: keyId,
    order_id: order.id,
    amount: b.amount,
    currency: b.currency || "INR",
    booking_id: b.id,
    hold_expires_at: b.hold_expires_at,
    description,
    prefill: {
      name: b.client_name || "",
      email: b.client_email || "",
      contact: b.client_phone ? "+" + String(b.client_phone).replace(/^\+/, "") : "",
    },
  });
}

Deno.serve((req) => handle(req).catch((err) => {
  console.error("create-order error", err);
  return reply({ status: "error", error: "Something went wrong. Please try again in a minute." }, 500);
}));
