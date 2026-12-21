/* Vishakha Foundation: Expert Portal (/expert).
   Shows the logged-in expert's booked sessions (with the client's details), their open times, and lets them add or
   remove open times and change their password. What each expert can see or change is enforced by the database's
   access rules (supabase/setup.sql); this page only asks. Times are shown and entered in India time. */
(function () {
  "use strict";
  var DB = window.VFDB;
  if (!DB) return;
  var CFG = window.VF_SB || {};
  var TZ = CFG.tz || "Asia/Kolkata", OFFSET = CFG.tzOffset || "+05:30";
  var INFO = window.VF_EXPERT_INFO || {};
  var LOGIN = "/expert-login/";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var me = null, slots = [], bookings = [], loadedAt = 0;
  var MODES = { video: ["Video call", "video"], phone: ["Phone call", "phone"], chat: ["Chat session", "message-square"] };
  var STATUS = { confirmed: ["Confirmed", "ok"], completed: ["Completed", "done"], cancelled: ["Cancelled", "off"], no_show: ["Didn't attend", "off"] };
  var NOTICE_HOURS = 2;   /* keep in step with public.booking_notice() in supabase/setup.sql */
  var MAX_LEN = 35;       /* longest session allowed; the database refuses anything longer */
  var EARLY_MIN = 15;     /* the video room opens this many minutes before a session (see session-join) */
  var PREFS = "vf_expert_add_prefs";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function icon(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }

  /* ---------- India time ---------- */
  function fmt(locale, opts) { opts.timeZone = TZ; return new Intl.DateTimeFormat(locale, opts); }
  var F = {
    day: fmt("en-GB", { weekday: "short", day: "numeric", month: "short" }),
    weekday: fmt("en-GB", { weekday: "long" }),
    wk: fmt("en-GB", { weekday: "short" }),
    dnum: fmt("en-GB", { day: "numeric" }),
    mon: fmt("en-GB", { month: "short" }),
    time: fmt("en-US", { hour: "numeric", minute: "2-digit" }),
    key: fmt("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" })
  };
  function dayKey(d) { return F.key.format(d); }                                      /* "2026-12-23" in India */
  function at(key, hhmm) { return new Date(key + "T" + hhmm + ":00" + OFFSET); }      /* India date + time → instant */
  function addDays(key, n) { var d = new Date(key + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayLabel(d) {
    var k = dayKey(d), today = dayKey(new Date());
    return k === today ? "Today, " + F.day.format(d) : k === addDays(today, 1) ? "Tomorrow, " + F.day.format(d) : F.day.format(d);
  }
  function span(a, b) { return F.time.format(a) + " – " + F.time.format(b); }
  function phoneLabel(p) {
    p = String(p || "").replace(/\D/g, "");
    return p.length === 12 && p.slice(0, 2) === "91" ? "+91 " + p.slice(2, 7) + " " + p.slice(7) : (p ? "+" + p : "");
  }

  /* ---------- small UI helpers ---------- */
  var toastTimer;
  function toast(text) {
    var t = $("[data-toast]");
    t.textContent = text;
    t.hidden = false;
    t.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("is-on"); setTimeout(function () { t.hidden = true; }, 300); }, 4200);
  }
  function fail(form, text) { $("[data-error]", form).textContent = text || ""; }
  function busy(form, on) { var b = $("button[type=submit]", form); b.disabled = on; b.classList.toggle("is-busy", on); }
  function sessionEnded(x) {
    if (x && (x.status === 401 || x.code === "PGRST301" || x.code === "PGRST303" || x.code === "session_expired")) {
      location.replace(LOGIN + "?next=/expert/");
      return true;
    }
    return false;
  }

  /* ---------- tabs ---------- */
  var tabs = $$("[data-tab]");
  function selectTab(name, focus) {
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-tab") === name;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      if (on && focus) t.focus();
    });
    $$("[data-panel]").forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== name; });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t.getAttribute("data-tab")); });
    t.addEventListener("keydown", function (e) {
      var d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length].getAttribute("data-tab"), true); }
    });
  });

  /* ---------- header ---------- */
  function renderHead(user) {
    var first = me.name.replace(/^Dr\.?\s+/i, "").split(/\s+/)[0];
    $("[data-hello]").textContent = "Welcome, " + (/^Dr\.?\s/i.test(me.name) ? "Dr. " : "") + first;
    $("[data-email]").innerHTML = icon("badge-check") + esc(user.email || "");
    $("[data-acct-email]").textContent = user.email || "";
    $("[data-profile-link]").href = "/team/" + encodeURIComponent(me.slug);
    var pic = INFO[me.slug] && INFO[me.slug].photo, av = $("[data-avatar]");
    if (pic) av.innerHTML = '<img src="' + esc(pic) + '" alt="">';
    else av.textContent = me.name.replace(/^Dr\.?\s+/i, "").split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase();
    var changed = user.user_metadata && user.user_metadata.password_changed;
    $("[data-pw-notice]").hidden = !!changed;
  }

  /* ---------- sessions ---------- */
  function sessionCard(b, past) {
    var s = new Date(b.starts_at), e = new Date(b.ends_at), mode = MODES[b.mode] || [b.mode, "calendar"];
    var st = STATUS[b.status] || STATUS.confirmed;
    if (past && b.status === "confirmed") st = ["Session time passed", "done"];
    var details = [];
    if (b.concern) details.push('<li><b>Concern</b><span class="chip">' + esc(b.concern) + "</span></li>");
    if (b.note) details.push("<li><b>Note from client</b><span>" + esc(b.note) + "</span></li>");
    var contact = [];
    if (b.client_phone) contact.push('<a href="tel:+' + esc(String(b.client_phone).replace(/\D/g, "")) + '">' + icon("phone") + esc(phoneLabel(b.client_phone)) + "</a>");
    if (b.client_email) contact.push('<a href="mailto:' + esc(b.client_email) + '">' + icon("mail") + esc(b.client_email) + "</a>");
    if (contact.length) details.push("<li><b>Contact</b><span class=\"s-contact\">" + contact.join("") + "</span></li>");
    if (!past && b.status === "confirmed") {
      var opens = s.getTime() - EARLY_MIN * 60e3;
      var join = b.mode === "video"
        ? '<a class="btn btn-teal btn-sm" href="/session/?id=' + encodeURIComponent(b.id) + '" target="_blank" rel="noopener">' + icon("video") + "Join video session</a>" +
          (Date.now() < opens ? '<span class="s-note">The room opens at ' + esc(F.time.format(new Date(opens))) + "</span>" : "")
        : b.mode === "phone" ? '<span class="s-note">' + icon("phone") + "Please call the client at the session time.</span>"
        : '<span class="s-note">' + icon("message-square") + "Chat details will be shared before the session.</span>";
      details.push('<li class="s-join">' + join + "</li>");
    }
    return '<li class="session ex-session">' +
      '<div class="s-date"><span>' + F.mon.format(s) + "</span><b>" + F.dnum.format(s) + "</b><span>" + F.wk.format(s) + "</span></div>" +
      '<div class="s-main"><p class="s-title">' + esc(mode[0]) + " with " + esc(b.client_name) + "</p>" +
        '<p class="s-meta">' + icon("clock") + esc(span(s, e)) + '<span class="dot" aria-hidden="true"></span>' + icon(mode[1]) + esc(mode[0]) +
        (b.client_age ? '<span class="dot" aria-hidden="true"></span>' + icon("user") + "Age " + esc(b.client_age) : "") + "</p></div>" +
      '<span class="status st-' + st[1] + '">' + st[0] + "</span>" +
      (details.length ? '<ul class="s-details">' + details.join("") + "</ul>" : "") + "</li>";
  }
  function empty(kind) {
    var copy = {
      upcoming: ["calendar-check", "No upcoming sessions", "When a client books one of your open times, it appears here with their details."],
      past: ["history", "No past sessions yet", "Sessions move here once their time has passed."]
    }[kind];
    return '<div class="sessions-empty"><span class="icon-tile">' + icon(copy[0]) + "</span><h3>" + copy[1] + "</h3><p>" + copy[2] + "</p>" +
      (kind === "upcoming" ? '<button class="btn btn-teal" type="button" data-show-avail>' + icon("calendar-plus") + "Add available times</button>" : "") + "</div>";
  }

  /* ---------- availability ---------- */
  function availability(now) {
    var soon = now + NOTICE_HOURS * 3600e3;
    var live = slots.filter(function (x) { return new Date(x.ends_at).getTime() > now; });
    if (!live.length) {
      return '<div class="sessions-empty"><span class="icon-tile">' + icon("calendar-plus") + "</span><h3>No times added yet</h3>" +
        "<p>Clients can only book the times you add. Use <strong>Add available times</strong> to open your calendar.</p></div>";
    }
    var days = [], byDay = {};
    live.forEach(function (x) {
      var k = dayKey(new Date(x.starts_at));
      if (!byDay[k]) { byDay[k] = []; days.push(k); }
      byDay[k].push(x);
    });
    return '<div class="avail">' + days.map(function (k) {
      var list = byDay[k], first = new Date(list[0].starts_at);
      var open = list.filter(function (x) { return x.status === "open"; }).length, booked = list.length - open;
      var chips = list.map(function (x) {
        var s = new Date(x.starts_at), e = new Date(x.ends_at), label = span(s, e);
        if (x.status === "booked") return '<li class="av-slot is-booked"><span>' + esc(label) + '</span><span class="av-tag">Booked</span></li>';
        var tooSoon = s.getTime() <= soon;
        return '<li class="av-slot' + (tooSoon ? " is-soon" : "") + '"' + (tooSoon ? ' title="Less than ' + NOTICE_HOURS + ' hours away, so clients can no longer book it"' : "") + ">" +
          "<span>" + esc(label) + "</span>" + (tooSoon ? '<span class="av-tag">Too soon to book</span>' : "") +
          '<button class="av-remove" type="button" data-remove="' + esc(x.id) + '" aria-label="Remove ' + esc(F.time.format(s)) + " on " + esc(F.day.format(s)) + '">' +
          icon("trash-2") + "</button></li>";
      }).join("");
      return '<section class="avail-day"><h3>' + esc(dayLabel(first)) + "<small>" + open + " open" + (booked ? " · " + booked + " booked" : "") + "</small></h3>" +
        '<ul class="av-slots">' + chips + "</ul></section>";
    }).join("") + "</div>";
  }

  function render() {
    var now = Date.now();
    var upcoming = bookings.filter(function (b) { return b.status === "confirmed" && new Date(b.ends_at).getTime() > now; });
    var past = bookings.filter(function (b) { return upcoming.indexOf(b) < 0; }).reverse();
    var open = slots.filter(function (x) { return x.status === "open" && new Date(x.starts_at).getTime() > now + NOTICE_HOURS * 3600e3; });
    var count = { upcoming: upcoming.length, past: past.length, open: open.length,
                  availability: slots.filter(function (x) { return x.status === "open" && new Date(x.starts_at).getTime() > now; }).length };
    Object.keys(count).forEach(function (k) { $$('[data-count="' + k + '"]').forEach(function (el) { el.textContent = count[k]; }); });
    $('[data-panel="upcoming"]').innerHTML = upcoming.length ? '<ul class="sessions">' + upcoming.map(function (b) { return sessionCard(b, false); }).join("") + "</ul>" : empty("upcoming");
    $('[data-panel="past"]').innerHTML = past.length ? '<ul class="sessions">' + past.map(function (b) { return sessionCard(b, true); }).join("") + "</ul>" : empty("past");
    $('[data-panel="availability"]').innerHTML = availability(now);
  }

  function load() {
    var from = at(dayKey(new Date()), "00:00").toISOString();
    return Promise.all([
      DB.select("slots", "select=id,starts_at,ends_at,status&expert_id=eq." + me.id + "&starts_at=gte." + encodeURIComponent(from) + "&order=starts_at.asc"),
      DB.select("bookings", "select=id,starts_at,ends_at,mode,status,concern,note,client_name,client_phone,client_email,client_age" +
                            "&expert_id=eq." + me.id + "&order=starts_at.asc")
    ]).then(function (r) {
      slots = r[0] || [];
      bookings = r[1] || [];
      loadedAt = Date.now();
      render();
    });
  }

  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-show-avail]")) { selectTab("availability"); $("#at-date").focus(); }
  });

  /* Remove an open time */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-remove]");
    if (!btn) return;
    btn.disabled = true;
    var x = slots.filter(function (s) { return s.id === btn.getAttribute("data-remove"); })[0];
    DB.remove("slots", "id=eq." + encodeURIComponent(btn.getAttribute("data-remove")) + "&status=eq.open").then(function (rows) {
      toast(rows && rows.length
        ? "Removed " + F.time.format(new Date(x.starts_at)) + " on " + F.day.format(new Date(x.starts_at)) + "."
        : "That time has just been booked, so it can't be removed. You'll find it under Upcoming.");
      return load();
    }).catch(function (err) {
      if (!sessionEnded(err)) { btn.disabled = false; toast(err.message); }
    });
  });

  /* ---------- add available times ---------- */
  var addForm = $("[data-add-form]");
  function plan() {
    var f = addForm, date = f.date.value, from = f.from.value, to = f.to.value, weeks = +f.repeat.value || 1;
    var len = Math.min(+f.len.value || 30, MAX_LEN);
    var step = len + (+f.gap.value || 0);
    if (!date) return { error: "Please choose a date." };
    var startMin = +from.slice(0, 2) * 60 + +from.slice(3), endMin = +to.slice(0, 2) * 60 + +to.slice(3);
    if (endMin <= startMin) return { error: "Please choose a To time later than the From time." };
    var starts = [];
    for (var m = startMin; m + len <= endMin; m += step) starts.push(("0" + Math.floor(m / 60)).slice(-2) + ":" + ("0" + m % 60).slice(-2));
    if (!starts.length) return { error: "That's shorter than one session (" + len + " minutes). Please widen the time range." };
    var rows = [], now = Date.now() + 5 * 60e3;
    for (var w = 0; w < weeks; w++) {
      var k = addDays(date, 7 * w);
      starts.forEach(function (hhmm) {
        var s = at(k, hhmm), e = new Date(s.getTime() + len * 60e3);
        rows.push({ starts_at: s, ends_at: e, past: s.getTime() <= now });
      });
    }
    return { rows: rows, starts: starts, weeks: weeks, len: len, step: step, date: date };
  }
  function overlaps(r) {
    return slots.some(function (x) { return r.starts_at < new Date(x.ends_at) && r.ends_at > new Date(x.starts_at); });
  }
  function preview() {
    var p = plan(), out = $("[data-add-preview]");
    fail(addForm, "");
    if (p.error) { out.textContent = ""; return; }
    var first = at(p.date, p.starts[0]);
    var times = p.starts.map(function (t) { return F.time.format(at(p.date, t)); });
    var text = p.starts.length + (p.starts.length === 1 ? " session" : " sessions") + " on " + F.day.format(first) + ": " + times.join(", ") + ".";
    if (p.weeks > 1) {
      var last = at(addDays(p.date, 7 * (p.weeks - 1)), p.starts[0]);
      text += " The same times every " + F.weekday.format(first) + " until " + F.day.format(last) + ": " + p.rows.length + " in all.";
    }
    text += " Each session is " + p.len + " minutes" + (p.starts.length > 1 && p.step > p.len ? ", with a " + (p.step - p.len) + "-minute break in between." : ".");
    out.textContent = text;
  }
  ["change", "input"].forEach(function (ev) { addForm.addEventListener(ev, preview); });
  addForm.len.addEventListener("change", savePrefs);
  addForm.gap.addEventListener("change", savePrefs);
  function savePrefs() {
    try { localStorage.setItem(PREFS, JSON.stringify({ len: addForm.len.value, gap: addForm.gap.value })); } catch (e) { /* storage blocked */ }
  }
  function loadPrefs() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(PREFS)); } catch (e) { /* storage blocked */ }
    var len = String((p && p.len) || (me && me.session_minutes <= MAX_LEN && me.session_minutes) || 30);
    if (addForm.len.querySelector('option[value="' + len + '"]')) addForm.len.value = len;
    if (p && p.gap && addForm.gap.querySelector('option[value="' + p.gap + '"]')) addForm.gap.value = p.gap;
  }

  addForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var p = plan();
    if (p.error) { fail(addForm, p.error); return; }
    var fresh = p.rows.filter(function (r) { return !r.past && !overlaps(r); });
    var skipped = p.rows.length - fresh.length;
    if (!fresh.length) { fail(addForm, "These times have already passed or are already in your calendar."); return; }
    fail(addForm, "");
    busy(addForm, true);
    var payload = fresh.map(function (r) { return { expert_id: me.id, starts_at: r.starts_at.toISOString(), ends_at: r.ends_at.toISOString() }; });
    DB.insert("slots", payload).then(function (rows) { return rows.length; }, function (err) {
      if (err.code !== "23P01" && err.code !== "23505") throw err;
      /* One of them clashes with a time added elsewhere: add them one at a time and skip the clashes. */
      var added = 0;
      return payload.reduce(function (chain, row) {
        return chain.then(function () {
          return DB.insert("slots", [row]).then(function () { added++; }, function (x) {
            if (x.code !== "23P01" && x.code !== "23505") throw x;
            skipped++;
          });
        });
      }, Promise.resolve()).then(function () { return added; });
    }).then(function (added) {
      busy(addForm, false);
      toast("Added " + added + (added === 1 ? " time" : " times") + " to your calendar." +
            (skipped ? " " + skipped + " skipped because they've passed or overlap times you already have." : ""));
      selectTab("availability");
      return load();
    }).catch(function (err) {
      busy(addForm, false);
      if (!sessionEnded(err)) fail(addForm, err.message);
    });
  });

  /* ---------- password ---------- */
  var pwForm = $("[data-pw-form]");
  function openPw() {
    pwForm.hidden = false;
    $$("[data-open-pw]").forEach(function (b) { if (b.closest(".account-box")) b.hidden = true; });
    pwForm.password.focus();
    pwForm.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function closePw() {
    pwForm.hidden = true;
    pwForm.reset();
    fail(pwForm, "");
    $$("[data-open-pw]").forEach(function (b) { b.hidden = false; });
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest("[data-open-pw]")) openPw();
    if (e.target.closest("[data-cancel-pw]")) closePw();
    var t = e.target.closest("[data-pw-toggle]");
    if (t) {
      var input = t.parentNode.querySelector("input"), showing = input.type === "text";
      input.type = showing ? "password" : "text";
      t.setAttribute("aria-pressed", String(!showing));
      t.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    }
  });
  pwForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var pw = pwForm.password.value, again = pwForm.confirm.value;
    var problem = pw.length < 8 ? "Please use at least 8 characters."
      : (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) ? "Please mix letters and numbers."
      : pw !== again ? "The two passwords don't match." : "";
    if (problem) { fail(pwForm, problem); return; }
    fail(pwForm, "");
    busy(pwForm, true);
    DB.updateUser({ password: pw, data: { password_changed: true } }).then(function () {
      busy(pwForm, false);
      closePw();
      $("[data-pw-notice]").hidden = true;
      toast("Your password has been changed.");
    }).catch(function (err) {
      busy(pwForm, false);
      if (!sessionEnded(err)) fail(pwForm, err.message);
    });
  });

  /* ---------- log out ---------- */
  $("[data-signout]").addEventListener("click", function () {
    DB.signOut().then(function () { location.replace(LOGIN + "?signed_out=1"); });
  });

  /* Refresh when the expert comes back to the tab, so new bookings show up. */
  function maybeReload() {
    if (me && document.visibilityState === "visible" && Date.now() - loadedAt > 60e3) load().catch(sessionEnded);
  }
  document.addEventListener("visibilitychange", maybeReload);
  window.addEventListener("focus", maybeReload);

  /* ---------- start ---------- */
  var today = dayKey(new Date());
  addForm.date.min = today;
  addForm.date.value = addDays(today, 1);

  DB.session().then(function (s) {
    if (!s) { location.replace(LOGIN + "?next=/expert/"); return; }
    return DB.rpc("my_expert").then(function (rows) {
      if (!rows || !rows.length) {
        return DB.signOut().then(function () { location.replace(LOGIN + "?e=not-expert"); });
      }
      me = rows[0];
      renderHead(s.user || {});
      loadPrefs();
      preview();
      return load().then(function () {
        $("[data-loading]").hidden = true;
        $("[data-portal]").hidden = false;
      });
    });
  }).catch(function (err) {
    if (sessionEnded(err)) return;
    var l = $("[data-loading]");
    l.innerHTML = icon("info") + esc(err.message) + ' <button class="link-btn" type="button" onclick="location.reload()">Try again</button>';
    l.classList.add("is-error");
  });
})();
