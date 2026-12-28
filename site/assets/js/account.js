/* Vishakha Foundation — My Account: profile, and booked / upcoming / past sessions. */
(function () {
  "use strict";
  var A = window.VFAuth;
  if (!A) return;
  var user = A.user();
  if (!user) { location.replace("/login?next=/account"); return; }
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var experts = {};
  (window.VF_EXPERTS || []).forEach(function (e) { experts[e.slug] = e; });
  var MODES = { video: ["Video call", "video"], phone: ["Voice call", "phone-call"] };
  var STATUS = { requested: ["Awaiting confirmation", "pending"], confirmed: ["Confirmed", "ok"],
                 completed: ["Completed", "done"], cancelled: ["Cancelled", "off"], lapsed: ["Not confirmed", "off"],
                 awaiting_payment: ["Awaiting payment", "pending"], missed: ["Missed", "off"], refund_due: ["Refund in progress", "pending"] };
  function inr(paise) {
    var s = String(Math.round(paise / 100)), head = s.slice(0, -3), tail = s.slice(-3);
    return "\u20B9" + (head ? head.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + tail;
  }
  function when(b) { return b.starts_at || b.at || (b.date || "9999") + " " + b.time; }   /* requests with no time yet go last */
  var helpEmail = ($("[data-help-email]") || {}).textContent || "";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function icon(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function parse(iso) { var p = String(iso).split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function isPast(b) {
    if (b.status === "completed" || b.status === "cancelled" || b.status === "missed") return true;
    if (b.ends_at) return Date.parse(b.ends_at) < Date.now();
    return !!b.date && parse(b.date) < today();   /* a request with no time yet stays upcoming */
  }
  function initials(n) { return (n || "").trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase(); }

  /* Header */
  function renderHead() {
    var first = (user.name || "").trim().split(/\s+/)[0];
    $("[data-hello]").textContent = first ? "Hello, " + first : "Hello";
    $("[data-phone]").innerHTML = icon("badge-check") + esc(A.formatPhone(user.phone)) + " · Verified";
    var ini = $("[data-initials]");
    if (initials(user.name)) ini.textContent = initials(user.name); else ini.innerHTML = icon("user");
  }

  /* Sessions */
  function title(b) { return (MODES[b.mode] || [b.mode])[0] + " with " + (b.expert ? b.expert.name : "the best available expert"); }
  function card(b, past) {
    var d = b.date ? parse(b.date) : null, mode = MODES[b.mode] || [b.mode, "calendar"];
    var st = STATUS[past && b.status === "requested" ? "lapsed" : b.status] || STATUS.requested;
    var ex = b.expert && experts[b.expert.slug];
    var mail = "mailto:" + helpEmail + "?subject=" + encodeURIComponent("Reschedule or cancel: " + title(b) + ", " +
               (d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) + ", " + b.time : "time to be arranged"));
    var join = "";
    if (!past && b.status === "confirmed") {
      join = b.starts_at && b.mode === "video"
        ? '<a class="btn btn-teal btn-sm" href="/session/?id=' + encodeURIComponent(b.id) + '" target="_blank" rel="noopener">' + icon("video") + "Join video session</a>" +
          '<span class="s-note">The room opens 15 minutes before the start.</span>'
        : b.starts_at && b.mode === "phone"
          ? '<span class="s-note">' + icon("phone-call") + "Your expert will call you on this number at the session time.</span>"
          : '<span class="s-note">' + icon("mail") + "Joining details come by email before the session</span>";
    }
    var paid = b.paid && b.amount ? '<span class="s-note">' + icon("badge-check") + "Paid " + inr(b.amount) + "</span>" : "";
    var actions = past
      ? '<a class="btn btn-outline btn-sm" href="/book' + (b.expert ? "?expert=" + encodeURIComponent(b.expert.slug) : "") + '">' + icon("rotate-ccw") + "Book again</a>"
      : b.status === "refund_due"
        ? '<span class="s-note">' + icon("info") + "This time was taken before your payment arrived. We'll refund you in full.</span>"
        : join + paid + '<a class="link-btn" href="' + mail + '">Reschedule or cancel</a>';
    return '<li class="session' + (b.sample ? " is-sample" : "") + '">' +
      (d ? '<div class="s-date"><span>' + d.toLocaleDateString("en-GB", { month: "short" }) + "</span><b>" + d.getDate() + "</b><span>" +
             d.toLocaleDateString("en-GB", { weekday: "short" }) + "</span></div>"
         : '<div class="s-date s-tbc">' + icon("calendar-clock") + "<span>Time TBC</span></div>") +
      '<div class="s-main"><p class="s-title">' + esc(title(b)) + (b.sample ? ' <span class="sample-tag">Sample</span>' : "") + "</p>" +
        '<p class="s-meta">' + (ex && ex.photo ? '<img class="s-avatar" src="' + esc(ex.photo) + '" alt="">' : "") +
        icon("clock") + esc(b.time) + '<span class="dot" aria-hidden="true"></span>' + icon(mode[1]) + esc(mode[0]) + "</p></div>" +
      '<span class="status st-' + st[1] + '">' + st[0] + "</span>" +
      '<div class="s-actions">' + actions + "</div></li>";
  }
  function empty(kind) {
    return kind === "upcoming"
      ? '<div class="sessions-empty"><span class="icon-tile">' + icon("calendar-check") + "</span><h3>No upcoming sessions</h3>" +
        "<p>When you book a session, it appears here with its date, time and status.</p>" +
        '<a class="btn btn-teal" href="/book">Book a session ' + icon("arrow-right") + "</a></div>"
      : '<div class="sessions-empty"><span class="icon-tile">' + icon("history") + "</span><h3>No past sessions yet</h3>" +
        "<p>After your first session, you'll find it here with your expert's name and the date.</p></div>";
  }
  function render() {
    return A.bookings().catch(function (err) {
      if (err && err.status === 401) { location.replace("/login?next=/account"); return []; }
      throw err;
    }).then(function (list) {
      var up = list.filter(function (b) { return !isPast(b); }).sort(function (a, b) { return when(a).localeCompare(when(b)); });
      var past = list.filter(isPast).sort(function (a, b) { return when(b).localeCompare(when(a)); });
      $$("[data-count=all]").forEach(function (e) { e.textContent = list.length; });
      $$("[data-count=upcoming]").forEach(function (e) { e.textContent = up.length; });
      $$("[data-count=past]").forEach(function (e) { e.textContent = past.length; });
      $("[data-panel=upcoming]").innerHTML = up.length ? '<ul class="sessions">' + up.map(function (b) { return card(b, false); }).join("") + "</ul>" : empty("upcoming");
      $("[data-panel=past]").innerHTML = past.length ? '<ul class="sessions">' + past.map(function (b) { return card(b, true); }).join("") + "</ul>" : empty("past");
      var hasSamples = list.some(function (b) { return b.sample; });
      var sampleBtn = $("[data-sample]");
      if (sampleBtn) sampleBtn.textContent = hasSamples ? "Remove sample sessions" : "Show sample sessions";
    });
  }

  /* Tabs */
  var tabs = $$("[data-tab]");
  function select(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $("[data-panel=" + t.getAttribute("data-tab") + "]").hidden = !on;
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { select(t); });
    t.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      select(n); n.focus();
    });
  });

  /* Profile */
  var view = $("[data-profile-view]"), form = $("[data-profile-form]"), editBtn = $("[data-edit]");
  function row(label, value) { return "<div><dt>" + label + "</dt><dd>" + (value ? esc(value) : '<span class="tba">Not added</span>') + "</dd></div>"; }
  function renderProfile() {
    view.innerHTML = row("Name", user.name) +
      "<div><dt>Mobile</dt><dd>" + esc(A.formatPhone(user.phone)) + ' <span class="verified">' + icon("badge-check") + "Verified</span></dd></div>" +
      row("Email", user.email) + row("Age", user.age) + row("Gender", user.gender) + row("Occupation", user.occupation);
  }
  editBtn.addEventListener("click", function () {
    ["name", "email", "age", "gender", "occupation"].forEach(function (k) { form.elements[k].value = user[k] || ""; });
    view.hidden = true; editBtn.hidden = true; form.hidden = false;
    form.elements.name.focus();
  });
  $("[data-cancel]", form).addEventListener("click", function () { form.hidden = true; view.hidden = false; editBtn.hidden = false; editBtn.focus(); });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("[data-error]", form);
    if (!form.checkValidity()) { err.textContent = "Please add your name and age."; form.reportValidity(); return; }
    err.textContent = "";
    var f = form.elements;
    A.saveProfile({ name: f.name.value.trim(), email: f.email.value.trim(), age: f.age.value, gender: f.gender.value, occupation: f.occupation.value.trim() })
      .then(function () {
        user = A.user();
        renderProfile(); renderHead();
        form.hidden = true; view.hidden = false; editBtn.hidden = false; editBtn.focus();
      });
  });

  /* Preview only: sample sessions, so the layout can be reviewed before real bookings exist. */
  var banner = $("[data-preview-banner]");
  if (!A.preview) { if (banner) banner.hidden = true; }
  else {
    $("[data-sample]").addEventListener("click", function () {
      A.bookings().then(function (list) {
        if (list.some(function (b) { return b.sample; })) return A.removeBookings(function (b) { return b.sample; });
        var t = today();
        function day(n) { var d = new Date(t); d.setDate(d.getDate() + n); return iso(d); }
        function who(slug) { var e = experts[slug]; return e ? { slug: e.slug, name: e.name } : null; }
        return [{ mode: "video", expert: who("khyati-nayak"), date: day(3), time: "11:30 AM", status: "confirmed" },
                { mode: "phone", expert: who("naveen-mandhotra"), date: day(-9), time: "04:00 PM", status: "completed" },
                { mode: "phone", expert: who("simran-solanki"), date: day(-24), time: "05:30 PM", status: "completed" }]
          .reduce(function (p, b) { return p.then(function () { return A.addBooking(Object.assign(b, { sample: true })); }); }, Promise.resolve());
      }).then(render);
    });
  }

  renderHead();
  renderProfile();
  render();
})();
