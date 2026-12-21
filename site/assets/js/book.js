/* Vishakha Foundation — "Book a Session" multi-step flow.
   Steps: choose → match (concerns → suggested experts) → mode/date/time → details → done.
   "Select your expert" goes to /team, whose cards come back here as /book?expert=<slug>.
   URL shortcuts: /book?expert=<slug> (opens the mode step) and /book?match=auto (opens the match step). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var experts = window.VF_EXPERTS || [], AREAS = window.VF_AREAS || {};
  var state = { expert: null, cameFrom: "choose", mode: null, date: null, time: null };
  var MODES = { video: "Video Call", phone: "Voice Call" };
  /* Prices: a video session is the expert's fee; a voice call is VF_VOICE_DISCOUNT less. */
  var DISCOUNT = window.VF_VOICE_DISCOUNT || 0;
  function inr(n) {
    var s = String(Math.round(n)), head = s.slice(0, -3), tail = s.slice(-3);
    return "\u20B9" + (head ? head.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + tail;
  }
  function priceFor(e, mode) { return e && e.fee ? (mode === "phone" ? e.fee - DISCOUNT : e.fee) : null; }
  function feeRange(mode) {  /* "Let us assign" — the price depends on the expert we assign */
    var all = experts.map(function (e) { return priceFor(e, mode); }).filter(function (v) { return v; });
    if (!all.length) return null;
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    return lo === hi ? inr(lo) : inr(lo) + "\u2013" + inr(hi);
  }
  function priceLabel(mode) {
    if (state.expert) { var p = priceFor(state.expert, mode); return p ? inr(p) : null; }
    return feeRange(mode);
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
    var facts = [e.fee ? icon("indian-rupee") + inr(e.fee) + " video \u00B7 " + inr(e.fee - DISCOUNT) + " voice" : "",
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
  $("[data-auto]").addEventListener("click", function () { state.expert = null; state.cameFrom = "match"; openMode(); });

  /* Step: mode + date + time */
  function openMode() {
    var box = $("[data-chosen]");
    if (state.expert) {
      box.innerHTML = avatar(state.expert) + '<span><strong>' + state.expert.name + '</strong><small>' + state.expert.role + '</small></span>';
      box.hidden = false;
    } else { box.hidden = true; }
    $$(".mode").forEach(function (m) {
      var label = priceLabel(m.getAttribute("data-mode")), el = $("[data-price]", m);
      el.textContent = label || "Fee on request";
      el.classList.toggle("is-range", !state.expert && !!label);
      el.classList.toggle("is-tba", !label);
      el.title = !state.expert && label ? "Depends on the expert we assign" : "";
    });
    var note = $("[data-price-note]");
    if (note) note.hidden = !!state.expert;
    resetMode(); show("mode");
  }
  function resetMode() {
    state.mode = state.date = state.time = null;
    $$(".mode").forEach(function (m) { m.classList.remove("is-selected"); var b = $(".mode-head .btn", m); b.innerHTML = "Select"; b.setAttribute("aria-pressed", "false"); });
    updateContinue();
  }
  var days = [], now = new Date();
  for (var i = 1; i <= 7; i++) { var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i); days.push(d); }
  var times = ["10:00 AM", "11:30 AM", "02:00 PM", "04:00 PM", "05:30 PM"];
  function dayLabel(d) { return d.toLocaleDateString("en-GB", { weekday: "short" }); }
  function dateLabel(d) { return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }

  $$(".mode").forEach(function (m) {
    var dates = $(".dates", m), timesBox = $(".times", m), hint = $(".slot-hint", m);
    dates.innerHTML = days.map(function (d, i) {
      return '<button type="button" role="tab" aria-selected="false" data-i="' + i + '"><b>' + dayLabel(d) + '</b><small>' + dateLabel(d) + '</small></button>';
    }).join("");
    $(".mode-head .btn", m).addEventListener("click", function () {
      resetMode(); state.mode = m.getAttribute("data-mode"); m.classList.add("is-selected");
      var b = $(".mode-head .btn", m); b.innerHTML = '<svg class="icon"><use href="#i-check"/></svg> Selected'; b.setAttribute("aria-pressed", "true");
      $$("button", dates).forEach(function (x) { x.setAttribute("aria-selected", "false"); });
      timesBox.innerHTML = ""; hint.textContent = "Please select a date first";
    });
    $$("button", dates).forEach(function (btn) {
      btn.addEventListener("click", function () {
        $$("button", dates).forEach(function (x) { x.setAttribute("aria-selected", String(x === btn)); });
        state.date = days[+btn.getAttribute("data-i")]; state.time = null;
        hint.textContent = "Choose a time that suits you";
        timesBox.innerHTML = times.map(function (t) { return '<li><button type="button" aria-pressed="false">' + t + "</button></li>"; }).join("");
        $$("button", timesBox).forEach(function (tb) {
          tb.addEventListener("click", function () {
            $$("button", timesBox).forEach(function (x) { x.setAttribute("aria-pressed", String(x === tb)); });
            state.time = tb.textContent; updateContinue();
          });
        });
        updateContinue();
      });
    });
  });
  function updateContinue() { $("[data-continue]").disabled = !(state.mode && state.date && state.time); }

  $("[data-continue]").addEventListener("click", function () {
    var when = state.date.toLocaleDateString("en-GB", { weekday: "short" }) + ", " + dateLabel(state.date);
    var price = priceLabel(state.mode);
    $("[data-summary]").textContent = MODES[state.mode] + (state.expert ? " with " + state.expert.name : "") +
      (price ? " · " + price : "") + " · " + when + " · " + state.time;
    var f = $("[data-booking-form]");
    f.elements.expert.value = state.expert ? state.expert.name : "Best available expert";
    f.elements.mode.value = MODES[state.mode]; f.elements.date.value = when; f.elements.time.value = state.time;
    f.elements.fee.value = price ? price + (state.expert ? "" : " (depends on the expert assigned)") : "On request";
    f.setAttribute("data-mail-subject", "Session request: " + $("[data-summary]").textContent);
    show("details");
  });
  /* Sent: save the request to My Account (shown as "Awaiting confirmation"), then show the confirmation step.
     In email mode, also point to the email that just opened, which is how the team receives the request. */
  function iso(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function finish(mailHref) {
    var form = $("[data-booking-form]"), note = (form.elements.message || {}).value || "";
    var saved = window.VFAuth ? window.VFAuth.addBooking({
      expert: state.expert ? { slug: state.expert.slug, name: state.expert.name } : null,
      mode: state.mode, date: iso(state.date), time: state.time, note: note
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
