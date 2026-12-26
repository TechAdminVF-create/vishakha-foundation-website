// Vishakha Foundation: send-otp (Supabase Edge Function, used as the "Send SMS" auth hook)
//
// When a client asks for a login code, Supabase Auth calls this function with the code instead of sending an
// SMS. It sends the code on WhatsApp using the approved authentication template.
//
//   - Supabase signs each call (Standard Webhooks). The signature is checked with SEND_SMS_HOOK_SECRETS, so
//     nobody else can use this function to send messages.
//   - The WhatsApp template has the code in its text and a "Copy code" button.
//
// Deploy: Supabase → Edge Functions → Deploy a new function → Via Editor → name it "send-otp" → paste → Deploy.
// Switch OFF "Verify JWT" in its settings. Then Authentication → Hooks → Add hook → "Send SMS hook" → type HTTPS →
// URL https://fhnlpqvegzbwobptpwnh.supabase.co/functions/v1/send-otp → Create, and copy the secret it shows.
// Secrets (Edge Functions → Secrets):
//   SEND_SMS_HOOK_SECRETS     the hook secret Supabase showed (starts with v1,whsec_)
//   WHATSAPP_TOKEN            the permanent system-user token from Meta
//   WHATSAPP_PHONE_NUMBER_ID  the Phone number ID from the WhatsApp app's API Setup page
//   WHATSAPP_TEMPLATE         (optional) template name, default login_code
//   WHATSAPP_TEMPLATE_LANG    (optional) template language code, default en
//
//   WHATSAPP_PIN              (only while registering a number) any 6 digits; becomes the number's PIN
//
// Status check: opening this function's address in a browser (GET) shows whether the hook secret and the
// WhatsApp settings are filled in, which template it will use, and what Meta says about the number and its
// display name. No token or secret is ever shown.
//
// Registering the number: Meta needs this once for a new number, and again after a display name is approved
// (it can't be done in WhatsApp Manager). Add WHATSAPP_PIN, open this address with ?register=1 at the end, then
// delete WHATSAPP_PIN, which switches the link off again. Meta allows 10 registrations per number in 72 hours.

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

const GRAPH = "https://graph.facebook.com/v23.0";
const TOLERANCE_S = 5 * 60;   // reject calls signed more than 5 minutes ago

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

// Standard Webhooks: signature = base64(HMAC-SHA256(secret, "<id>.<timestamp>.<body>")), sent as "v1,<sig>".
export async function verifyHook(req: Request, raw: string, secrets: string, now = Date.now()): Promise<boolean> {
  const id = req.headers.get("webhook-id") || "", ts = req.headers.get("webhook-timestamp") || "";
  const sigs = (req.headers.get("webhook-signature") || "").split(" ").map((s) => s.split(",")[1]).filter(Boolean);
  if (!id || !ts || !sigs.length || Math.abs(now / 1000 - Number(ts)) > TOLERANCE_S) return false;
  for (const entry of secrets.split("|").map((s) => s.trim()).filter(Boolean)) {
    const keyB64 = entry.replace(/^v1,/, "").replace(/^whsec_/, "");
    const key = await crypto.subtle.importKey("raw", b64ToBytes(keyB64), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${raw}`)));
    const expected = bytesToB64(mac);
    if (sigs.some((s) => s === expected)) return true;
  }
  return false;
}

const reply = (body: Row, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const hookError = (status: number, message: string) => reply({ error: { http_code: status, message } }, status);
// Supabase Auth reads our message only from a 200 reply; any other status reaches the visitor as a bare 500.
const tellVisitor = (message: string) => reply({ error: { http_code: 422, message } });

// What Meta says about the number. Error texts from Meta are kept short and never include the token.
async function meta(path: string, body?: Row): Promise<Row> {
  const res = await fetch(`${GRAPH}/${Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + Deno.env.get("WHATSAPP_TOKEN"), "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  let data: Row = {};
  try { data = await res.json(); } catch (_) { /* empty */ }
  if (res.ok) return data;
  return { error: { code: data.error?.code ?? res.status, message: String(data.error?.message || "Request failed").slice(0, 200) } };
}
const numberStatus = () => meta("?fields=verified_name,name_status,new_display_name,new_name_status,status");

export async function handle(req: Request, now = Date.now()): Promise<Response> {
  if (req.method === "GET") {
    const ready = !!(Deno.env.get("WHATSAPP_TOKEN") && Deno.env.get("WHATSAPP_PHONE_NUMBER_ID"));
    let register: Row | undefined;
    if (new URL(req.url).searchParams.get("register") === "1") {
      const pin = (Deno.env.get("WHATSAPP_PIN") || "").trim();
      if (!ready || !/^\d{6}$/.test(pin)) register = { error: { message: "Add the secret WHATSAPP_PIN (6 digits) first." } };
      else register = await meta("/register", { messaging_product: "whatsapp", pin });
      console.log("register", JSON.stringify(register));
    }
    return reply({
      hook_secret: !!Deno.env.get("SEND_SMS_HOOK_SECRETS"),
      whatsapp: ready,
      template: Deno.env.get("WHATSAPP_TEMPLATE") || "login_code",
      language: Deno.env.get("WHATSAPP_TEMPLATE_LANG") || "en",
      pin_set: !!Deno.env.get("WHATSAPP_PIN"),
      ...(register ? { register } : {}),
      number: ready ? await numberStatus() : null,
    });
  }
  if (req.method !== "POST") return hookError(405, "POST only");
  const raw = await req.text();
  const secrets = Deno.env.get("SEND_SMS_HOOK_SECRETS") || "";
  if (!secrets || !(await verifyHook(req, raw, secrets, now))) return hookError(401, "Invalid signature");

  let event: Row = {};
  try { event = JSON.parse(raw); } catch (_) { return hookError(400, "Bad request"); }
  const phone = String(event.user?.phone || "").replace(/\D/g, "");
  const otp = String(event.sms?.otp || "");
  if (!phone || !/^\d{4,10}$/.test(otp)) return hookError(400, "Missing phone or code");

  const token = Deno.env.get("WHATSAPP_TOKEN") || "", numberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID") || "";
  if (!token || !numberId) return tellVisitor("WhatsApp login isn't switched on yet. Please try again later.");

  const res = await fetch(`${GRAPH}/${numberId}/messages`, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: phone,
      type: "template",
      template: {
        name: Deno.env.get("WHATSAPP_TEMPLATE") || "login_code",
        language: { code: Deno.env.get("WHATSAPP_TEMPLATE_LANG") || "en" },
        components: [
          { type: "body", parameters: [{ type: "text", text: otp }] },
          { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] },
        ],
      },
    }),
  });
  if (!res.ok) {
    let info = "";
    try { info = JSON.stringify(await res.json()).slice(0, 300); } catch (_) { /* empty */ }
    console.error("whatsapp send failed", res.status, info);
    return tellVisitor("We couldn't send the code on WhatsApp. Please check the number and try again.");
  }
  return reply({});
}

Deno.serve((req) => handle(req).catch((err) => {
  console.error("send-otp error", err);
  return hookError(500, "We couldn't send the code. Please try again.");
}));
