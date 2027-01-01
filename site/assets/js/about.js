/* About page: the stack of photos beside the headline, and the gallery it opens.
   The pictures and captions come from ABOUT_MEDIA in tools/content.py. Without this script the first photo is shown and
   links to the whole picture. */
(function () {
  "use strict";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var media = $("[data-deck]");
  if (!media) return;
  var root = document.documentElement, deck = $(".deck", media), stack = $(".deck-cards", deck);
  var cards = $$(".deck-card", stack), links = cards.map(function (c) { return $("a", c); }), count = cards.length;
  var gallery = $("[data-gallery]"), thumbs = $$(".gal-thumbs button", gallery);   // one small picture for each card, same order
  var calm = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
  var noop = function () {};

  function around(n) { return (n % count + count) % count; }
  function load(img) {
    var src = img && img.getAttribute("data-src");
    if (src) { img.src = src; img.removeAttribute("data-src"); }
  }
  function setIcon(button, name) { $("use", button).setAttribute("href", "#i-" + name); }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function byKeyboard(el) { try { return el.matches(":focus-visible"); } catch (e) { return true; } }

  /* ---------- The stack ---------- */
  var front = 0, away = null, awayTimer = 0;
  var title = $("[data-title]", media), play = $("[data-play]", deck), ring = $(".deck-time", deck);
  var hold = { hover: false, focus: false, hidden: document.hidden, scrolled: false, gallery: false };
  var stopped = calm.matches || !!(navigator.connection && navigator.connection.saveData);

  function arrange() {
    cards.forEach(function (card, i) {
      var place = around(i - front);
      if (place < 4) card.setAttribute("data-pos", place); else card.removeAttribute("data-pos");
      card.setAttribute("aria-hidden", place ? "true" : "false");
      links[i].tabIndex = place ? -1 : 0;
    });
    for (var n = -1; n < 5; n++) load($("img", cards[around(front + n)]));   // the ones shown next, and the one before
    var text = thumbs[front].getAttribute("data-title");
    if (title.textContent !== text) title.textContent = text;
  }
  /* Put the card that has left the stack back underneath it, without showing that. */
  function settle() {
    clearTimeout(awayTimer);
    if (!away) return;
    away.classList.add("is-still"); away.classList.remove("is-away");
    void away.offsetWidth;
    away.classList.remove("is-still"); away = null;
  }
  /* step 1: the front card leaves and the next one moves up. step -1: the card before comes back on top.
     side: where it leaves to or comes from, 1 = right, -1 = left. */
  function deal(step, side) {
    settle();
    var card = cards[step > 0 ? front : around(front - 1)], focused = document.activeElement === links[front];
    card.style.setProperty("--side", side);
    if (step > 0) {
      card.classList.add("is-away"); away = card; awayTimer = setTimeout(settle, 800);
    } else {
      card.classList.add("is-still", "is-away"); void card.offsetWidth; card.classList.remove("is-still", "is-away");
    }
    front = around(front + step);
    arrange(); restart();
    if (focused) links[front].focus({ preventScroll: true });
  }

  /* Moving by itself: a ring fills around the pause button, and when it is full the next photo comes. */
  function sync() {
    var held = !document.body.classList.contains("is-loaded");
    Object.keys(hold).forEach(function (k) { held = held || hold[k]; });
    deck.classList.toggle("is-auto", !stopped);
    deck.classList.toggle("is-held", held);
    title.setAttribute("aria-live", stopped || held ? "polite" : "off");
  }
  function restart() { deck.classList.remove("is-auto"); void ring.getBoundingClientRect(); sync(); }
  function setStopped(stop) {
    stopped = stop;
    play.setAttribute("aria-label", stop ? "Play the slideshow" : "Pause the slideshow");
    setIcon(play, stop ? "play" : "pause");
    sync();
  }
  function holdFor(reason, on) { hold[reason] = on; sync(); }

  ring.addEventListener("animationend", function () { deal(1, 1); });
  play.addEventListener("click", function () {
    if (stopped) { hold.hover = hold.focus = false; restart(); }
    setStopped(!stopped);
  });
  $("[data-next]", deck).addEventListener("click", function () { deal(1, 1); });
  $("[data-prev]", deck).addEventListener("click", function () { deal(-1, 1); });
  deck.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") holdFor("hover", true); });
  deck.addEventListener("pointerleave", function () { holdFor("hover", false); });
  media.addEventListener("focusin", function (e) { if (byKeyboard(e.target)) holdFor("focus", true); });
  media.addEventListener("focusout", function () { holdFor("focus", false); });
  document.addEventListener("visibilitychange", function () { holdFor("hidden", document.hidden); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (seen) { holdFor("scrolled", !seen[seen.length - 1].isIntersecting); }, { threshold: 0.3 }).observe(stack);
  }
  stack.addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight") deal(1, 1); else if (e.key === "ArrowLeft") deal(-1, 1); else return;
    e.preventDefault();
  });

  /* Drag or swipe: to the left for the next photo, to the right for the one before. */
  function onSwipe(area, can, move, done) {
    var id = null, x = 0, y = 0, dx = 0, t = 0, moved = false;
    area.addEventListener("pointerdown", function (e) {
      if (!e.isPrimary || e.button || !can()) return;
      id = e.pointerId; x = e.clientX; y = e.clientY; dx = 0; t = e.timeStamp; moved = false;
    });
    area.addEventListener("pointermove", function (e) {
      if (e.pointerId !== id) return;
      dx = e.clientX - x;
      if (!moved) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - y)) return;
        moved = true; area.setPointerCapture(id);
      }
      move(dx);
    });
    function end(e) {
      if (e.pointerId !== id) return;
      id = null;
      if (!moved) return;
      var fast = Math.abs(dx) / Math.max(1, e.timeStamp - t) > 0.45;
      done(e.type === "pointerup" && (Math.abs(dx) > area.clientWidth * 0.22 || (fast && Math.abs(dx) > 24)) ? (dx < 0 ? 1 : -1) : 0);
    }
    area.addEventListener("pointerup", end);
    area.addEventListener("pointercancel", end);
    area.addEventListener("click", function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    area.addEventListener("dragstart", function (e) { e.preventDefault(); });
  }
  onSwipe(stack, function () { return true; }, function (dx) {
    var s = cards[front].style;
    s.transition = "none";
    s.transform = "translateX(" + (dx < 0 ? dx : dx * 0.45) + "px) rotate(" + (dx < 0 ? dx : dx * 0.45) * 0.03 + "deg)";
  }, function (step) {
    var s = cards[front].style;
    void cards[front].offsetWidth;
    s.transition = s.transform = "";
    if (step) deal(step, -1);
  });

  arrange(); setStopped(stopped);
  /* The stack opens out when the page's first screen fades. */
  if (!document.body.classList.contains("is-loaded") && "MutationObserver" in window) {
    var loading = new MutationObserver(function () { if (document.body.classList.contains("is-loaded")) { loading.disconnect(); sync(); } });
    loading.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  }

  /* ---------- The gallery ---------- */
  if (!gallery || !gallery.showModal) { $("[data-open]", media).style.display = "none"; return; }   // old browser: the photo links to the whole picture
  var stage = $(".gal-stage", gallery), view = $(".gal-view", gallery), glow = $(".gal-glow", gallery), zoom = $("[data-zoom]", gallery);
  var tabs = $$(".gal-tabs button", gallery), strip = $(".gal-thumbs", gallery);
  var kinds = thumbs.map(function (b) { return b.parentNode.getAttribute("data-kind"); });
  var list = thumbs.map(function (b, i) { return i; });   // the pictures of the chosen group
  var current = -1, photo = null, turn = 0, opener = null, busy = false;   // busy: opening or closing

  function ready(img) { return img.decode ? img.decode().catch(noop) : new Promise(function (ok) { if (img.complete) ok(); img.onload = img.onerror = ok; }); }
  function whole(i) { var img = new Image(); img.src = links[i].href; return img; }
  function unzoom() {
    view.classList.remove("is-zoomed");
    if (photo) photo.style.width = "";
    setIcon(zoom, "zoom-in"); $("span", zoom).textContent = "Zoom in to read";
  }
  /* Let the picture glide from its old size and place to the new ones. */
  function glide(change) {
    var a = photo.getBoundingClientRect(); change(); var b = photo.getBoundingClientRect();
    if (!photo.animate || calm.matches) return;
    photo.animate([{ transformOrigin: "0 0", transform: "translate(" + (a.left - b.left) + "px, " + (a.top - b.top) + "px) scale(" + a.width / b.width + ")" },
      { transformOrigin: "0 0", transform: "none" }], { duration: 320, easing: "cubic-bezier(.2, .8, .25, 1)" });
  }
  function put(img, dir) {
    var old = photo;
    unzoom();
    if (old) {   // it leaves from where it is, also when the new one gets more or less room
      var box = { left: old.offsetLeft, top: old.offsetTop, width: old.offsetWidth, height: old.offsetHeight };
      Object.keys(box).forEach(function (k) { old.style[k] = box[k] + "px"; });
      old.style.position = "absolute"; old.style.maxWidth = old.style.maxHeight = "none";
      old.style.setProperty("--dir", dir); old.style.transform = ""; old.classList.remove("is-in"); old.classList.add("is-out");
      setTimeout(function () { old.remove(); }, calm.matches ? 0 : 260);
    }
    view.classList.toggle("can-zoom", kinds[current] === "news"); zoom.hidden = kinds[current] !== "news";
    img.style.setProperty("--dir", dir);
    if (gallery.open) img.classList.add("is-in");
    view.appendChild(img); photo = img;
    stage.classList.remove("is-loading");
    view.scrollTop = view.scrollLeft = 0;
  }
  function label() {
    $(".gal-count", gallery).textContent = (list.indexOf(current) + 1) + " of " + list.length;
  }
  function show(i, dir) {
    if (i === current && photo) return Promise.resolve();
    var img = whole(i), mine = ++turn;
    current = i;
    img.className = "gal-photo"; img.alt = $("img", links[i]).alt; img.draggable = false;
    thumbs.forEach(function (b, n) { if (n === i) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
    glow.src = $("img", thumbs[i]).src;
    $(".gal-title", gallery).textContent = thumbs[i].getAttribute("data-title");
    $(".gal-text", gallery).textContent = thumbs[i].getAttribute("data-text");
    label();
    var cell = thumbs[i].parentNode;
    if (strip.scrollWidth > strip.clientWidth) strip.scrollTo({ left: cell.offsetLeft - (strip.clientWidth - cell.offsetWidth) / 2, behavior: calm.matches || !gallery.open ? "auto" : "smooth" });
    setTimeout(function () { if (mine === turn && photo !== img) stage.classList.add("is-loading"); }, 200);
    return ready(img).then(function () {
      if (mine !== turn) return;   // another picture was asked for meanwhile
      put(img, dir);
      var at = list.indexOf(i), n = list.length;
      if (n > 1) { whole(list[(at + 1) % n]); whole(list[(at - 1 + n) % n]); }
    });
  }
  function turnPage(step) {
    var at = list.indexOf(current), n = list.length;
    show(list[(at + step + n) % n], step);
  }

  /* With a view transition the photo grows out of the stack into the gallery, and shrinks back when it closes.
     Browsers without it, and people who asked for less motion, get a plain fade or no motion. */
  function morph(from, change, to) {
    if (!document.startViewTransition || calm.matches || document.hidden) return null;
    var name = kinds[current] === "news" ? "about-cutting" : "about-photo";
    from.style.viewTransitionName = name;
    var moving = document.startViewTransition(function () {
      from.style.viewTransitionName = ""; change();
      var target = to(); if (target) target.style.viewTransitionName = name;
    });
    var clean = function () { var target = to(); if (target) target.style.viewTransitionName = ""; };
    moving.ready.catch(noop);
    return moving.finished.then(clean, clean);
  }
  function lock(on) {
    if (on) root.style.setProperty("--bar-w", window.innerWidth - root.clientWidth + "px");
    root.classList.toggle("gal-open", on);
  }
  function open(from) {
    if (gallery.open || busy) return;
    busy = true; opener = from;
    settle(); holdFor("gallery", true);
    thumbs.forEach(function (b) { load($("img", b)); });
    choose("all");
    var start = front, here = function () { return photo && current === start ? photo : null; };
    if (!here() && photo) { photo.remove(); photo = null; zoom.hidden = true; }   // the picture from last time
    var enter = function () { lock(true); gallery.showModal(); busy = false; };
    /* Give the whole picture a moment to load, so that it can grow out of the stack. */
    Promise.race([show(start, 0), wait(350)]).then(function () {
      gallery.classList.toggle("is-morph", !!here());
      if (here() && morph($("img", links[start]), enter, here)) return;
      gallery.classList.remove("is-morph"); enter();
    });
  }
  /* Everything to put back once the gallery is closed, also when the browser closed it by itself. */
  function leave() {
    gallery.classList.remove("is-closing", "is-morph"); if (gallery.open) gallery.close();
    lock(false); busy = false; unzoom();
    (opener && opener.hasAttribute("data-open") ? opener : links[front]).focus({ preventScroll: true });
    hold.hover = false; holdFor("gallery", false); restart();
  }
  function close() {
    if (!gallery.open || busy) return;
    busy = true; unzoom();
    /* The stack shows the picture that was looked at last. */
    cards.forEach(function (c) { c.classList.add("is-still"); });
    front = current; arrange();
    void deck.offsetWidth;
    cards.forEach(function (c) { c.classList.remove("is-still"); });
    var target = $("img", links[front]), there = function () { return target; };
    Promise.race([ready(target), wait(200)]).then(function () {
      if (!gallery.open) return;
      var back = photo && target.naturalWidth && morph(photo, function () { media.classList.add("is-landing"); leave(); }, there);
      if (back) return Promise.race([back, wait(1200)]).then(function () { media.classList.remove("is-landing"); });
      if (calm.matches) return leave();
      gallery.classList.add("is-closing"); setTimeout(leave, 200);
    });
  }
  function choose(kind) {
    tabs.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-show") === kind)); });
    list = [];
    kinds.forEach(function (k, i) { var on = kind === "all" || k === kind; thumbs[i].parentNode.hidden = !on; if (on) list.push(i); });
    if (current < 0) return;
    if (list.indexOf(current) < 0) show(list[0], 1); else label();
  }

  /* Newspaper cuttings can be made large enough to read, then moved around by dragging or scrolling. */
  function toggleZoom(e) {
    if (!photo || !view.classList.contains("can-zoom")) return;
    if (view.classList.contains("is-zoomed")) return glide(unzoom);
    var box = photo.getBoundingClientRect(), fx = e ? (e.clientX - box.left) / box.width : 0, fy = e ? (e.clientY - box.top) / box.height : 0;
    photo.classList.remove("is-in");
    glide(function () {
      photo.style.width = Math.round(Math.max(photo.naturalWidth, box.width * 1.8)) + "px";
      view.classList.add("is-zoomed");
      view.scrollLeft = fx * photo.offsetWidth - view.clientWidth / 2;
      view.scrollTop = fy * photo.offsetHeight - view.clientHeight / 2;
    });
    setIcon(zoom, "zoom-out"); $("span", zoom).textContent = "Zoom out";
  }
  var pan = null;
  view.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button || !view.classList.contains("is-zoomed")) return;
    pan = { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop, moved: false };
    view.classList.add("is-panning");
  });
  window.addEventListener("pointermove", function (e) {
    if (!pan) return;
    if (Math.abs(e.clientX - pan.x) + Math.abs(e.clientY - pan.y) > 5) pan.moved = true;
    view.scrollLeft = pan.left - (e.clientX - pan.x); view.scrollTop = pan.top - (e.clientY - pan.y);
  });
  window.addEventListener("pointerup", function () { view.classList.remove("is-panning"); setTimeout(function () { pan = null; }, 0); });
  view.addEventListener("click", function (e) { if (e.target === photo && !(pan && pan.moved)) toggleZoom(e); });
  zoom.addEventListener("click", function () { toggleZoom(); });
  onSwipe(view, function () {
    return !view.classList.contains("is-zoomed") && !(window.visualViewport && window.visualViewport.scale > 1.01);
  }, function (dx) {
    if (photo) { photo.classList.remove("is-in"); photo.style.transform = "translateX(" + dx + "px)"; }
  }, function (step) {
    if (step) turnPage(step); else if (photo) photo.style.transform = "";
  });

  links.forEach(function (a) { a.addEventListener("click", function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;   // open in a new tab as usual
    e.preventDefault(); open(a);
  }); });
  $("[data-open]", media).addEventListener("click", function () { open(this); });
  /* Load the whole picture as soon as someone is about to open it. */
  ["pointerenter", "focusin", "touchstart"].forEach(function (type) {
    media.addEventListener(type, function () { if (!gallery.open) whole(front); }, { passive: true });
  });
  $("[data-close]", gallery).addEventListener("click", close);
  $("[data-prev]", gallery).addEventListener("click", function () { turnPage(-1); });
  $("[data-next]", gallery).addEventListener("click", function () { turnPage(1); });
  thumbs.forEach(function (b, i) { b.addEventListener("click", function () { show(i, i < current ? -1 : 1); }); });
  tabs.forEach(function (b) { b.addEventListener("click", function () { choose(b.getAttribute("data-show")); }); });
  var outside = false;   // a press that starts on the dark area around the gallery closes it
  gallery.addEventListener("pointerdown", function (e) { outside = e.target === gallery; });
  gallery.addEventListener("click", function (e) { if (outside && e.target === gallery) close(); });
  function back(e) { e.preventDefault(); if (view.classList.contains("is-zoomed")) glide(unzoom); else close(); }
  gallery.addEventListener("cancel", back);   // the phone's back button
  gallery.addEventListener("close", function () { if (root.classList.contains("gal-open")) leave(); });
  document.addEventListener("keydown", function (e) {
    if (!gallery.open) return;
    if (e.key === "Escape") return back(e);
    var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, up = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (view.classList.contains("is-zoomed") && (step || up)) { e.preventDefault(); view.scrollBy(step * 90, up * 90); return; }
    if (step) { e.preventDefault(); turnPage(step); }
  });
})();
