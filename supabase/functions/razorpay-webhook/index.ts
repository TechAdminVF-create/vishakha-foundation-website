// Vishakha Foundation: razorpay-webhook (Supabase Edge Function)
//
// Razorpay calls this when a payment is captured, as a back-up to confirm-payment (for example if the client
// closed the page right after paying). It checks Razorpay's signature on the raw request, finds the booking by
// its order id and confirms it the same way. Calling it twice is harmless.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor → name it "razorpay-webhook" → paste this
// file → Deploy. Switch OFF "Verify JWT" in its settings (Razorpay can't log in; the signature is the check).
// In Razorpay → Account & Settings → Webhooks → Add: URL
//   https://fhnlpqvegzbwobptpwnh.supabase.co/functions/v1/razorpay-webhook
// events: payment.captured and order.paid, and a secret you make up. Put that secret in Supabase
// (Edge Functions → Secrets) as RAZORPAY_WEBHOOK_SECRET.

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

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const reply = (body: Row, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(req: Request): Promise<Response> {
  if (req.method !== "POST") return reply({ error: "POST only" }, 405);
  const secret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET") || "";
  if (!secret) return reply({ error: "webhook secret not set" }, 503);

  const raw = await req.text();
  const signature = (req.headers.get("X-Razorpay-Signature") || "").toLowerCase();
  if (!signature || !sameText(await hmacHex(secret, raw), signature)) return reply({ error: "bad signature" }, 400);

  let event: Row = {};
  try { event = JSON.parse(raw); } catch (_) { return reply({ error: "bad JSON" }, 400); }
  if (event.event !== "payment.captured" && event.event !== "order.paid") return reply({ ok: true, ignored: event.event });

  const payment = event.payload?.payment?.entity || {};
  const orderId = String(payment.order_id || event.payload?.order?.entity?.id || "");
  const paymentId = String(payment.id || "");
  if (!orderId || !paymentId) return reply({ ok: true, ignored: "no order" });

  const b = (await db(`bookings?razorpay_order_id=eq.${encodeURIComponent(orderId)}&select=id`)).data?.[0];
  if (!b) return reply({ ok: true, ignored: "unknown order" });   // not one of ours; nothing to retry

  const res = await db("rpc/confirm_booking_payment", "POST", { p_booking: b.id, p_order: orderId, p_payment: paymentId });
  if (res.status !== 200) {
    console.error("webhook confirm failed", res.status, JSON.stringify(res.data).slice(0, 300));
    return reply({ error: "could not confirm" }, 500);   // Razorpay will retry
  }
  return reply({ ok: true, status: res.data });
}

Deno.serve((req) => handle(req).catch((err) => {
  console.error("razorpay-webhook error", err);
  return reply({ error: "server error" }, 500);
}));
