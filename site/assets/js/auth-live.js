/* Vishakha Foundation — client accounts (live): log in with a mobile number and a code sent on WhatsApp.

   Same interface as the preview (window.VFAuth), backed by Supabase through window.VFDB:
     - the login itself is Supabase phone auth; the code is delivered by the send-otp hook (WhatsApp)
     - the profile is the client's row in public.profiles
     - bookings are the client's rows in public.bookings (read-only; booking happens on /book with payment)
   "vf_session" marks a logged-in client for the header and page gates; "vf_client" caches the profile so pages can
   draw at once. The real login is VFDB's session; if it has ended, both marks are cleared. */
(function () {
  "use strict";
  var DB = window.VFDB;
  var KEY = { session: "vf_session", client: "vf_client" };
  var TZ = (window.VF_SB || {}).tz || "Asia/Kolkata";
  var DATE = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
  var TIME = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "2-digit", minute: "2-digit" });

  function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function write(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* blocked */ }
  }
  function clear() {
    write(KEY.session, null); write(KEY.client, null);
    document.documentElement.classList.remove("authed");
  }

  function uid() {
    return DB.session().then(function (s) {
      if (!s || !s.user || !s.user.phone) { clear(); var e = new Error("Please log in again."); e.status = 401; throw e; }
      return s.user.id;
    });
  }
  function toUser(row, phone) {
    return { phone: phone, name: row.full_name || "", email: row.email || "", age: row.age == null ? "" : String(row.age),
             gender: row.gender || "", occupation: row.occupation || "" };
  }
  function loadProfile(id, phone) {
    return DB.select("profiles", "id=eq." + id + "&select=full_name,email,age,gender,occupation").then(function (rows) {
      var row = rows && rows[0];
      if (row) write(KEY.client, toUser(row, phone));
      return row || null;
    });
  }

  var STATUS = { pending_payment: "awaiting_payment", confirmed: "confirmed", completed: "completed", cancelled: "cancelled",
                 no_show: "missed", refund_due: "refund_due" };

  var VFAuth = {
    preview: false,
    session: function () { return read(KEY.session); },
    user: function () {
      var s = read(KEY.session);
      return s ? Object.assign({ phone: s.phone }, read(KEY.client) || {}) : null;
    },
    requestOtp: function (phone) { return DB.otpSend(phone).then(function () { return {}; }); },
    verifyOtp: function (phone, code) {
      return DB.otpVerify(phone, code).then(function (s) {
        write(KEY.session, { phone: phone, since: Date.now() });
        document.documentElement.classList.add("authed");
        return loadProfile(s.user.id, phone).then(function (row) { return { isNew: !row }; });
      });
    },
    saveProfile: function (data) {
      var phone = (read(KEY.session) || {}).phone;
      var values = { full_name: String(data.name || "").trim(), email: String(data.email || "").trim() || null,
                     age: data.age === "" || data.age == null ? null : +data.age, gender: data.gender || null,
                     occupation: String(data.occupation || "").trim() || null };
      return uid().then(function (id) {
        return DB.update("profiles", "id=eq." + id, values).then(function (rows) {
          if (rows && rows.length) return rows[0];
          return DB.insert("profiles", Object.assign({ id: id }, values)).then(function (r) { return r[0]; });
        });
      }).then(function (row) {
        var user = toUser(row, phone);
        write(KEY.client, user);
        return user;
      });
    },
    logout: function () { clear(); return DB.signOut(); },
    /* The client's sessions, newest first, in the shape My Account draws (dates and times in IST). */
    bookings: function () {
      return uid().then(function () {
        return Promise.all([
          DB.select("bookings", "select=id,mode,status,starts_at,ends_at,expert_id,amount,payment_status,hold_expires_at&status=neq.expired&order=starts_at.desc"),
          DB.select("experts", "select=id,slug,name")
        ]);
      }).then(function (r) {
        var experts = {};
        (r[1] || []).forEach(function (e) { experts[e.id] = e; });
        return (r[0] || []).filter(function (b) {
          return !(b.status === "pending_payment" && b.hold_expires_at && Date.parse(b.hold_expires_at) < Date.now());
        }).map(function (b) {
          var start = new Date(b.starts_at), ex = experts[b.expert_id];
          return { id: b.id, mode: b.mode, status: STATUS[b.status] || b.status, starts_at: b.starts_at, ends_at: b.ends_at,
                   date: DATE.format(start), time: TIME.format(start), amount: b.amount, paid: b.payment_status === "paid",
                   expert: ex ? { slug: ex.slug, name: ex.name } : null };
        });
      });
    },
    addBooking: function () { return Promise.reject(new Error("Bookings are made on the booking page.")); },
    removeBookings: function () { return Promise.resolve(); },
    /* Indian numbers are kept as 10 digits; others as "+44 7700900123". */
    formatPhone: function (p) {
      p = String(p || "");
      if (p.charAt(0) === "+") return p;
      p = p.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
      return "+91 " + p.slice(0, 5) + " " + p.slice(5);
    }
  };
  window.VFAuth = VFAuth;

  /* If the real login has ended (or this browser is logged in as an expert), forget the client marks. */
  if (DB && read(KEY.session)) {
    DB.session().then(function (s) { if (!s || !s.user || !s.user.phone) clear(); }, function () { /* offline: keep */ });
  }

  window.addEventListener("storage", function (e) {
    if (e.key === KEY.session) document.documentElement.classList.toggle("authed", !!e.newValue);
  });

  /* Booking needs an account: signed-out visitors log in first, then carry on to the page they wanted. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest('a[href^="/book"]') : null;
    if (!a || VFAuth.session() || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
    e.preventDefault();
    location.href = "/login?next=" + encodeURIComponent(a.getAttribute("href"));
  });

  /* Log out buttons. */
  document.addEventListener("click", function (e) {
    if (!(e.target.closest && e.target.closest("[data-logout]"))) return;
    VFAuth.logout().then(function () { location.href = "/"; }, function () { location.href = "/"; });
  });

  /* Fill the contact and proposal forms with the signed-in client's details. */
  function prefill() {
    var u = VFAuth.user();
    if (!u) return;
    var values = { name: u.name, email: u.email, phone: VFAuth.formatPhone(u.phone), age: u.age, occupation: u.occupation, gender: u.gender };
    Array.prototype.forEach.call(document.querySelectorAll("form[data-prefill]"), function (form) {
      Object.keys(values).forEach(function (k) {
        var el = form.elements[k];
        if (el && el.tagName && !el.value && values[k] && el.type !== "hidden") el.value = values[k];
      });
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prefill); else prefill();
})();
