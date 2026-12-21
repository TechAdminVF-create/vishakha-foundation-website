/* Vishakha Foundation — "Book a Session" multi-step flow.
   Steps: choose → match (concerns → suggested experts) → mode/date/time → details → done.
   "Select your expert" goes to /team, whose cards come back here as /book?expert=<slug>.
   URL shortcuts: /book?expert=<slug> (opens the mode step) and /book?match=auto (opens the match step).

   Dates and times are the experts' real open times from the database (shown in IST). Choosing one sends a request,
   which the team confirms by call or email. An expert with no open times online can still be requested
   ("Request a time"), and so can anyone if the times can't be loaded. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var experts = window.VF_EXPERTS || [], AREAS = window.VF_AREAS || {};
  var state = { expert: null, cameFrom: "choose", mode: null, slot: null, flex: false, candidates: null };
  var MODES = { video: "Video Call", phone: "Voice Call" };
  /* Prices: each expert's own fee for a video call (fee) and for a voice call (voice_fee; none = video only). */
  function inr(n) {
    var s = String(Math.round(n)), head = s.slice(0, -3), tail = s.slice(-3);
    return "\u20B9" + (head ? head.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + tail;
  }
  function priceFor(e, mode) { return e && e.fee ? (mode === "phone" ? (e.voice_fee || null) : e.fee) : null; }
  function rangeOf(list, mode) {
    var all = list.map(function (e) { return priceFor(e, mode); }).filter(function (v) { return v; });
    if (!all.length) return null;
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    return lo === hi ? inr(lo) : inr(lo) + "\u2013" + inr(hi);
  }
  function priceLabel(mode) {
    if (state.expert) { var p = priceFor(state.expert, mode); return p ? inr(p) : null; }
    var list = pool();   /* "Let us assign": the experts whose times are shown, else every matching expert */
    if (!list.length) list = state.candidates && state.candidates.length ? state.candidates : experts;
    return rangeOf(list, mode);
  }

  function show(step) {
    $$(".book-step").forEach(function (s) { s.hidden = s.getAttribute("data-step") !== step; });
    var top = $(".book-wrap"); if (top && window.scrollY > top.offsetTop) window.scrollTo({ top: top.offsetTop - 120, behavior: "smooth" });
  }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function icon(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function avatar(e) {
    return e.photo ? '<span class="avatar"><img src="' + e.photo + '" alt="' + esc(e.name + ", " + e.role) + '"></span>'
                   : '<span class="avatar">' + icon("user") + "</span>";
  }
  function find(slug) { return experts.filter(function (e) { return e.slug === slug; })[0] || null; }

  /* Step: choose. "Select your expert" is a plain link to /team. */
  $("[data-go=auto]").addEventListener("click", function () { show("match"); var s = $("#m-main"); if (s) s.focus(); });

  /* Step: match. Rank experts by the concerns chosen (and language), show the best few, let the visitor pick. */
  var form = $("[data-match-form]"), results = $("[data-match-results]"), list = $("[data-match-list]"), more = $("[data-more]");
  var SHOW = 3, ranked = [], expanded = false;
  function rank() {
    var main = form.elements.main.value, also = form.elements.also.value, lang = form.elements.lang.value;
    return experts.map(function (e, order) {
      var tags = e.tags || {}, score = 0;
      if (tags[main]) score += 10 + Math.min(tags[main], 3);
      if (also && also !== main && tags[also]) score += 4;
      var speaks = !!lang && e.languages.indexOf(lang) > -1;
      if (speaks && score) score += 3;
      return { e: e, score: score, order: order, speaks: speaks };
    }).filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score || a.order - b.order; });
  }
  function item(r) {
    var e = r.e, main = form.elements.main.value, also = form.elements.also.value;
    var tags = [main, also].filter(function (k, i, a) { return k && a.indexOf(k) === i && e.tags[k]; })
      .map(function (k) { return '<span class="mi-tag">' + icon("check") + esc(AREAS[k]) + "</span>"; }).join("");
    var facts = [e.fee ? icon("indian-rupee") + inr(e.fee) + " video" + (e.voice_fee ? " \u00B7 " + inr(e.voice_fee) + " voice" : "") : "",
                 e.years ? icon("briefcase") + esc(e.years) : "", e.languages.length ? icon("languages") + esc(e.languages.join(", ")) : ""]
      .filter(Boolean).map(function (f) { return "<span>" + f + "</span>"; }).join("");
    return '<li class="match-item">' + avatar(e) +
      '<div class="mi-body"><strong>' + esc(e.name) + "</strong><small>" + esc(e.role) + "</small>" +
      '<div class="mi-tags">' + tags + "</div>" + (facts ? '<p class="mi-facts">' + facts + "</p>" : "") + "</div>" +
      '<div class="mi-actions"><button class="btn btn-teal btn-sm" type="button" data-choose="' + e.slug + '">Select</button>' +
      '<a href="/team/' + e.slug + '" target="_blank" rel="noopener">View profile</a></div></li>';
  }
  function render() {
    var shown = expanded ? ranked : ranked.slice(0, SHOW);
    list.innerHTML = shown.map(item).join("");
    var rest = ranked.length - shown.length;
    more.hidden = rest <= 0;
    more.textContent = "Show " + rest + " more matching expert" + (rest === 1 ? "" : "s");
    $$("[data-choose]", list).forEach(function (b) {
      b.addEventListener("click", function () { state.expert = find(b.getAttribute("data-choose")); state.cameFrom = "match"; openMode(); });
    });
  }
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var err = $("[data-error]", form), main = form.elements.main.value, lang = form.elements.lang.value;
    if (!main) { err.textContent = "Please choose your main concern."; form.elements.main.focus(); return; }
    err.textContent = "";
    ranked = rank(); expanded = false;
    var title = $("[data-results-title]"), note = $("[data-results-note]");
    title.textContent = ranked.length ? "Experts who can help with " + AREAS[main].toLowerCase() : "No matching experts yet";
    var anySpeaks = ranked.some(function (r) { return r.speaks; });
    note.hidden = !(lang && ranked.length && !anySpeaks);
    note.textContent = "None of these experts have listed " + lang + " yet, so here are the closest matches.";
    render();
    results.hidden = false;
    title.focus({ preventScroll: true });
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  more.addEventListener("click", function () { expanded = true; render(); });
  $("[data-auto]").addEventListener("click", function () {
    state.expert = null; state.cameFrom = "match";
    state.candidates = ranked.length ? ranked.map(function (r) { return r.e; }) : null;
    openMode();
  });

  /* Step: mode + real open times */
  var DB = window.VFDB && window.VFDB.ready ? window.VFDB : null, PHONE = window.VF_HELP_PHONE || "";
  var TZ = (window.VF_SB || {}).tz || "Asia/Kolkata";
  var F = {
    day: new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" }),
    date: new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }),
    time: new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }),
    key: new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
  };
  var db = { ready: null, bySlug: {}, byId: {} };   /* experts as stored in the database: id and session types */
  var slots = [], failed = false, loading = Promise.resolve();
  function first(name) { return String(name || "").split(/\s+/).slice(0, /^Dr\.?$/.test(String(name).split(/\s+/)[0]) ? 2 : 1).join(" "); }
  function loadExperts() {
    if (!DB) return Promise.reject(new Error("no database"));
    if (!db.ready) {
      db.ready = DB.select("experts", "select=id,slug,modes").then(function (rows) {
        (rows || []).forEach(function (r) { db.bySlug[r.slug] = r; db.byId[r.id] = r; });
      }, function (err) { db.ready = null; throw err; });
    }
    return db.ready;
  }
  function pool() {   /* experts whose open times are shown: the chosen one, or (we assign) the matches / everyone */
    if (state.expert) return [state.expert];
    var list = state.candidates && state.candidates.length ? state.candidates : experts;
    return list.filter(function (e) { return db.bySlug[e.slug]; });
  }
  function offers(e, mode) {   /* the database's answer, else the website's own list */
    var d = db.bySlug[e.slug], modes = (d && d.modes) || e.modes;
    return !modes || modes.indexOf(mode) > -1;
  }
  function loadSlots() {
    var ids = pool().filter(function (e) { return db.bySlug[e.slug]; }).map(function (e) { return db.bySlug[e.slug].id; });
    if (!ids.length) { slots = []; return Promise.resolve(); }
    /* Only open, future times: an expert signed in on this browser would otherwise also see their booked ones. */
    var now = new Date().toISOString(), until = new Date(Date.now() + 30 * 864e5).toISOString();
    return DB.select("slots", "select=id,expert_id,starts_at,ends_at&status=eq.open&expert_id=in.(" + ids.join(",") + ")" +
                     "&starts_at=gt." + encodeURIComponent(now) + "&starts_at=lt." + encodeURIComponent(until) + "&order=starts_at&limit=500")
      .then(function (rows) { slots = rows || []; });
  }
  function setPrices() {
    $$(".mode").forEach(function (m) {
      var label = priceLabel(m.getAttribute("data-mode")), el = $("[data-price]", m);
      el.textContent = label || "Fee on request";
      el.classList.toggle("is-range", !state.expert && !!label && label.indexOf("\u2013") > -1);
      el.classList.toggle("is-tba", !label);
      el.title = !state.expert && label ? "Depends on the expert we assign" : "";
    });
    var note = $("[data-price-note]");
    if (note) note.hidden = !!state.expert;
  }
  function openMode() {
    var box = $("[data-chosen]");
    if (state.expert) {
      box.innerHTML = avatar(state.expert) + '<span><strong>' + esc(state.expert.name) + '</strong><small>' + esc(state.expert.role) + '</small></span>';
      box.hidden = false;
    } else { box.hidden = true; }
    $$(".mode").forEach(function (m) { m.classList.remove("is-off"); $(".mode-head .btn", m).disabled = false; });
    resetMode(); setPrices(); show("mode");
    slots = []; failed = false;
    loading = loadExperts().then(loadSlots).catch(function () { failed = true; slots = []; }).then(function () {
      setPrices();
      $$(".mode").forEach(function (m) {   /* an expert who doesn't offer a session type can't be booked for it */
        var mode = m.getAttribute("data-mode");
        var list = state.expert ? [state.expert] : pool();   /* a chosen expert: their own list, even if the database is down */
        var can = !list.length || list.some(function (e) { return offers(e, mode); });
        m.classList.toggle("is-off", !can);
        $(".mode-head .btn", m).disabled = !can;
        if (!can) $(".mode-head .btn", m).textContent = "Not offered";
      });
      var sel = $(".mode.is-selected");
      if (sel && sel.classList.contains("is-off")) resetMode();   /* picked before we knew it isn't offered */
      else if (sel) drawDates(sel);
    });
    return loading;
  }
  function resetMode() {   /* clears the selection; a session type marked "Not offered" stays that way */
    state.mode = null; state.slot = null; state.flex = false;
    $$(".mode").forEach(function (m) {
      m.classList.remove("is-selected");
      var b = $(".mode-head .btn", m);
      if (!m.classList.contains("is-off")) { b.innerHTML = "Select"; b.setAttribute("aria-pressed", "false"); }
      $(".dates", m).innerHTML = ""; $(".times", m).innerHTML = "";
    });
    updateContinue();
  }
  function flexOffer(hint, why) {
    hint.innerHTML = why + " You can still send a request, and we'll call or email you to fix a time" +
      (PHONE ? ', or call <a href="tel:' + esc(PHONE.replace(/[^+\d]/g, "")) + '">' + esc(PHONE) + "</a>" : "") + "." +
      ' <button class="btn btn-outline btn-sm slot-flex" type="button" data-flex aria-pressed="false">Request a time</button>';
    var b = $("[data-flex]", hint);
    b.addEventListener("click", function () {
      state.flex = true; b.setAttribute("aria-pressed", "true"); b.innerHTML = icon("check") + " Time to be arranged";
      updateContinue();
    });
  }
  function drawDates(m) {
    var mode = m.getAttribute("data-mode"), dates = $(".dates", m), timesBox = $(".times", m), hint = $(".slot-hint", m);
    var mine = slots.filter(function (s) { var d = db.byId[s.expert_id]; return d && (!d.modes || d.modes.indexOf(mode) > -1); });
    var days = [];
    mine.forEach(function (s) { var k = F.key.format(new Date(s.starts_at)); if (days.indexOf(k) < 0) days.push(k); });
    state.slot = null; state.flex = false; updateContinue();
    timesBox.innerHTML = "";
    var note = $(".slot-note", m); if (note) note.hidden = !days.length;   /* "These are the expert's open times" */
    if (!days.length) {
      dates.innerHTML = "";
      flexOffer(hint, failed ? "We couldn't load open times just now."
                             : state.expert ? esc(first(state.expert.name)) + " hasn't added open times online yet."
                             : "No open times online in the next few weeks yet.");
      return;
    }
    dates.innerHTML = days.slice(0, 21).map(function (k) {
      var d = new Date(mine.filter(function (s) { return F.key.format(new Date(s.starts_at)) === k; })[0].starts_at);
      return '<button type="button" role="tab" aria-selected="false" data-day="' + k + '"><b>' + F.day.format(d) + "</b><small>" + F.date.format(d) + "</small></button>";
    }).join("");
    hint.textContent = "Please select a date first";
    $$("button", dates).forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$("button", dates).forEach(function (x) { x.setAttribute("aria-selected", String(x === btn)); });
        state.slot = null; updateContinue();
        var day = btn.getAttribute("data-day");
        var times = mine.filter(function (s) { return F.key.format(new Date(s.starts_at)) === day; });
        hint.textContent = "Choose a time that suits you (IST)";
        timesBox.innerHTML = times.map(function (s) {
          var d = db.byId[s.expert_id], e = d && find(d.slug);
          return '<li><button type="button" aria-pressed="false" data-slot="' + s.id + '">' + esc(F.time.format(new Date(s.starts_at))) +
            (state.expert || !e ? "" : "<small>" + esc(first(e.name)) + "</small>") + "</button></li>";
        }).join("");
        $$("button", timesBox).forEach(function (tb) {
          tb.addEventListener("click", function () {
            $$("button", timesBox).forEach(function (x) { x.setAttribute("aria-pressed", String(x === tb)); });
            state.slot = slots.filter(function (s) { return s.id === tb.getAttribute("data-slot"); })[0] || null;
            updateContinue();
          });
        });
      });
    });
  }
  $$(".mode").forEach(function (m) {
    $(".mode-head .btn", m).addEventListener("click", function () {
      resetMode(); state.mode = m.getAttribute("data-mode"); m.classList.add("is-selected");
      var b = $(".mode-head .btn", m); b.innerHTML = icon("check") + " Selected"; b.setAttribute("aria-pressed", "true");
      $(".slot-hint", m).textContent = "Loading open times\u2026";
      loading.then(function () { if (state.mode === m.getAttribute("data-mode")) drawDates(m); });
    });
  });
  function updateContinue() { $("[data-continue]").disabled = !(state.mode && (state.slot || state.flex)); }

  function chosen() {   /* the expert the request is for: the one chosen, or the one whose time was picked */
    if (state.expert) return state.expert;
    var d = state.slot && db.byId[state.slot.expert_id];
    return d ? find(d.slug) : null;
  }
  $("[data-continue]").addEventListener("click", function () {
    var e = chosen(), start = state.slot ? new Date(state.slot.starts_at) : null;
    var when = start ? F.day.format(start) + ", " + F.date.format(start) : "To be arranged";
    var time = start ? F.time.format(start) + " IST" : "To be arranged";
    var p = e ? priceFor(e, state.mode) : null, price = e ? (p ? inr(p) : null) : priceLabel(state.mode);
    $("[data-summary]").textContent = MODES[state.mode] + (e ? " with " + e.name : "") + (price ? " \u00B7 " + price : "") +
      " \u00B7 " + (start ? when + " \u00B7 " + time : "Time to be arranged");
    var f = $("[data-booking-form]");
    f.elements.expert.value = e ? e.name : "Best available expert";
    f.elements.mode.value = MODES[state.mode]; f.elements.date.value = when; f.elements.time.value = time;
    f.elements.fee.value = price ? price + (e ? "" : " (depends on the expert assigned)") : "On request";
    f.setAttribute("data-mail-subject", "Session request: " + $("[data-summary]").textContent);
    show("details");
  });
  /* Sent: save the request to My Account (shown as "Awaiting confirmation"), then show the confirmation step.
     In email mode, also point to the email that just opened, which is how the team receives the request. */
  function finish(mailHref) {
    var form = $("[data-booking-form]"), note = (form.elements.message || {}).value || "", e = chosen();
    var start = state.slot ? new Date(state.slot.starts_at) : null;
    var saved = window.VFAuth ? window.VFAuth.addBooking({
      expert: e ? { slug: e.slug, name: e.name } : null, mode: state.mode,
      date: start ? F.key.format(start) : "", time: start ? F.time.format(start) : "To be arranged",
      at: start ? state.slot.starts_at : null, note: note
    }) : Promise.resolve();
    var mail = $("[data-done-mail]");
    if (mail) { mail.hidden = !mailHref; if (mailHref) $("[data-mail-link]", mail).href = mailHref; }
    saved.catch(function () { /* still show the confirmation; the team gets the request by email */ }).then(function () {
      show("done");
      var doneCard = $("[data-step=done] .done-card"); if (doneCard) doneCard.focus();
    });
  }
  $("[data-booking-form]").addEventListener("vf:submitted", function () { finish(null); });
  $("[data-booking-form]").addEventListener("vf:emailed", function (e) { finish(e.detail && e.detail.href); });

  /* Back buttons */
  $$("[data-back-to]").forEach(function (b) {
    b.addEventListener("click", function () {
      var to = b.getAttribute("data-back-to");
      if (to === "auto") to = state.cameFrom || "choose";
      show(to);
    });
  });

  /* Deep links */
  var params = new URLSearchParams(location.search);
  if (params.get("expert") && find(params.get("expert"))) { state.expert = find(params.get("expert")); state.cameFrom = "choose"; openMode(); }
  else if (params.get("match") === "auto") { show("match"); }
  else show("choose");
})();
