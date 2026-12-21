// Vishakha Foundation: confirm-payment (Supabase Edge Function)
//
// Called by the /book page right after Razorpay Checkout reports a successful payment, with
// { "booking_id", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature" } and the client's login token.
//
//   - Checks Razorpay's signature (HMAC-SHA256 of "order_id|payment_id" with the key secret), so a payment
//     can't be faked from the browser.
//   - Confirms the booking if its time is still free; otherwise it is marked refund_due for the team.
//   - Confirmation triggers the booking emails (database trigger → booking-emails).
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor → name it "confirm-payment" → paste this
// file → Deploy. Then switch OFF "Verify JWT" in its settings (this function checks the login itself).
// Secret (Edge Functions → Secrets): RAZORPAY_KEY_SECRET.

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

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

async function currentUser(authHeader: string): Promise<Row | null> {
  if (!/^Bearer\s+\S+/.test(authHeader)) return null;
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/auth/v1/user", {
    headers: { apikey: publishableKey() || secretKey(), Authorization: authHeader },
  });
  return res.ok ? await res.json() : null;
}

async function db(path: string, method = "GET", body?: Row): Promise<{ status: number; data: Row }> {
  const key = secretKey();
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_")) headers.Authorization = "Bearer " + key;
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  });
  let data: Row = {};
  try { data = await res.json(); } catch (_) { /* empty */ }
  return { status: res.status, data };
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
export function sameText(a: string, b: string): boolean {   // compares in constant time
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const reply = (body: Row, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const user = await currentUser(req.headers.get("Authorization") || "");
  if (!user || !user.id) return reply({ status: "login", error: "Please log in again." }, 401);

  let body: Row = {};
  try { body = await req.json(); } catch (_) { /* bad JSON */ }
  const id = String(body.booking_id || ""), orderId = String(body.razorpay_order_id || "");
  const paymentId = String(body.razorpay_payment_id || ""), signature = String(body.razorpay_signature || "");
  if (!UUID.test(id) || !orderId || !paymentId || !signature) return reply({ status: "invalid", error: "Payment details are missing." }, 400);

  const secret = Deno.env.get("RAZORPAY_KEY_SECRET") || "";
  if (!secret) return reply({ status: "payments_off", error: "Online payment isn't switched on yet." }, 503);

  const b = (await db(`bookings?id=eq.${id}&select=id,client_id,razorpay_order_id,status`)).data?.[0];
  if (!b || b.client_id !== user.id || b.razorpay_order_id !== orderId) {
    return reply({ status: "invalid", error: "We couldn't match this payment to your booking. Please contact us." }, 404);
  }

  const expected = await hmacHex(secret, orderId + "|" + paymentId);
  if (!sameText(expected, signature.toLowerCase())) {
    console.error("bad razorpay signature for booking", id);
    return reply({ status: "invalid", error: "We couldn't verify this payment. Please contact us." }, 400);
  }

  const res = await db("rpc/confirm_booking_payment", "POST", { p_booking: id, p_order: orderId, p_payment: paymentId });
  if (res.status !== 200) {
    console.error("confirm_booking_payment failed", res.status, JSON.stringify(res.data).slice(0, 300));
    return reply({ status: "error", error: "Your payment went through, but we couldn't confirm the booking yet. We'll confirm it shortly." }, 500);
  }
  return reply({ status: String(res.data), booking_id: id });
}

Deno.serve((req) => handle(req).catch((err) => {
  console.error("confirm-payment error", err);
  return reply({ status: "error", error: "Something went wrong. If you were charged, we'll confirm your booking shortly." }, 500);
}));
