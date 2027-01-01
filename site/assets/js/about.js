/* About page: the stack of photos beside the headline changes by itself every second.
   The pictures and titles come from ABOUT_MEDIA in tools/content.py. Without this script the first photo is shown. */
(function () {
  "use strict";
  var media = document.querySelector("[data-deck]");
  if (!media) return;
  var cards = Array.prototype.slice.call(media.querySelectorAll(".deck-card")), count = cards.length;
  var title = media.querySelector(".deck-title"), front = 0, inView = true, away = null, side = 1;   // side: 1 = right, -1 = left
  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");

  function picture(n) { return cards[n % count].querySelector("img"); }
  function arrange() {
    cards.forEach(function (card, i) {
      var place = (i - front + count) % count;   // 0 = in front
      if (place < 4) card.setAttribute("data-pos", place); else card.removeAttribute("data-pos");
      card.setAttribute("aria-hidden", place ? "true" : "false");
    });
    title.textContent = cards[front].getAttribute("data-title");
  }
  /* The front photo slides off, one to the right and one to the left in turn, and the next one moves up. It waits for a photo that is still loading. */
  function next() {
    var img = picture(front + 1);
    if (calm && calm.matches || document.hidden || !inView || !document.body.classList.contains("is-loaded") || !img.complete || !img.naturalWidth) return;
    if (away) away.classList.remove("is-still");
    var card = away = cards[front];
    card.style.setProperty("--side", side); side = -side;
    card.classList.add("is-away");
    front = (front + 1) % count;
    arrange();
    setTimeout(function () { card.classList.add("is-still"); card.classList.remove("is-away"); }, 600);   // back under the stack, unseen
  }

  arrange();
  if (calm && calm.matches) return;   // people who asked for less motion see the first photo
  function loadAll() {
    cards.forEach(function (card, i) {
      var img = picture(i), src = img.getAttribute("data-src");
      img.loading = "eager";
      if (src) { img.src = src; img.removeAttribute("data-src"); }
    });
  }
  if (document.readyState === "complete") loadAll(); else window.addEventListener("load", loadAll);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (seen) { inView = seen[seen.length - 1].isIntersecting; }).observe(media);
  }
  setInterval(next, 1000);
})();
