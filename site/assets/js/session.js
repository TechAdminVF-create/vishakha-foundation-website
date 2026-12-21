/* Vishakha Foundation: join a video session (/session/?id=<booking id>).
   Asks the session-join Edge Function for this person's own link into the private video room, then sends them in.
   Only the booking's client and its expert get in; the room opens 15 minutes before the start. */
(function () {
  "use strict";
  var DB = window.VFDB;
  var $ = function (s) { return document.querySelector(s); };
  var card = $("[data-session-card]");
  if (!DB || !card) return;

  var TZ = (window.VF_SB || {}).tz || "Asia/Kolkata";
  var TIME = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  var DAY = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });
  var id = new URLSearchParams(location.search).get("id") || "";
  var here = "/session/?id=" + encodeURIComponent(id);
  var timer = null, ticker = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function icon(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function show(title, text, actions) {
    clearInterval(ticker);
    $("[data-count]").hidden = true;
    $("[data-title]").textContent = title;
    $("[data-text]").innerHTML = text || "";
    $("[data-actions]").innerHTML = actions || "";
  }
  function btn(href, label, cls, ico) {
    return '<a class="btn ' + (cls || "btn-teal") + '" href="' + esc(href) + '">' + (ico ? icon(ico) : "") + esc(label) + "</a>";
  }

  function loginChoice(note) {
    show("Log in to join your session",
      (note ? esc(note) + " " : "") + "For privacy, only the client and the expert of this session can enter the room.",
      btn("/login?next=" + encodeURIComponent(here), "I'm the client", "btn-teal", "log-in") +
      btn("/expert-login/?next=" + encodeURIComponent(here), "I'm the expert", "btn-outline", "user"));
  }

  function countdown(to) {
    var el = $("[data-count]");
    el.hidden = false;
    function tick() {
      var left = Math.max(0, Math.round((to - Date.now()) / 1000));
      var h = Math.floor(left / 3600), m = Math.floor((left % 3600) / 60), s = left % 60;
      el.textContent = left > 0 ? "Room opens in " + (h ? h + "h " : "") + (h || m ? m + "m " : "") + s + "s" : "Opening…";
    }
    tick();
    clearInterval(ticker);
    ticker = setInterval(tick, 1000);
  }

  function handle(r) {
    var d = r.data || {};
    clearTimeout(timer);
    if (d.status === "ready" && d.url) {
      show("Your room is ready", "Taking you in now. Allow your camera and microphone when your browser asks.",
        btn(d.url, "Enter the room", "btn-teal", "video"));
      setTimeout(function () { location.assign(d.url); }, 800);
      return;
    }
    if (d.status === "early") {
      var opens = new Date(d.opens_at), starts = new Date(d.starts_at);
      show("Your session starts at " + TIME.format(starts),
        esc(DAY.format(starts)) + ". The room opens at <strong>" + esc(TIME.format(opens)) + "</strong>, 15 minutes before. " +
        "Keep this page open and we'll take you in automatically.", "");
      countdown(opens.getTime());
      /* ask again just after the room opens (and at least once a minute, in case this device's clock is off) */
      timer = setTimeout(load, Math.min(Math.max(opens.getTime() - Date.now() + 1500, 1500), 60e3));
      return;
    }
    if (d.status === "ended") {
      show("This session has ended", "The room for this session is closed. We hope it helped.",
        d.role === "expert" ? btn("/expert/", "Back to the Expert Portal", "btn-teal", "arrow-left")
                            : btn("/book", "Book another session", "btn-teal", "calendar-check"));
      return;
    }
    if (d.status === "not_video") {
      show(d.mode === "phone" ? "This is a phone session" : "This is a chat session",
        d.mode === "phone" ? "There's no video room for this session. Your expert will call your registered mobile number at the session time."
                           : "There's no video room for this session. Chat details are shared before the session.", "");
      return;
    }
    if (d.status === "cancelled") { show("This session is no longer active", "It may have been cancelled or rescheduled. Please check your account or contact us.", ""); return; }
    if (d.status === "not_found" || r.status === 404) { show("We couldn't find this session", "Please use the link from your booking email or your account.", ""); return; }
    if (d.status === "not_yours" || r.status === 403) {
      show("This session belongs to another account",
        "You're logged in with an account that isn't part of this session. Log out, then log in with the account you booked or were booked with.",
        '<button class="btn btn-teal" type="button" data-switch>' + icon("log-out") + "Log out and switch account</button>");
      return;
    }
    if (d.status === "login" || r.status === 401) { loginChoice(); return; }
    show("We couldn't open the room", esc(d.error || "Please try again in a minute."),
      '<button class="btn btn-teal" type="button" data-retry>' + icon("rotate-cw") + "Try again</button>");
  }

  function load() {
    show("Getting your room ready…", "Just a moment.", "");
    DB.session().catch(function () { return null; }).then(function (s) {
      if (!s) { loginChoice(); return; }
      return DB.fn("session-join", { booking_id: id }).then(handle);
    }).catch(function (err) {
      show("We couldn't reach the server", esc(err.message),
        '<button class="btn btn-teal" type="button" data-retry>' + icon("rotate-cw") + "Try again</button>");
    });
  }

  card.addEventListener("click", function (e) {
    if (e.target.closest("[data-retry]")) load();
    if (e.target.closest("[data-switch]")) DB.signOut().then(function () { loginChoice("You've been logged out."); });
  });

  if (!/^[0-9a-f-]{36}$/i.test(id)) { show("We couldn't find this session", "Please use the link from your booking email or your account.", ""); return; }
  load();
})();
