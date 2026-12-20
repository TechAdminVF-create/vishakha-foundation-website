/* Vishakha Foundation — "Book a Session" multi-step flow.
   Steps: choose → (experts) → mode/date/time → details → done.
   URL shortcuts: /book?expert=<slug> and /book?match=auto (both open the mode step). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var experts = window.VF_EXPERTS || [];
  var state = { expert: null, cameFromList: false, mode: null, date: null, time: null };
  var MODES = { video: "Video Call", phone: "Phone Call", chat: "Chat Session" };

  function show(step) {
    $$(".book-step").forEach(function (s) { s.hidden = s.getAttribute("data-step") !== step; });
    var top = $(".book-wrap"); if (top && window.scrollY > top.offsetTop) window.scrollTo({ top: top.offsetTop - 120, behavior: "smooth" });
  }
  function avatar(e) {
    return e.photo ? '<span class="avatar"><img src="' + e.photo + '" alt="' + e.name + ", " + e.role + '"></span>'
                   : '<span class="avatar"><svg class="icon"><use href="#i-user"/></svg></span>';
  }

  /* Step: choose */
  $("[data-go=auto]").addEventListener("click", function () { state.expert = null; state.cameFromList = false; openMode(); });
  $("[data-go=experts]").addEventListener("click", function () { show("experts"); });

  /* Step: experts grid */
  var grid = $("[data-pick-grid]");
  grid.innerHTML = experts.map(function (e) {
    return '<li><button type="button" class="pick" data-slug="' + e.slug + '" aria-label="' + e.name + ", " + e.role + '">' + avatar(e) +
      '<span><strong>' + e.name + '</strong><small>' + e.role + '</small></span></button></li>';
  }).join("");
  $$(".pick", grid).forEach(function (b) {
    b.addEventListener("click", function () { state.expert = find(b.getAttribute("data-slug")); state.cameFromList = true; openMode(); });
  });
  function find(slug) { return experts.filter(function (e) { return e.slug === slug; })[0] || null; }

  /* Step: mode + date + time */
  function openMode() {
    var box = $("[data-chosen]");
    if (state.expert) {
      box.innerHTML = avatar(state.expert) + '<span><strong>' + state.expert.name + '</strong><small>' + state.expert.role + '</small></span>';
      box.hidden = false;
    } else { box.hidden = true; }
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
    $("[data-summary]").textContent = MODES[state.mode] + (state.expert ? " with " + state.expert.name : "") + " · " + when + " · " + state.time;
    var f = $("[data-booking-form]");
    f.elements.expert.value = state.expert ? state.expert.name : "Best available expert";
    f.elements.mode.value = MODES[state.mode]; f.elements.date.value = when; f.elements.time.value = state.time;
    f.setAttribute("data-mail-subject", "Session request: " + $("[data-summary]").textContent);
    show("details");
  });
  $("[data-booking-form]").addEventListener("vf:submitted", function () { show("done"); });

  /* Back buttons */
  $$("[data-back-to]").forEach(function (b) {
    b.addEventListener("click", function () {
      var to = b.getAttribute("data-back-to");
      if (to === "auto") to = state.cameFromList ? "experts" : "choose";
      show(to);
    });
  });

  /* Deep links */
  var params = new URLSearchParams(location.search);
  if (params.get("expert")) { state.expert = find(params.get("expert")); openMode(); }
  else if (params.get("match") === "auto") { openMode(); }
  else show("choose");
})();
