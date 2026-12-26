/* Vishakha Foundation: connection to the Supabase database and logins.

   All calls go to /sb/... on this website, which Vercel forwards to the Supabase project (see vercel.json).
   Visitors' browsers therefore never contact supabase.co directly, so the site keeps working even if that
   domain is blocked by an internet provider again.

   Settings come from window.VF_SB = { url, key }, written into the page by tools/build_site.py. The key is
   the project's *publishable* key, which is meant to be public: Row Level Security in the database decides
   what each visitor can read or change. Never put a secret key (sb_secret_...) in this file or any page.

   window.VFDB
     .signIn(email, password)        log in with email and password
     .signOut()                      log out (and end the session on the server)
     .session()                      the current session, refreshed if it is about to expire; or null
     .user()                         the logged-in user as last stored; or null
     .updateUser(attrs)              e.g. { password } or { data: { ... } }
     .recover(email, redirectTo)     email a password-reset link
     .fromLink()                     read a login link's result from the address bar (#access_token=... or #error=...)
     .select(table, query)           GET  /rest/v1/<table>?<query>
     .insert(table, rows)            POST, returns the inserted rows
     .update(table, query, values)   PATCH, returns the changed rows
     .remove(table, query)           DELETE, returns the deleted rows
     .rpc(name, args)                call a database function
     .fn(name, body)                 call an Edge Function; resolves { status, data }
     .keepOnDevice(yes)              only with VF_SB.tab (below): keep the next login after the browser is closed
   Two optional settings, for a page with a login of its own: VF_SB.store (the name it is saved under) and
   VF_SB.tab (true = forget the login when the browser tab is closed).
   Every call returns a Promise. Failed calls reject with an Error whose .message is ready to show to people. */
