/* Vishakha Foundation — "Book a Session" (live: real open times and online payment).
   Steps: choose → match (concerns → suggested experts) → mode + real date/time → confirm and pay → done.
   "Select your expert" goes to /team, whose cards come back here as /book?expert=<slug>.

   Times come from the experts' open slots in the database (shown in IST). Paying goes through the create-order
   Edge Function (holds the time for 10 minutes and creates a Razorpay order for the database's price), Razorpay
   Checkout, then confirm-payment (checks Razorpay's signature and confirms the booking). */
(function () {
  "use strict";
  var DB = window.VFDB, A = window.VFAuth;
  if (!DB || !A) return;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var experts = window.VF_EXPERTS || [], AREAS = window.VF_AREAS || {};
  var PHONE = window.VF_HELP_PHONE || "";
  var TZ = (window.VF_SB || {}).tz || "Asia/Kolkata";
  var F = {
    day: new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" }),
    date: new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short" }),
    long: new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }),
    time: new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" }),
    key: new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" })
  };
  var MODES = { video: "Video call", phone: "Voice call" };
  var state = { expert: null, cameFrom: "choose", mode: null, slot: null, candidates: null, booking: null };
  var db = { ready: null, bySlug: {}, byId: {} };   /* experts as stored in the database (id, fee, modes) */

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function icon(n) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function avatar(e) {
    return e.photo ? '<span class="avatar"><img src="' + e.photo + '" alt="' + esc(e.name + ", " + e.role) + '"></span>'
                   : '<span class="avatar">' + icon("user") + "</span>";
  }
  function inr(n) {
    var s = String(Math.round(n)), head = s.slice(0, -3), tail = s.slice(-3);
    return "\u20B9" + (head ? head.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + tail;
  }
  function find(slug) { return experts.filter(function (e) { return e.slug === slug; })[0] || null; }
  /* Each expert's own fees: video (fee) and voice call (voice_fee), from the database (what is charged), else the website. */
  function feeOf(e) { var d = e && db.bySlug[e.slug]; return (d && d.fee) || (e && e.fee) || null; }
  function voiceFeeOf(e) { var d = e && db.bySlug[e.slug]; return d ? (d.voice_fee || null) : ((e && e.voice_fee) || null); }
  function priceFor(e, mode) { return mode === "phone" ? (feeOf(e) ? voiceFeeOf(e) : null) : feeOf(e); }
  function offers(e, mode) {
    var d = e && db.bySlug[e.slug], modes = (d && d.modes) || (e && e.modes);
    return !modes || modes.indexOf(mode) > -1;
  }
  function pool() {   /* experts whose times are shown: the chosen one, or (we assign) the matches / everyone with a fee */
    if (state.expert) return [state.expert];
    var list = state.candidates && state.candidates.length ? state.candidates : experts;
    return list.filter(function (e) { return feeOf(e) && db.bySlug[e.slug]; });
  }
  function priceLabel(mode) {
    var p = pool().map(function (e) { return priceFor(e, mode); }).filter(Boolean);
    if (!p.length) return null;
    var lo = Math.min.apply(null, p), hi = Math.max.apply(null, p);
    return lo === hi ? inr(lo) : inr(lo) + "\u2013" + inr(hi);
  }
  function first(name) { return String(name || "").replace(/^Dr\.\s*/, "Dr. ").split(/\s+/).slice(0, /^Dr\./.test(name) ? 2 : 1).join(" "); }

  function show(step) {
    $$(".book-step").forEach(function (s) { s.hidden = s.getAttribute("data-step") !== step; });
    var top = $(".book-wrap"); if (top && window.scrollY > top.offsetTop) window.scrollTo({ top: top.offsetTop - 120, behavior: "smooth" });
  }
  function loadExperts() {
    if (!db.ready) {
      db.ready = DB.select("experts", "select=id,slug,name,fee,voice_fee,modes,session_minutes").then(function (rows) {
        (rows || []).forEach(function (r) { db.bySlug[r.slug] = r; db.byId[r.id] = r; });
      });
    }
    return db.ready;
  }

  /* Step: choose */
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
    var fee = feeOf(e), vfee = voiceFeeOf(e);
    var facts = [fee ? icon("indian-rupee") + inr(fee) + " video" + (vfee ? " \u00B7 " + inr(vfee) + " voice" : "") : "",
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
    loadExperts().catch(function () { /* fees fall back to the website's */ }).then(function () {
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
  });
  more.addEventListener("click", function () { expanded = true; render(); });
  $("[data-auto]").addEventListener("click", function () {
    state.expert = null; state.cameFrom = "match";
    state.candidates = ranked.length ? ranked.map(function (r) { return r.e; }) : null;
    openMode();
  });

  /* Step: mode + real open times */
  var slots = [];   /* open slots of the experts in pool(), from the database */
  function openMode() {
    var box = $("[data-chosen]");
    if (state.expert) {
      box.innerHTML = avatar(state.expert) + '<span><strong>' + esc(state.expert.name) + '</strong><small>' + esc(state.expert.role) + '</small></span>';
      box.hidden = false;
    } else { box.hidden = true; }
    resetMode();
    show("mode");
    $$(".mode").forEach(function (m) { $("[data-price]", m).textContent = "\u20B9 \u2014"; });
    return loadExperts().then(function () {
      var note = $("[data-price-note]");
      if (note) note.hidden = !!state.expert;
      $$(".mode").forEach(function (m) {
        var mode = m.getAttribute("data-mode"), label = priceLabel(mode), el = $("[data-price]", m);
        var can = pool().some(function (e) { return offers(e, mode); });
        el.textContent = label || "Fee on request";
        el.classList.toggle("is-range", !state.expert && !!label);
        el.classList.toggle("is-tba", !label);
        $(".mode-head .btn", m).disabled = !label || !can;
        m.classList.toggle("is-off", !label || !can);
      });
      return loadSlots();
    }).catch(function (err) {
      $$(".mode .slot-hint").forEach(function (h) { h.textContent = err.message; });
    });
  }
  function loadSlots() {
    /* An expert who isn't in the database yet has no open times (rather than an error). */
    var ids = pool().filter(function (e) { return db.bySlug[e.slug]; }).map(function (e) { return db.bySlug[e.slug].id; });
    slots = [];
    if (!ids.length) return Promise.resolve();
    /* Only open, future times: an expert signed in on this browser would otherwise also see their booked ones. */
    var now = new Date().toISOString(), until = new Date(Date.now() + 30 * 864e5).toISOString();
    return DB.select("slots", "select=id,expert_id,starts_at,ends_at&status=eq.open&expert_id=in.(" + ids.join(",") + ")" +
                     "&starts_at=gt." + encodeURIComponent(now) + "&starts_at=lt." + encodeURIComponent(until) +
                     "&order=starts_at&limit=500").then(function (rows) { slots = rows || []; });
  }
  function resetMode() {
    state.mode = null; state.slot = null;
    $$(".mode").forEach(function (m) {
      m.classList.remove("is-selected");
      var b = $(".mode-head .btn", m); b.innerHTML = "Select"; b.setAttribute("aria-pressed", "false");
    });
    updateContinue();
  }
  function slotsFor(mode) {
    return slots.filter(function (s) { var e = db.byId[s.expert_id]; return e && (!e.modes || e.modes.indexOf(mode) > -1); });
  }
  function drawDates(m) {
    var dates = $(".dates", m), timesBox = $(".times", m), hint = $(".slot-hint", m);
    var mine = slotsFor(m.getAttribute("data-mode")), days = [];
    mine.forEach(function (s) { var k = F.key.format(new Date(s.starts_at)); if (days.indexOf(k) < 0) days.push(k); });
    timesBox.innerHTML = "";
    if (!days.length) {
      dates.innerHTML = "";
      hint.innerHTML = (state.expert ? esc(first(state.expert.name)) + " has no open times in the next few weeks yet."
                                     : "No open times in the next few weeks yet.") +
        (PHONE ? ' Please call <a href="tel:' + esc(PHONE.replace(/[^+\d]/g, "")) + '">' + esc(PHONE) + "</a> and we'll find a time." : "");
      return;
    }
    dates.innerHTML = days.slice(0, 21).map(function (k, i) {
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
          var e = db.byId[s.expert_id];
          return '<li><button type="button" aria-pressed="false" data-slot="' + s.id + '">' + esc(F.time.format(new Date(s.starts_at))) +
            (state.expert ? "" : "<small>" + esc(first(e.name)) + "</small>") + "</button></li>";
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
      drawDates(m);
    });
  });
  function updateContinue() { $("[data-continue]").disabled = !(state.mode && state.slot); }

  /* Step: confirm and pay */
  var payForm = $("[data-pay-form]"), payErr = $("[data-error]", payForm), payBtn = $("[data-pay]");
  function chosenExpert() { return state.expert || find((db.byId[state.slot.expert_id] || {}).slug) || null; }
  $("[data-continue]").addEventListener("click", function () {
    var e = chosenExpert(), d = db.byId[state.slot.expert_id] || {}, start = new Date(state.slot.starts_at);
    var mins = Math.round((Date.parse(state.slot.ends_at) - start) / 60000);
    var price = priceFor(e || { slug: d.slug, fee: d.fee }, state.mode);
    $("[data-pay-summary]").innerHTML =
      "<li>" + icon("user-round") + "<span><b>Expert</b>" + esc(d.name || (e && e.name) || "") + "</span></li>" +
      "<li>" + icon(state.mode === "video" ? "video" : "phone-call") + "<span><b>Session</b>" + MODES[state.mode] + " \u00B7 " + mins + " minutes</span></li>" +
      "<li>" + icon("calendar") + "<span><b>When</b>" + esc(F.long.format(start)) + ", " + esc(F.time.format(start)) + " IST</span></li>" +
      '<li class="pay-total">' + icon("indian-rupee") + "<span><b>Fee</b>" + (price ? inr(price) : "") + "</span></li>";
    var u = A.user() || {};
    $("[data-person]").innerHTML = icon("circle-user-round") + "<span>Booking as <strong>" + esc(u.name || "you") + "</strong> \u00B7 " +
      esc(A.formatPhone(u.phone)) + (u.email ? " \u00B7 " + esc(u.email) : "") + ' <a href="/account">Edit</a></span>';
    var concern = payForm.elements.concern;
    if (concern && !concern.value && form.elements.main.value) concern.value = AREAS[form.elements.main.value] || "";
    payBtn.textContent = price ? "Pay " + inr(price) + " and confirm" : "Pay and confirm";
    payErr.textContent = "";
    show("details");
  });

  function loadCheckout() {
    if (window.Razorpay) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = resolve;
      s.onerror = function () { reject(new Error("We couldn't load the payment window. Please check your connection and try again.")); };
      document.head.appendChild(s);
    });
  }
  function busy(on, text) { payBtn.disabled = on; payBtn.classList.toggle("is-busy", on); if (text) payBtn.textContent = text; }

  payForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (payBtn.disabled) return;
    if (!payForm.elements.agree.checked) { payErr.textContent = "Please agree to the Terms of Service and the Cancellation & Refund Policy."; return; }
    payErr.textContent = "";
    var label = payBtn.textContent;
    busy(true, "Holding your time\u2026");
    Promise.all([loadCheckout(), DB.fn("create-order", {
      slot_id: state.slot.id, mode: state.mode,
      concern: (payForm.elements.concern || {}).value || "", note: payForm.elements.note.value || ""
    })]).then(function (r) {
      var res = r[1], d = res.data || {};
      if (res.status === 401 || d.status === "login") { location.href = "/login?next=" + encodeURIComponent(location.pathname + location.search); return; }
      if (d.status !== "ready") {
        busy(false, label);
        payErr.innerHTML = esc(d.error || "We couldn't start the payment. Please try again.") +
          (d.status === "unavailable" ? ' <button class="link-btn" type="button" data-pick-again>Choose another time</button>' : "");
        var again = $("[data-pick-again]", payForm);
        if (again) again.addEventListener("click", function () {
          var mode = state.mode;
          openMode().then(function () { var m = $('.mode[data-mode="' + mode + '"]'); if (m) $(".mode-head .btn", m).click(); });
        });
        return;
      }
      state.booking = d;
      pay(d, label);
    }).catch(function (err) { busy(false, label); payErr.textContent = err.message; });
  });
  function pay(d, label) {
    var left = Math.max(60, Math.floor((Date.parse(d.hold_expires_at) - Date.now()) / 1000));
    var rzp = new window.Razorpay({
      key: d.key_id, order_id: d.order_id, amount: d.amount, currency: d.currency,
      name: "Vishakha Foundation", description: d.description, image: location.origin + "/assets/images/brand/logo-square.png",
      prefill: d.prefill, notes: { booking_id: d.booking_id }, theme: { color: "#065b5e" }, timeout: left,
      handler: function (p) { confirmPaid(d, p, label); },
      modal: {
        ondismiss: function () {
          busy(false, label);
          payErr.textContent = "Payment wasn't completed. Your time is held until " + F.time.format(new Date(d.hold_expires_at)) +
            " IST, so you can try again.";
        }
      }
    });
    rzp.on("payment.failed", function (resp) {
      var r = (resp && resp.error) || {};
      payErr.textContent = "The payment didn't go through" + (r.description ? ": " + r.description : ".") + " You can try again.";
    });
    busy(true, "Waiting for payment\u2026");
    rzp.open();
  }
  function confirmPaid(d, p, label) {
    busy(true, "Confirming your booking\u2026");
    DB.fn("confirm-payment", {
      booking_id: d.booking_id, razorpay_order_id: p.razorpay_order_id,
      razorpay_payment_id: p.razorpay_payment_id, razorpay_signature: p.razorpay_signature
    }).then(function (res) {
      var r = res.data || {};
      if (r.status === "confirmed") return done(d);
      if (r.status === "refund_due") {
        busy(false, label);
        payErr.textContent = "Sorry, this time was taken just before your payment arrived. We'll refund you in full within 7 working days. Please choose another time.";
        return;
      }
      done(d, r.error || "Your payment went through. We're confirming your booking and will email you shortly.");
    }).catch(function () {
      done(d, "Your payment went through. We're confirming your booking and will email you shortly.");
    });
  }
  function done(d, pending) {
    var e = db.byId[state.slot.expert_id] || {}, start = new Date(state.slot.starts_at);
    $("[data-done-title]").textContent = pending ? "Payment received" : "Your session is booked";
    $("[data-done-text]").innerHTML = pending ? esc(pending) :
      esc(MODES[state.mode]) + " with <strong>" + esc(e.name || "your expert") + "</strong> on <strong>" + esc(F.long.format(start)) +
      ", " + esc(F.time.format(start)) + " IST</strong>. " +
      (state.mode === "video" ? "You can join from My Account; the room opens 15 minutes before the start."
                              : "Your expert will call you on your registered number at that time.") +
      ((A.user() || {}).email ? " We've emailed you the details." : "");
    show("done");
    var c = $("[data-step=done] .done-card"); if (c) c.focus();
  }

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
