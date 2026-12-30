/* Vishakha Foundation — shared site behaviour (no dependencies). */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* Splash screen: fade out once the page has loaded. */
  function hideSplash() { setTimeout(function () { document.body.classList.add("is-loaded"); }, 350); }
  if (document.readyState === "complete") hideSplash(); else window.addEventListener("load", hideSplash);
  setTimeout(function () { document.body.classList.add("is-loaded"); }, 2500); // safety net

  /* Dark mode button: the choice is remembered on this device (the page sets it before painting). */
  (function () {
    var root = document.documentElement;
    function apply(dark) {
      if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
      $$("[data-theme-toggle]").forEach(function (b) {
        b.setAttribute("aria-pressed", dark ? "true" : "false");
        b.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
        b.title = dark ? "Light mode" : "Dark mode";
      });
      var m = $('meta[name="theme-color"]'); if (m) m.setAttribute("content", dark ? "#071c1d" : "#065b5e");
    }
    apply(root.getAttribute("data-theme") === "dark");
    $$("[data-theme-toggle]").forEach(function (b) {
      b.addEventListener("click", function () {
        var dark = root.getAttribute("data-theme") !== "dark";
        root.classList.add("theme-anim"); apply(dark);
        try { localStorage.setItem("vf_theme", dark ? "dark" : "light"); } catch (e) {}
        setTimeout(function () { root.classList.remove("theme-anim"); }, 450);
      });
    });
  })();

  /* Header: solid background after scrolling. */
  var header = $("[data-header]");
  function onScroll() { if (header) header.classList.toggle("is-scrolled", window.scrollY > 40); }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* Home hero background video: pick a size for the screen, skip it for reduced motion or
     data saver (the poster frame stays), pause when scrolled away, and offer a pause button. */
  var heroVideo = $("[data-hero-video]"), heroToggle = $("[data-hero-toggle]"), userPaused = false;
  if (heroVideo) {
    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    var setToggle = function (playing) {
      if (!heroToggle) return;
      heroToggle.setAttribute("aria-label", playing ? "Pause background video" : "Play background video");
      $("use", heroToggle).setAttribute("href", playing ? "#i-pause" : "#i-play");
    };
    var loadVideo = function () {
      if (heroVideo.getAttribute("src")) return;
      heroVideo.muted = true;
      heroVideo.src = heroVideo.getAttribute(window.innerWidth <= 900 ? "data-src-mobile" : "data-src-desktop");
    };
    var playVideo = function () { loadVideo(); var p = heroVideo.play(); if (p && p.catch) p.catch(function () { setToggle(false); }); };
    heroVideo.addEventListener("play", function () { setToggle(true); });
    heroVideo.addEventListener("pause", function () { setToggle(false); });
    if (heroToggle) heroToggle.addEventListener("click", function () {
      if (heroVideo.paused) { userPaused = false; playVideo(); } else { userPaused = true; heroVideo.pause(); }
    });
    if (reduceMotion || saveData) { userPaused = true; setToggle(false); } else playVideo();
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (userPaused || !heroVideo.getAttribute("src")) return;
          if (e.isIntersecting) playVideo(); else heroVideo.pause();
        });
      }).observe(heroVideo);
    }
  }

  /* "Our Services" drop-down. Hover or keyboard focus opens it (CSS); the arrow button opens it on touch
     screens; Escape or a click elsewhere closes it. */
  $$(".has-menu").forEach(function (item) {
    var caret = $(".menu-caret", item), link = $("a", item);
    function set(open) { item.classList.toggle("is-open", open); caret.setAttribute("aria-expanded", String(open)); }
    caret.addEventListener("click", function (e) {
      e.stopPropagation();
      item.classList.remove("is-dismissed");
      set(!item.classList.contains("is-open"));
    });
    item.addEventListener("mouseenter", function () { item.classList.remove("is-dismissed"); });
    item.addEventListener("mouseleave", function () { set(false); item.classList.remove("is-dismissed"); });
    item.addEventListener("focusout", function (e) { if (!item.contains(e.relatedTarget)) { set(false); item.classList.remove("is-dismissed"); } });
    document.addEventListener("click", function (e) { if (!item.contains(e.target)) set(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !(item.contains(document.activeElement) || item.classList.contains("is-open"))) return;
      set(false); item.classList.add("is-dismissed"); link.focus();
    });
  });

  /* Mobile menu. */
  var toggle = $(".nav-toggle"), menu = $(".mobile-menu");
  if (toggle && menu) {
    toggle.addEventListener("click", function () {
      var open = menu.classList.toggle("is-open");
      header.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  /* Reveal-on-scroll + counters. */
  var io = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      e.target.classList.add("is-visible");
      if (e.target.hasAttribute("data-stat")) runStat(e.target);
      io.unobserve(e.target);
    });
  }, { threshold: 0.15 }) : null;
  $$(".reveal, [data-stat]").forEach(function (el) { if (io) io.observe(el); else { el.classList.add("is-visible"); if (el.hasAttribute("data-stat")) runStat(el); } });

  function runStat(el) {
    var target = +el.getAttribute("data-value"), ratio = +el.getAttribute("data-ratio");
    var num = $(".stat-num", el), ring = $(".progress", el);
    var c = 2 * Math.PI * 64; ring.style.strokeDasharray = c; ring.style.strokeDashoffset = c;
    requestAnimationFrame(function () { ring.style.strokeDashoffset = c * (1 - ratio); });
    var start = null, dur = 1800;
    function tick(t) {
      if (!start) start = t;
      var p = Math.min(1, (t - start) / dur), eased = 1 - Math.pow(1 - p, 3);
      num.textContent = Math.round(target * eased).toLocaleString("en-IN") + (el.getAttribute("data-suffix") || "+");
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* Core value flip cards. */
  var canHover = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)");
  $$(".value-card").forEach(function (card) {
    card.addEventListener("click", function (ev) {
      if (ev.detail > 0 && canHover && canHover.matches) return;  // mouse: the card already turns over on hover
      card.setAttribute("aria-pressed", card.getAttribute("aria-pressed") === "true" ? "false" : "true");
    });
  });

  /* Founder story modals. */
  var lastFocus = null;
  function openModal(id) {
    var m = document.getElementById(id); if (!m) return;
    lastFocus = document.activeElement; m.classList.add("is-open"); document.body.style.overflow = "hidden";
    var c = $(".modal-close", m); if (c) c.focus();
  }
  function closeModal(m) { m.classList.remove("is-open"); document.body.style.overflow = ""; if (lastFocus) lastFocus.focus(); }
  $$("[data-modal]").forEach(function (b) {
    b.addEventListener("click", function () {
      var id = b.getAttribute("data-modal"), type = b.getAttribute("data-org-type");
      if (type) { var r = document.querySelector("#" + id + ' input[name="type"][value="' + type + '"]'); if (r) r.checked = true; }
      openModal(id);
    });
  });
  $$(".modal").forEach(function (m) {
    m.addEventListener("click", function (e) { if (e.target === m || e.target.closest(".modal-close")) closeModal(m); });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") $$(".modal.is-open").forEach(closeModal); });
  /* Policy pages: highlight the section being read in the "On this page" list. */
  var tocLinks = $$(".legal-toc a");
  if (tocLinks.length && "IntersectionObserver" in window) {
    var byId = {};
    tocLinks.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var tocIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting || !byId[e.target.id]) return;
        tocLinks.forEach(function (a) { a.classList.toggle("is-active", a === byId[e.target.id]); });
      });
    }, { rootMargin: "-20% 0px -70% 0px" });
    $$(".legal-doc h2[id]").forEach(function (h) { tocIO.observe(h); });
  }

  /* Custom video player. */
  $$("[data-player]").forEach(function (p) {
    var v = $("video", p), big = $(".player-big", p), play = $("[data-play]", p), seek = $(".player-seek", p),
        time = $(".player-time", p), mute = $("[data-mute]", p), vol = $(".player-volume", p), fs = $("[data-fs]", p);
    function fmt(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
    function icon(btn, name) { $("use", btn).setAttribute("href", "#i-" + name); }
    function sync() {
      var d = v.duration || 0, pc = d ? (v.currentTime / d) * 100 : 0;
      seek.value = pc; seek.style.setProperty("--p", pc + "%"); time.textContent = fmt(v.currentTime) + " / " + fmt(d);
    }
    function toggle() { if (v.paused) v.play(); else v.pause(); }
    big.addEventListener("click", toggle); play.addEventListener("click", toggle); v.addEventListener("click", toggle);
    v.addEventListener("play", function () { p.classList.add("is-playing"); icon(play, "pause"); });
    v.addEventListener("pause", function () { p.classList.remove("is-playing"); icon(play, "play"); });
    v.addEventListener("timeupdate", sync); v.addEventListener("loadedmetadata", sync);
    seek.addEventListener("input", function () { if (v.duration) v.currentTime = (seek.value / 100) * v.duration; });
    $("[data-back]", p).addEventListener("click", function () { v.currentTime = Math.max(0, v.currentTime - 10); });
    $("[data-fwd]", p).addEventListener("click", function () { v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); });
    mute.addEventListener("click", function () { v.muted = !v.muted; icon(mute, v.muted ? "volume-x" : "volume"); });
    vol.addEventListener("input", function () { v.volume = +vol.value; v.muted = v.volume === 0; vol.style.setProperty("--p", vol.value * 100 + "%"); icon(mute, v.muted ? "volume-x" : "volume"); });
    vol.style.setProperty("--p", "100%");
    fs.addEventListener("click", function () {
      if (document.fullscreenElement) document.exitFullscreen(); else if (p.requestFullscreen) p.requestFullscreen();
    });
  });

  /* Forms. <body data-forms> picks how they send (set "forms" in tools/content.py):
     "netlify" posts to Netlify Forms; "email" (any other host, e.g. Vercel) opens the
     visitor's email app with the message filled in. A failed Netlify post also falls back to email,
     so a message is never reported as sent when it wasn't. */
  var FORMS_MODE = document.body.getAttribute("data-forms") || "email";
  var LABELS = { name: "Name", email: "Email", phone: "Phone", age: "Age", occupation: "Occupation", gender: "Gender",
                 message: "Message", expert: "Expert", mode: "Mode", date: "Date", time: "Time",
                 type: "Organisation type", organisation: "Organisation", designation: "Designation", requirement: "Requirement" };
  function sendByEmail(form, data) {
    var lines = [];
    data.forEach(function (v, k) { if (v && k !== "form-name" && k !== "bot-field") lines.push((LABELS[k] || k) + ": " + v); });
    var subject = form.getAttribute("data-mail-subject") || "Website enquiry";
    var extra = (form.getAttribute("data-subject-fields") || "").split(",").map(function (k) { return k && data.get(k.trim()); }).filter(Boolean);
    if (extra.length) subject += ": " + extra.join(" · ");
    var href = "mailto:" + form.getAttribute("data-mail-to") + "?subject=" + encodeURIComponent(subject) +
               "&body=" + encodeURIComponent(lines.join("\n"));
    var box = $(".form-email", form);
    if (box) { var a = $("a", box); if (a) a.href = href; box.classList.add("is-visible"); box.focus(); }
    form.dispatchEvent(new CustomEvent("vf:emailed", { detail: { href: href } }));
    window.location.href = href;
  }
  $$("form[data-netlify-form]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      var data = new FormData(form), status = $(".form-status", form), box = $(".form-email", form);
      if (status) status.classList.remove("is-visible");
      if (box) box.classList.remove("is-visible");
      if (FORMS_MODE !== "netlify") { sendByEmail(form, data); return; }
      fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() })
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); })
        .then(function () {
          form.dispatchEvent(new CustomEvent("vf:submitted"));
          if (status) { status.classList.add("is-visible"); status.focus(); }
          form.reset();
        })
        .catch(function () { sendByEmail(form, data); });
    });
  });

  /* <form data-save="<database function>"> (Contact, Request a proposal): the message is saved in the database and read
     on the admin page. If it can't be saved, the visitor is told so and keeps what they typed. */
  $$("form[data-save]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = $("button[type=submit]", form), sent = $(".form-status", form), failed = $(".form-email", form), DB = window.VFDB, args = {};
      if (btn.disabled || !form.reportValidity()) return;
      var data = new FormData(form);
      data.forEach(function (v, k) { if (k !== "form-name" && k !== "bot-field") args["p_" + k] = v; });
      function say(box) { box.classList.add("is-visible"); box.focus(); }
      sent.classList.remove("is-visible"); failed.classList.remove("is-visible");
      btn.disabled = true;
      (data.get("bot-field") ? Promise.resolve() : DB && DB.ready ? DB.rpc(form.getAttribute("data-save"), args) : Promise.reject())   /* only robots fill bot-field */
        .then(function () { form.reset(); form.dispatchEvent(new CustomEvent("vf:submitted")); say(sent); }, function () { say(failed); })
        .then(function () { btn.disabled = false; });
    });
  });

  /* Blog: filter articles by category. */
  var chips = $$("[data-filter]"), posts = $$("[data-posts] > li");
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      var f = chip.getAttribute("data-filter"), shown = 0;
      chips.forEach(function (c) { c.setAttribute("aria-pressed", String(c === chip)); });
      posts.forEach(function (p) { var ok = f === "all" || p.getAttribute("data-cat") === f; p.hidden = !ok; if (ok) shown++; });
      $$("[data-empty]").forEach(function (e) { e.hidden = shown > 0 || e.getAttribute("data-empty") !== f; });
    });
  });

  /* Team listing: search (name, role or expertise), Expertise filter, and Name A–Z sort. */
  var list = $("[data-experts]");
  if (list) {
    var search = $("[data-expert-search]"), pick = $("[data-expertise]"), empty = $(".empty-state"), nameBtn = $("[data-sort=name]");
    var cards = $$("[data-name]", list), match = $(".match-card", list);
    function apply() {
      var q = (search.value || "").trim().toLowerCase(), area = pick ? pick.value : "", shown = 0;
      cards.forEach(function (c) {
        var ok = (!q || c.getAttribute("data-search").indexOf(q) > -1) &&
                 (!area || (" " + c.getAttribute("data-tags") + " ").indexOf(" " + area + " ") > -1);
        c.hidden = !ok; if (ok) shown++;
      });
      if (pick) pick.parentNode.classList.toggle("is-active", !!area);
      if (empty) empty.style.display = shown ? "none" : "block";
    }
    search.addEventListener("input", apply);
    if (pick) pick.addEventListener("change", apply);
    nameBtn.addEventListener("click", function () {
      var byName = nameBtn.getAttribute("aria-pressed") !== "true";
      nameBtn.setAttribute("aria-pressed", String(byName));
      var sorted = cards.slice().sort(function (a, c) {
        return byName ? a.getAttribute("data-name").replace(/^Dr\. /, "").localeCompare(c.getAttribute("data-name").replace(/^Dr\. /, ""))
                      : +a.getAttribute("data-order") - +c.getAttribute("data-order");
      });
      if (match) list.appendChild(match);
      sorted.forEach(function (c) { list.appendChild(c); });
    });
  }

  /* Earliest available (Experts page and profiles): each expert's next open time, from the database. Experts
     without open times keep "To be added". vf-db.js loads after this file, so wait until every script has run. */
  document.addEventListener("DOMContentLoaded", function () {
    var hooks = document.querySelectorAll("[data-next]");
    var DB = window.VFDB;
    if (!hooks.length || !DB || !DB.ready) return;
    var tz = (window.VF_SB || {}).tz || "Asia/Kolkata";
    var dayF = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short", day: "numeric", month: "short" });
    var timeF = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
    var keyF = new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    DB.rpc("next_available").then(function (rows) {
      var next = {};
      (rows || []).forEach(function (r) { next[r.slug] = new Date(r.next_at); });
      var today = keyF.format(new Date()), tomorrow = keyF.format(new Date(Date.now() + 864e5));
      Array.prototype.forEach.call(hooks, function (el) {
        var d = next[el.getAttribute("data-next")];
        if (!d || isNaN(d)) return;
        var k = keyF.format(d);
        el.textContent = (k === today ? "Today" : k === tomorrow ? "Tomorrow" : dayF.format(d)) + ", " + timeF.format(d);
        el.classList.add("is-live");
      });
    }).catch(function () { /* keep the placeholder */ });
  });
})();

/* Expert email links (invite, password reset) that land on another page, such as the home page when Supabase
   sends people to its Site URL, are passed on to the expert log-in page, which knows what to do with them. */
(function () {
  var p = location.pathname;
  if (/^\/expert-login\/?$/.test(p)) return;
  var h = location.hash, q = new URLSearchParams(location.search);
  var hashLink = /(^#|&)(access_token|error_code)=/.test(h) && /type=(invite|recovery|magiclink|signup)|error_code=/.test(h);
  var queryLink = q.get("token_hash") && /^(invite|recovery|magiclink|signup)$/.test(q.get("type") || "");
  if (hashLink || queryLink) location.replace("/expert-login/" + (queryLink ? location.search : "") + h);
})();
