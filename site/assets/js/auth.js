/* Vishakha Foundation — accounts (log in with mobile number + one-time code).

   PREVIEW BACKEND. No SMS is sent and nothing leaves the browser: the code is shown on screen, and the profile
   and bookings are kept in this browser's localStorage. To go live, replace the functions in `backend` below
   with calls to a real OTP service and database. Everything else on the site only talks to window.VFAuth,
   so nothing else needs to change. */
(function () {
  "use strict";
  var KEY = { session: "vf_session", users: "vf_users", bookings: "vf_bookings", otp: "vf_otp" };

  function read(store, k, fallback) {
    try { var v = JSON.parse(store.getItem(k)); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function write(store, k, v) { try { store.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or blocked */ } }
  function later(value) { return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, 120); }); }

  var backend = {
    preview: true,
    sendOtp: function (phone) {
      var code = String(Math.floor(100000 + Math.random() * 900000));
      write(sessionStorage, KEY.otp, { phone: phone, code: code, at: Date.now() });
      return later({ previewCode: code });
    },
    checkOtp: function (phone, code) {
      var otp = read(sessionStorage, KEY.otp, null);
      if (!otp || otp.phone !== phone) return Promise.reject(new Error("Please request a new code."));
      if (Date.now() - otp.at > 10 * 60 * 1000) return Promise.reject(new Error("This code has expired. Please request a new one."));
      if (otp.code !== code) return Promise.reject(new Error("That code doesn't match. Please check it and try again."));
      try { sessionStorage.removeItem(KEY.otp); } catch (e) { /* ignore */ }
      return later({ isNew: !read(localStorage, KEY.users, {})[phone] });
    },
    getProfile: function (phone) { return read(localStorage, KEY.users, {})[phone] || null; },
    saveProfile: function (phone, data) {
      var users = read(localStorage, KEY.users, {});
      users[phone] = Object.assign({}, users[phone], data, { updatedAt: new Date().toISOString() });
      write(localStorage, KEY.users, users);
      return later(users[phone]);
    },
    listBookings: function (phone) { return later((read(localStorage, KEY.bookings, {})[phone] || []).slice()); },
    saveBookings: function (phone, list) {
      var all = read(localStorage, KEY.bookings, {});
      all[phone] = list;
      write(localStorage, KEY.bookings, all);
      return later(list);
    }
  };

  function needSession() {
    var s = VFAuth.session();
    return s ? Promise.resolve(s) : Promise.reject(new Error("Please log in first."));
  }

  var VFAuth = {
    preview: backend.preview,
    session: function () { return read(localStorage, KEY.session, null); },
    user: function () {
      var s = VFAuth.session();
      return s ? Object.assign({ phone: s.phone }, backend.getProfile(s.phone) || {}) : null;
    },
    requestOtp: function (phone) { return backend.sendOtp(phone); },
    verifyOtp: function (phone, code) {
      return backend.checkOtp(phone, code).then(function (result) {
        write(localStorage, KEY.session, { phone: phone, since: Date.now() });
        document.documentElement.classList.add("authed");
        return result;
      });
    },
    saveProfile: function (data) { return needSession().then(function (s) { return backend.saveProfile(s.phone, data); }); },
    logout: function () {
      try { localStorage.removeItem(KEY.session); } catch (e) { /* ignore */ }
      document.documentElement.classList.remove("authed");
    },
    bookings: function () { var s = VFAuth.session(); return s ? backend.listBookings(s.phone) : Promise.resolve([]); },
    addBooking: function (booking) {
      return needSession().then(function (s) {
        return backend.listBookings(s.phone).then(function (list) {
          var b = Object.assign({ id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                                  status: "requested", createdAt: new Date().toISOString() }, booking);
          list.push(b);
          return backend.saveBookings(s.phone, list).then(function () { return b; });
        });
      });
    },
    removeBookings: function (test) {
      return needSession().then(function (s) {
        return backend.listBookings(s.phone).then(function (list) {
          return backend.saveBookings(s.phone, list.filter(function (b) { return !test(b); }));
        });
      });
    },
    /* Indian numbers are kept as 10 digits; others as "+44 7700900123". */
    formatPhone: function (p) {
      p = String(p || "");
      if (p.charAt(0) === "+") return p;
      p = p.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
      return "+91 " + p.slice(0, 5) + " " + p.slice(5);
    }
  };
  window.VFAuth = VFAuth;

  /* Keep the header in step when the visitor logs in or out in another tab. */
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
    VFAuth.logout();
    location.href = "/";
  });

  /* Fill the contact, booking and proposal forms with the signed-in visitor's details. */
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