(function () {
  "use strict";
  var CFG = window.VF_SB || {};
  var STORE = CFG.store || "vf_sb_session";
  var refreshing = null;

  function box() { return CFG.tab && localStorage.getItem(STORE + "_keep") !== "1" ? sessionStorage : localStorage; }
  function read() { try { return JSON.parse(box().getItem(STORE)); } catch (e) { return null; } }
  function write(s) { try { if (s) box().setItem(STORE, JSON.stringify(s)); else box().removeItem(STORE); } catch (e) { /* blocked */ } }

  function keep(data) {
    var s = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user || (read() || {}).user || null
    };
    write(s);
    return s;
  }

  function e164(p) { p = String(p || ""); return (p.charAt(0) === "+" ? "+" : "+91") + p.replace(/\D/g, ""); }

  /* People-friendly messages for the errors a visitor can actually run into. */
  var MESSAGES = {
    invalid_credentials: "That email and password don't match. Please try again.",
    invalid_grant: "That email and password don't match. Please try again.",
    email_not_confirmed: "This login hasn't been activated yet. Please ask the admin to confirm it.",
    user_banned: "This login has been switched off. Please contact the admin.",
    same_password: "Your new password must be different from your current one.",
    weak_password: "Please choose a stronger password: at least 8 characters, mixing letters and numbers.",
    over_request_rate_limit: "Too many attempts. Please wait a few minutes and try again.",
    over_email_send_rate_limit: "Too many emails were requested. Please wait a few minutes and try again.",
    email_address_not_authorized: "Password reset by email isn't switched on yet. Please contact the admin to reset your password.",
    session_expired: "Your session has ended. Please log in again.",
    otp_expired: "That code is wrong or has expired. Please check it, or ask for a new code.",
    otp_disabled: "Logging in with a mobile number isn't switched on yet. Please call or email us.",
    phone_provider_disabled: "Logging in with a mobile number isn't switched on yet. Please call or email us.",
    sms_send_failed: "We couldn't send the code on WhatsApp. Please check the number and try again.",
    over_sms_send_rate_limit: "Please wait a minute before asking for another code.",
    refresh_token_not_found: "Your session has ended. Please log in again.",
    "23P01": "This overlaps a time you've already added.",
    "23505": "You've already added this time.",
    "42501": "You don't have permission to do that. Please log in again.",
    PGRST301: "Your session has ended. Please log in again.",
    PGRST303: "Your session has ended. Please log in again."
  };
  function failure(status, body) {
    var b = body || {};
    var code = b.error_code || b.code || b.error || "";
    var raw = b.msg || b.message || b.error_description || "";
    var msg = MESSAGES[code];
    if (!msg && /not authorized/i.test(raw) && /email/i.test(raw)) msg = MESSAGES.email_address_not_authorized;
    if (!msg && /invalid login credentials/i.test(raw)) msg = MESSAGES.invalid_credentials;
    if (!msg && /jwt expired/i.test(raw)) msg = MESSAGES.session_expired;
    if (!msg && /token has expired or is invalid/i.test(raw)) msg = MESSAGES.otp_expired;
    if (!msg && /for security purposes, you can only request this/i.test(raw)) msg = MESSAGES.over_sms_send_rate_limit;
    if (!msg && code === "P0001" && raw) msg = raw;          /* raised by our own database functions, already friendly */
    if (!msg && status === 429) msg = MESSAGES.over_request_rate_limit;
    if (!msg && status >= 500) msg = "Something went wrong on our side. Please try again in a minute.";
    var err = new Error(msg || raw || "Something went wrong. Please try again.");
    err.status = status;
    err.code = code;
    err.raw = raw;
    return err;
  }

  function call(path, opts) {
    opts = opts || {};
    var headers = { apikey: CFG.key, Accept: "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (opts.prefer) headers.Prefer = opts.prefer;
    if (opts.token) headers.Authorization = "Bearer " + opts.token;
    return fetch((CFG.url || "/sb") + path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      cache: "no-store"
    }).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = { message: text }; }
        if (!res.ok) throw failure(res.status, data);
        return data;
      });
    }, function () {
      throw new Error("We couldn't reach the server. Please check your internet connection and try again.");
    });
  }

  function refresh(s) {
    if (!refreshing) {
      refreshing = call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token } })
        .then(keep, function (err) {
          if (err.status && err.status < 500) write(null);   /* the refresh token is no longer valid: log out */
          throw err;
        })
        .then(function (fresh) { refreshing = null; return fresh; }, function (err) { refreshing = null; throw err; });
    }
    return refreshing;
  }

  /* The current session, refreshed when it has less than a minute left; null when logged out. */
  function session() {
    var s = read();
    if (!s || !s.access_token) return Promise.resolve(null);
    if (s.expires_at - Date.now() / 1000 > 60) return Promise.resolve(s);
    return refresh(s).catch(function (err) {
      if (err.status && err.status < 500) return null;
      throw err;
    });
  }

  /* Calls that act as the logged-in person (their access rules apply). Anonymous if nobody is logged in. */
  function asUser(path, opts) {
    return session().then(function (s) {
      opts = opts || {};
      if (s) opts.token = s.access_token;
      return call(path, opts).catch(function (err) {
        if (err.status === 401 && s) write(null);
        throw err;
      });
    });
  }

  var VFDB = {
    ready: !!CFG.key,
    signIn: function (email, password) {
      return call("/auth/v1/token?grant_type=password", { method: "POST", body: { email: email, password: password } }).then(keep);
    },
    signOut: function () {
      var s = read();
      write(null);
      if (!s) return Promise.resolve();
      return call("/auth/v1/logout", { method: "POST", token: s.access_token }).catch(function () { /* already logged out */ });
    },
    keepOnDevice: function (yes) {
      write(null);
      try { if (yes) localStorage.setItem(STORE + "_keep", "1"); else localStorage.removeItem(STORE + "_keep"); } catch (e) { /* blocked */ }
    },
    session: session,
    /* Clients log in with a code sent to their mobile number (on WhatsApp, via the send-otp hook).
       phone: 10-digit Indian mobile number, or "+<country code> <number>" for other countries. */
    otpSend: function (phone) {
      return call("/auth/v1/otp", { method: "POST", body: { phone: e164(phone), create_user: true } });
    },
    otpVerify: function (phone, code) {
      return call("/auth/v1/verify", { method: "POST", body: { type: "sms", phone: e164(phone), token: code } }).then(keep);
    },
    user: function () { var s = read(); return s ? s.user : null; },
    updateUser: function (attrs) {
      return session().then(function (s) {
        if (!s) throw failure(401, { error_code: "session_expired" });
        return call("/auth/v1/user", { method: "PUT", token: s.access_token, body: attrs }).then(function (user) {
          var cur = read();
          if (cur) { cur.user = user; write(cur); }
          return user;
        });
      });
    },
    recover: function (email, redirectTo) {
      return call("/auth/v1/recover?redirect_to=" + encodeURIComponent(redirectTo), { method: "POST", body: { email: email } });
    },
    /* After an email link, store the session it carries, tidy the address bar, and say what kind of link it was.
       Two kinds of link arrive here:
       - ?token_hash=...&type=invite (our invite email): the page checks the one-time token itself, so the link
         doesn't depend on Supabase's Site URL setting, and email scanners that only open the link can't use it up;
       - #access_token=... or #error=... (Supabase's own links, e.g. password reset): the result is in the # part. */
    fromLink: function () {
      var LINK_EXPIRED = "That link has expired or was already used. Please ask the admin for a new invite, or use \"Forgot password?\".";
      var q = new URLSearchParams(location.search), th = q.get("token_hash"), kind = q.get("type");
      if (th && /^(invite|recovery|magiclink|signup|email)$/.test(kind || "")) {
        q.delete("token_hash"); q.delete("type");
        history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
        return call("/auth/v1/verify", { method: "POST", body: { type: kind, token_hash: th } }).then(function (data) {
          var s = keep(data);
          return { type: kind, user: s.user };
        }, function (err) {   /* an expired or used link has its own message (otp_expired also means a wrong WhatsApp code) */
          return { error: err.code === "otp_expired" || /expired|invalid/i.test(err.raw || "") ? LINK_EXPIRED : err.message };
        });
      }
      var h = location.hash.replace(/^#/, "");
      if (!/(^|&)(access_token|error)=/.test(h)) return Promise.resolve(null);
      var p = new URLSearchParams(h);
      history.replaceState(null, "", location.pathname + location.search);
      if (p.get("error")) {
        var expired = p.get("error_code") === "otp_expired";
        return Promise.resolve({ error: expired ? LINK_EXPIRED
                                                : (p.get("error_description") || "That link didn't work. Please ask for a new one.").replace(/\+/g, " ") });
      }
      var s = keep({ access_token: p.get("access_token"), refresh_token: p.get("refresh_token"),
                     expires_at: +p.get("expires_at") || 0, expires_in: +p.get("expires_in") || 3600 });
      return call("/auth/v1/user", { token: s.access_token }).then(function (user) {
        s.user = user;
        write(s);
        return { type: p.get("type") || "", user: user };
      });
    },
    select: function (table, query) { return asUser("/rest/v1/" + table + (query ? "?" + query : "")); },
    insert: function (table, rows) { return asUser("/rest/v1/" + table, { method: "POST", body: rows, prefer: "return=representation" }); },
    update: function (table, query, values) {
      return asUser("/rest/v1/" + table + "?" + query, { method: "PATCH", body: values, prefer: "return=representation" });
    },
    remove: function (table, query) { return asUser("/rest/v1/" + table + "?" + query, { method: "DELETE", prefer: "return=representation" }); },
    rpc: function (name, args) { return asUser("/rest/v1/rpc/" + name, { method: "POST", body: args || {} }); },
    /* Call an Edge Function as the logged-in person. Resolves with { status, data } whatever the status code, so the
       page can show the function's own message. Rejects only when the server can't be reached. */
    fn: function (name, body) {
      return session().catch(function () { return null; }).then(function (s) {
        var headers = { apikey: CFG.key, "Content-Type": "application/json" };
        if (s) headers.Authorization = "Bearer " + s.access_token;
        return fetch((CFG.url || "/sb") + "/functions/v1/" + name, {
          method: "POST", headers: headers, body: JSON.stringify(body || {}), cache: "no-store"
        }).then(function (res) {
          return res.text().then(function (t) {
            var data = {};
            try { data = t ? JSON.parse(t) : {}; } catch (e) { data = {}; }
            return { status: res.status, data: data };
          });
        }, function () {
          throw new Error("We couldn't reach the server. Please check your internet connection and try again.");
        });
      });
    }
  };
  window.VFDB = VFDB;
})();
