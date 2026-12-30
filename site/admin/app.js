/* The admin page: log in, overview, activity, bookings, messages and experts. The blog is in editor.js.

   Everything shown comes from the admin_...() functions in supabase/admin.sql. They check that the login belongs to an
   admin, and they never return a client's name, contact details or what they wrote: clients appear as "Client 12".
   Messages from the website's forms do show who sent them, because the team has to get back to them.
   This page only displays what they send. */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const DATA = JSON.parse($("#data").textContent), DB = window.VFDB, root = $("#app");
  const TZ = "Asia/Kolkata", MIN = 60000, DAY = 86400000;

  /* ------------------------------------------------------------ templates */
  /* h`<p>${x}</p>`: whatever is put in is escaped, unless it was itself made with h`...`. */
  class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
  const CH = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => CH[c]);
  const put = (v) => (v == null || v === false || v === true ? "" : v instanceof Html ? v.s : Array.isArray(v) ? v.map(put).join("") : esc(v));
  const h = (parts, ...vals) => new Html(parts.reduce((out, p, i) => out + p + (i < vals.length ? put(vals[i]) : ""), ""));
  const show = (el, html) => { el.innerHTML = put(html); return el; };
  const make = (html) => { const t = document.createElement("template"); t.innerHTML = put(html).trim(); return t.content.firstElementChild; };
  const ic = (name) => h`<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  /* ------------------------------------------------------- dates, numbers */
  const f = (loc, o) => { const x = new Intl.DateTimeFormat(loc, { timeZone: TZ, ...o }); return (d) => x.format(new Date(d)); };
  const key = f("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
  const time = f("en-US", { hour: "numeric", minute: "2-digit" }), hhmm = f("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
  const wday = f("en-GB", { weekday: "short" }), dayMonth = f("en-GB", { day: "numeric", month: "short" }), longDay = f("en-GB", { weekday: "long", day: "numeric", month: "long" }), year = f("en-GB", { year: "numeric" });
  const clock = (d) => time(d).toLowerCase().replace(/\u202f/g, " ");                      // 4:00 pm
  const mins = (d) => { const [a, b] = hhmm(d).split(":"); return (+a % 24) * 60 + +b; };  // minutes since midnight in India
  const shift = (k, n) => key(Date.parse(k + "T12:00:00+05:30") + n * DAY);
  const at = (k) => Date.parse(k + "T00:00:00+05:30");
  const near = (d) => { const k = key(d), t = key(Date.now()); return k === t ? "today" : k === shift(t, 1) ? "tomorrow" : k === shift(t, -1) ? "yesterday" : ""; };
  const date = (d) => `${wday(d)} ${dayMonth(d)}${year(d) === year(Date.now()) || Math.abs(new Date(d) - Date.now()) < 90 * DAY ? "" : " " + year(d)}`;   // Fri 25 Dec
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const day = (d) => near(d) || date(d);
  const when = (d) => `${day(d)}, ${clock(d)}`;                                             // today, 4:00 pm
  const exact = (d) => `${date(d)}, ${clock(d)}`;                                           // Fri 25 Dec, 4:00 pm
  const ago = (d) => {
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (near(d) === "today") return `${Math.floor(s / 3600)} hour${s < 7200 ? "" : "s"} ago`;
    return day(d);
  };
  const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
  const money = (paise) => rupees.format((paise || 0) / 100);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many || one + "s"}`;
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const names = (list) => list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1];

  /* -------------------------------------------------------- experts, bookings */
  const PEOPLE = DATA.experts;
  const nameOf = (slug, name) => (PEOPLE[slug] || {}).name || name || slug;
  const face = (slug, name) => {
    const p = PEOPLE[slug];
    return h`<span class="face">${p && p.photo ? h`<img src="${p.photo}" alt="" loading="lazy">` : nameOf(slug, name).replace(/^(Dr|Mr|Mrs|Ms)\.? /, "").split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>`;
  };
  const client = (n) => (n ? `Client ${n}` : "A client");
  const TYPE = { video: ["Video", "video"], phone: ["Voice call", "phone-call"] };
  const type = (mode) => { const t = TYPE[mode] || TYPE.video; return h`<span class="type">${ic(t[1])}${t[0]}</span>`; };
  function state(b) {   // [words, colour]
    const now = Date.now(), from = Date.parse(b.starts_at), to = Date.parse(b.ends_at);
    switch (b.status) {
      case "pending_payment": return Date.parse(b.hold_until) > now ? ["Paying now", "warn"] : ["Not paid", ""];
      case "expired": return ["Not paid", ""];
      case "confirmed": return to < now ? ["Done", "good"] : from <= now ? ["On now", "good"] : ["Booked", "booked"];
      case "completed": return ["Done", "good"];
      case "no_show": return ["Didn't attend", "warn"];
      case "refund_due": return ["Refund needed", "bad"];
      case "cancelled": return b.paid === "refunded" ? ["Refunded", ""] : b.paid === "paid" ? ["Cancelled, not refunded", "warn"] : ["Cancelled", ""];
      default: return [b.status, ""];
    }
  }
  const tag = ([words, colour]) => h`<span class="tag ${colour}">${words}</span>`;

  /* ---------------------------------------------------------- small things */
  let toastBox = null;
  function toast(html, bad) {
    toastBox = toastBox || document.body.appendChild(make(h`<div class="toasts" role="status" aria-live="polite"></div>`));
    const t = make(h`<div class="toast ${bad ? "bad" : ""}">${ic(bad ? "alert" : "circle-check")}<span>${html}</span></div>`);
    toastBox.replaceChildren(t);
    clearTimeout(toastBox.timer); toastBox.timer = setTimeout(() => t.remove(), bad ? 9000 : 6500);
  }
  /* A dialog that returns a promise: the value of the button pressed, or null when closed. */
  function dialog(cls, html, onOpen) {
    return new Promise((done) => {
      const d = document.body.appendChild(make(h`<dialog class="${cls}">${html}</dialog>`));
      const end = (v) => { if (d.open) d.close(); d.remove(); done(v); };
      d.addEventListener("cancel", (e) => { e.preventDefault(); end(null); });
      d.addEventListener("click", (e) => { if (e.target === d && cls !== "preview") end(null); const b = e.target.closest("[data-end]"); if (b) end(b.dataset.end || null); });
      d.showModal();
      if (onOpen) onOpen(d, end);
    });
  }
  const ask = (title, text, yes, danger) => dialog("box", h`<h2>${title}</h2><p>${text}</p>
    <div class="box-btns"><button class="btn" data-end="">Cancel</button><button class="btn main ${danger ? "danger" : ""}" data-end="yes" autofocus>${yes}</button></div>`);

  const rpc = (name, args) => DB.rpc("admin_" + name, args);
  function explain(err) {   // what went wrong, in words that help
    if (err && /^(PGRST202|PGRST205|42P01)$/.test(err.code)) return "The admin database isn't set up yet, or is older than this page. Run admin-setup.sql in Supabase (SQL Editor), then try again.";
    return (err && err.message) || "Something went wrong. Please try again.";
  }
  const lost = (err) => err && (err.status === 401 || err.code === "42501" || err.code === "session_expired");

  /* ---------------------------------------------------------------- log in */
  function gate(message) {
    stop();
    document.title = "Log in";
    show(root, h`<div class="gate"><form novalidate>
      <img src="${DATA.logo}" alt="" width="520" height="391"><h1>Admin</h1>
      <div class="problem" role="alert" ${message ? "" : new Html("hidden")}>${message}</div>
      <label class="field"><span>Password</span><span class="pw"><input class="input" name="password" type="password" autocomplete="current-password" required>
        <button class="icon-btn" type="button" data-eye aria-label="Show password">${ic("eye")}</button></span></label>
      <label class="tick"><input type="checkbox" name="keep"><span>Keep me logged in on this device</span></label>
      <button class="btn main">Log in</button></form></div>`);
    const form = $("form", root), box = $(".problem", root), btn = $(".btn.main", root);
    const say = (t) => { box.textContent = t; box.hidden = !t; };
    $("[data-eye]", root).onclick = (e) => eye(e.currentTarget);
    form.password.focus();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const pw = form.password.value;
      if (!pw) { say("Enter the password."); return form.password.focus(); }
      btn.disabled = true; btn.textContent = "Logging in…"; say("");
      try {
        DB.keepOnDevice(form.keep.checked);
        await DB.signIn(DATA.login, pw);   // one login for the admin page; people only type its password
        const me = await rpc("me", { p_login: true });
        if (!me) { await DB.signOut(); throw new Error("This login doesn't have admin access."); }
        enter(me);
      } catch (err) {
        if (err && err.code === "PGRST202") await DB.signOut();
        say(/^invalid_/.test(err.code || "") ? "That password isn't right. Please try again." : explain(err)); btn.disabled = false; btn.textContent = "Log in";
        form.password.select();
      }
    };
  }
  function eye(btn) {
    const i = $("input", btn.parentNode), on = i.type === "password";
    i.type = on ? "text" : "password"; btn.setAttribute("aria-label", on ? "Hide password" : "Show password"); show(btn, ic(on ? "eye-off" : "eye")); i.focus();
  }
  async function start() {
    if (!DB || !DB.ready) return show(root, h`<div class="gate"><p>This page couldn't load.</p></div>`);
    try {
      if (!(await DB.session())) return gate();
      const me = await rpc("me");
      if (!me) { await DB.signOut(); return gate("This login doesn't have admin access."); }
      enter(me);
    } catch (err) {
      if (lost(err)) return gate("Your session has ended. Please log in again.");
      if (err.code === "PGRST202") { await DB.signOut(); return gate(explain(err)); }
      show(root, h`<div class="gate"><form><h1>Admin</h1><div class="problem" role="alert">${explain(err)}</div><button class="btn main">Try again</button></form></div>`);
      $("form", root).onsubmit = (e) => { e.preventDefault(); start(); };
    }
  }

  /* ----------------------------------------------------------------- frame */
  const NAV = [["overview", "Overview", "layout-dashboard"], ["activity", "Activity", "activity"], ["bookings", "Bookings", "calendar-check"], ["messages", "Messages", "mail"], ["experts", "Experts", "users"], ["blog", "Blog", "pen"]];
  const VIEWS = {};
  const A = { $, $$, h, Html, show, make, ic, DATA, DB, VIEWS, toast, dialog, ask, explain, lost, date, day, when, ago, clock, count, cap, key, nameOf, face, guard: null, me: null, go: (hash) => { location.hash = hash; } };
  window.VFA = A;
  let main = null, cur = null, turn = 0, timer = null;

  function enter(me) {
    A.me = me;
    show(root, h`<div class="shell">
      <div class="side">
        <a class="brand" href="#overview"><img src="${DATA.logo}" alt=""><span>Vishakha Foundation <small>Admin</small></span></a>
        <nav aria-label="Admin"><ul class="nav">${NAV.map(([id, label, icon]) => h`<li><a href="#${id}" data-nav="${id}">${ic(icon)}<span>${label}</span></a></li>`)}</ul></nav>
        <div class="me"><button type="button" aria-haspopup="true" aria-expanded="false" aria-label="Your account"><span class="me-face">${me.name.charAt(0)}</span><span>${me.name}</span>${ic("chevron-down")}</button>
          <div class="menu" hidden>
            <a href="/" target="_blank" rel="noopener noreferrer">${ic("globe")}Open the website</a>
            <button type="button" data-do="theme">${ic("moon")}<span>Dark mode</span></button>
            <button type="button" data-do="password">${ic("key-round")}Change password</button>
            <button type="button" data-do="logout">${ic("log-out")}Log out</button></div></div>
      </div><main id="main" tabindex="-1"></main></div>`);
    main = $("main", root);
    const me$ = $(".me", root), btn = $("button", me$), menu = $(".menu", me$);
    const open = (yes) => { menu.hidden = !yes; btn.setAttribute("aria-expanded", yes); };
    btn.onclick = () => { themeLabel(); open(menu.hidden); };
    document.addEventListener("click", (e) => { if (!me$.contains(e.target)) open(false); });
    me$.addEventListener("keydown", (e) => { if (e.key === "Escape") { open(false); btn.focus(); } });
    const dark = () => document.documentElement.getAttribute("data-theme") === "dark";
    const themeLabel = () => show($("[data-do=theme]", menu), h`${ic(dark() ? "sun" : "moon")}<span>${dark() ? "Light mode" : "Dark mode"}</span>`);
    $("[data-do=theme]", menu).onclick = () => {
      const on = !dark();
      if (on) document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
      try { localStorage.setItem("vf_theme", on ? "dark" : "light"); } catch (e) { /* blocked */ }
      themeLabel();
    };
    $("[data-do=password]", menu).onclick = () => { open(false); password(); };
    $("[data-do=logout]", menu).onclick = async () => {
      if (A.guard && !(await A.guard())) return;
      A.guard = null; await DB.signOut(); DB.keepOnDevice(false); history.replaceState(null, "", location.pathname); gate();
    };
    window.addEventListener("hashchange", route);
    document.addEventListener("visibilitychange", wake);
    timer = setInterval(() => refresh(true), MIN);
    route();
  }
  function stop() {
    clearInterval(timer); timer = null; cur = null; turn++;
    document.body.classList.remove("editing");
    window.removeEventListener("hashchange", route); document.removeEventListener("visibilitychange", wake);
    $$("dialog").forEach((d) => d.remove()); closePop();
  }
  function wake() { if (!document.hidden && cur && Date.now() - cur.at > 20000) refresh(true); }
  function badge(id, n) {
    const a = $(`[data-nav=${id}]`, root); if (!a) return;
    const b = $(".count", a); if (b) b.remove();
    if (n) a.append(make(h`<b class="count">${n}<span class="sr"> to look at</span></b>`));
  }

  function password() {
    dialog("box", h`<form novalidate><h2>Change the admin password</h2><p>Everyone who uses this page will need the new one.</p>
      <label class="field"><span>New password</span><span class="pw"><input class="input" name="a" type="password" autocomplete="new-password" autofocus><button class="icon-btn" type="button" data-eye aria-label="Show password">${ic("eye")}</button></span></label>
      <p class="hint">At least 12 characters. A few unrelated words with a number are strong and easy to remember.</p>
      <label class="field"><span>Type it again</span><input class="input" name="b" type="password" autocomplete="new-password"></label>
      <div class="problem" role="alert" hidden></div>
      <div class="box-btns"><button class="btn" type="button" data-end="">Cancel</button><button class="btn main">Save new password</button></div></form>`, (d, end) => {
      const form = $("form", d), box = $(".problem", d), btn = $(".btn.main", d), say = (t) => { box.textContent = t; box.hidden = !t; };
      $("[data-eye]", d).onclick = (e) => eye(e.currentTarget);
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (form.a.value.length < 12) { say("Use at least 12 characters."); return form.a.focus(); }
        if (form.a.value !== form.b.value) { say("The two passwords don't match."); return form.b.focus(); }
        btn.disabled = true; say("");
        try { await DB.updateUser({ password: form.a.value, data: { password_changed: true } }); end("ok"); toast("The admin password was changed."); }
        catch (err) { say(explain(err)); btn.disabled = false; }
      };
    });
  }

  /* --------------------------------------------------------------- moving around */
  let here = "";
  async function route() {
    const hash = location.hash.slice(1) || "overview";
    if (A.guard && hash !== here) {   // an article with unsaved changes
      const target = hash; history.replaceState(null, "", "#" + here);
      if (!(await A.guard())) return;
      A.guard = null; history.replaceState(null, "", "#" + target);
    }
    here = location.hash.slice(1) || "overview";
    const [path, query] = here.split("?"), [name, ...rest] = path.split("/").map(decodeURIComponent);
    const view = VIEWS[name === "blog" && rest[0] ? "edit" : name] ? (name === "blog" && rest[0] ? "edit" : name) : "overview";
    $$("[data-nav]", root).forEach((a) => { if (a.dataset.nav === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    closePop(); $$("dialog").forEach((d) => d.remove());
    cur = { view, rest, q: new URLSearchParams(query || ""), at: 0, sig: "", keep: {} };
    show(main, h`<p class="loading">Loading…</p>`);
    window.scrollTo(0, 0);
    await refresh();
    if (main) main.focus({ preventScroll: true });
  }
  /* Fetch the view's data again. Quietly (every minute): redraw only if something changed. */
  async function refresh(quiet) {
    if (!cur) return;
    const me = cur, my = ++turn, v = VIEWS[me.view];
    if (quiet && (document.hidden || v.still || $("dialog"))) return;
    const btn = $("[data-refresh]", main); if (btn && !quiet) btn.classList.add("spin");
    try {
      if (!(await DB.session())) throw Object.assign(new Error(), { status: 401 });
      const data = await v.load(me);
      if (my !== turn || me !== cur) return;
      const sig = JSON.stringify(data, (k, x) => (k === "now" ? undefined : x));
      me.at = Date.now();
      if (quiet && sig === me.sig) { const t = $(".fresh", main); if (t) t.textContent = `Updated ${clock(me.at)}`; return; }
      me.sig = sig; me.data = data;
      paint();
    } catch (err) {
      if (my !== turn || me !== cur) return;
      if (lost(err)) { A.guard = null; return gate("Your session has ended. Please log in again."); }
      if (quiet) return;
      if (btn) btn.classList.remove("spin");
      if (me.data) return toast(explain(err), true);
      show(main, h`<div class="problem" role="alert">${explain(err)}</div><button class="btn" data-again>Try again</button>`);
      $("[data-again]", main).onclick = () => refresh();
    }
  }
  function paint() {
    const v = VIEWS[cur.view]; closePop();
    document.body.classList.toggle("editing", cur.view === "edit");
    document.title = "Admin: " + v.title(cur, cur.data);
    show(main, v.draw(cur.data, cur));
    const r = $("[data-refresh]", main); if (r) r.onclick = () => refresh();
    if (v.wire) v.wire(main, cur.data, cur);
  }
  A.refresh = refresh; A.repaint = paint; A.current = () => cur;
  A.moved = (hash) => { here = hash; history.replaceState(null, "", "#" + hash); if (cur) cur.rest = hash.split("/").slice(1); };
  const head = (title, sub, extra) => h`<header class="head"><div><h1>${title}</h1>${sub && h`<p class="sub">${sub}</p>`}</div>
    <div class="head-side"><span class="fresh">Updated ${clock(Date.now())}</span><button class="icon-btn" data-refresh aria-label="Refresh" title="Refresh">${ic("refresh")}</button>${extra}</div></header>`;
  A.head = head;

  /* ------------------------------------------------- one line of activity */
  const who = (a) => (a.expert ? h`<a href="#experts/${a.expert}">${nameOf(a.expert, a.expert_name)}</a>` : "An expert");
  const about = (a, words) => (a.booking ? h`<button class="link" type="button" data-booking="${a.booking}">${words}</button>` : words);
  const span = (d) => {   // the days a batch of times covers
    if (key(d.first) === key(d.last)) return `on ${date(d.first)}`;
    return `between ${date(d.first)} and ${date(d.last)}`;
  };
  function line(a, alone) {   // alone: on that expert's own page, so their name isn't repeated
    const d = a.detail || {}, c = h`<strong>${client(a.client)}</strong>`, slot = d.starts_at && exact(d.starts_at), by = d.by || "Someone", art = h`“${a.post_id ? h`<a href="#blog/${a.post_id}">${d.title}</a>` : d.title}”`;
    const paid = [TYPE[d.mode] && TYPE[d.mode][0], d.amount && money(d.amount)].filter(Boolean).join(", ");
    const times = (verb, passive) => {
      const one = d.count === 1, what = one ? exact(d.first) : `${d.count} times ${span(d)}`;
      if (d.by !== "expert") return h`${what} ${one ? "was" : "were"} ${passive}${alone ? "" : h` for ${who(a)}`} by an admin.`;
      return alone ? h`${cap(verb)} ${what}.` : h`${who(a)} ${verb} ${what}.`;
    };
    switch (a.kind) {
      case "booking.started": return ["hourglass", "paying", h`${c} is paying for ${about(a, slot)} with ${who(a)}.`, paid];
      case "booking.confirmed": return ["calendar-check", "booked", h`${c} booked ${who(a)} for ${about(a, slot)}.`, paid];
      case "booking.unpaid": return ["hourglass", "", h`${c} chose ${about(a, slot)} with ${who(a)} but didn't pay.`, ""];
      case "booking.refund_due": return ["alert", "bad", h`${c} paid for ${about(a, slot)} with ${who(a)} after the time was taken. This needs a refund.`, d.amount && money(d.amount)];
      case "booking.cancelled": return ["calendar-x", "bad", h`${c}'s session with ${who(a)}, ${about(a, slot)}, was cancelled.`, ""];
      case "booking.completed": return ["check", "", h`${c}'s session with ${who(a)}, ${about(a, slot)}, was marked as done.`, ""];
      case "booking.no_show": return ["ban", "", h`${c} didn't attend ${about(a, slot)} with ${who(a)}.`, ""];
      case "booking.refunded": return ["indian-rupee", "", h`${by} marked ${about(a, money(d.amount))} as refunded to ${c}.`, ""];
      case "slots.added": return ["calendar-plus", "open", times("opened", "opened"), "", d];
      case "slots.removed": return ["calendar-minus", "", times("removed", "removed"), "", d];
      case "slots.moved": return ["swap", "", h`${alone ? "Moved" : h`${who(a)}'s time`} ${exact(d.from)}${alone ? "" : " moved"} to ${exact(d.to)}.`, ""];
      case "client.joined": return ["user-plus", "", h`${c} created an account.`, ""];
      case "expert.added": return ["users", "", h`${who(a)} was added as an expert.`, ""];
      case "expert.fee": return ["indian-rupee", "", h`${who(a)}'s fees changed to ${rupees.format(d.fee)} for video${d.voice_fee ? ` and ${rupees.format(d.voice_fee)} for voice calls` : ""}.`, d.old_fee && d.old_fee !== d.fee ? `Video was ${rupees.format(d.old_fee)}` : ""];
      case "expert.on": return ["circle-check", "", h`${who(a)} was switched on for bookings.`, ""];
      case "expert.off": return ["ban", "", h`${who(a)} was switched off for bookings.`, ""];
      case "post.drafted": return ["pen", "blog", h`${by} started the article ${art}.`, ""];
      case "post.published": return ["pen", "blog", h`${d.by ? h`${d.by} published` : "Published:"} ${art}${d.by ? "." : ""}`, ""];
      case "post.updated": return ["pen", "blog", h`${by} updated ${art}.`, ""];
      case "post.unpublished": return ["eye-off", "blog", h`${by} took ${art} off the website.`, ""];
      case "post.deleted": return ["trash-2", "", h`${by} deleted “${d.title}”.`, ""];
      case "admin.signed_in": return ["lock-keyhole", "", h`${by} logged in to this page.`, ""];
      default: return ["info", "", a.kind, ""];
    }
  }
  /* times: show the exact times of a batch */
  const feedItem = (a, clockOnly, withTimes, alone) => {
    const [icon, colour, words, more, batch] = line(a, alone), list = withTimes && batch && batch.count > 1 && batch.times;
    return h`<li><span class="dot ${colour}">${ic(icon)}</span><p>${words}</p><time class="when" datetime="${a.at}">${clockOnly ? clock(a.at) : ago(a.at)}</time>
      ${more && h`<p class="more">${more}</p>`}
      ${list && h`<div class="more pills">${list.map((t) => h`<span class="pill ${a.kind === "slots.added" ? "open" : "gone"}">${key(batch.first) === key(batch.last) ? "" : date(t) + ", "}${clock(t)}</span>`)}${batch.count > list.length && h`<span>and ${batch.count - list.length} more</span>`}</div>`}</li>`;
  };

  /* -------------------------------------------------------------- overview */
  VIEWS.overview = {
    title: () => "Overview",
    load: async (me) => {
      const from = shift(key(Date.now()), (me.keep.week || 0) * 7);
      const [o, times, feed, asks] = await Promise.all([rpc("overview"), rpc("times", { p_from: from, p_days: 7 }), rpc("activity", { p_limit: 16 }), rpc("messages", { p_view: "new", p_limit: 3 })]);
      return { o, times, asks, feed: feed.filter((a) => a.kind !== "admin.signed_in").slice(0, 6), from };
    },
    draw: ({ o, times, feed, asks, from }, me) => {
      const c = o.counts, next = o.next[0];
      const nextWords = next && h`${near(next.starts_at) === "today" ? "at " + clock(next.starts_at) : when(next.starts_at)} with ${nameOf(next.expert, next.expert_name)}`;
      const sub = c.today ? (c.today_left ? h`${count(c.today, "session")} today, ${c.today_left === c.today ? "all" : c.today_left} still to come.${next && near(next.starts_at) === "today" ? h` ${Date.parse(next.starts_at) <= Date.now() ? "One is on now, " : "The next one is "}${nextWords}.` : ""}` : `${c.today === 1 ? "Today's session is" : `All ${c.today} sessions for today are`} done.`)
        : next ? h`No sessions today. The next one is ${nextWords}.` : "No sessions today, and none booked after today.";
      return h`${head(longDay(o.now), sub)}${alerts(o.attention, asks)}
        <dl class="figures">
          ${figure("Upcoming sessions", c.upcoming, c.today_left ? `${c.today_left} of them today` : "None of them today")}
          ${figure("Booked, last 7 days", c.booked_7d, `${c.booked_prev} in the 7 days before`)}
          ${figure("Paid this month", money(c.money), `${money(c.money_prev)} last month`)}
          ${figure("Open, next 7 days", c.open_7d, c.open_7d ? `With ${count(c.open_experts, "expert")}` : "Clients can't book anyone")}
          ${figure("Clients", c.clients, c.clients_7d ? `${c.clients_7d} joined in the last 7 days` : "Nobody new in the last 7 days")}
        </dl>
        <section class="panel" data-board>${board(times, from, me)}</section>
        <div class="cols">
          <section class="panel"><div class="panel-head"><h2>Next sessions</h2><a href="#bookings/upcoming">All bookings</a></div>
            ${o.next.length ? h`<ul class="rows">${o.next.map(sessionRow)}</ul>` : h`<div class="empty"><strong>Nothing booked yet</strong>New bookings show up here as soon as they're paid for.</div>`}</section>
          <section class="panel"><div class="panel-head"><h2>Latest activity</h2><a href="#activity">See everything</a></div>
            ${feed.length ? h`<ul class="feed">${feed.map((a) => feedItem(a))}</ul>` : h`<div class="empty">Nothing has happened yet.</div>`}</section>
        </div>
        <section class="panel" data-chart>${chartPanel(o.days, me)}</section>`;
    },
    wire: (el, { o, times, asks, from }, me) => {
      badge("bookings", o.counts.refunds); badge("messages", asks.totals.new);
      o.next.concat(o.attention.refunds, o.attention.no_email).forEach((b) => { known[b.id] = b; });
      wireBoard($("[data-board]", el), times, from, me);
      wireChart($("[data-chart]", el), o.days, me);
      wireBookings(el);
    }
  };
  const figure = (label, n, note) => h`<div><dt>${label}</dt><dd class="n">${n}</dd><dd class="note">${note}</dd></div>`;
  const sessionRow = (b) => h`<li><button class="row" type="button" data-booking="${b.id}"><span class="date"><b>${clock(b.starts_at)}</b>${cap(day(b.starts_at))}</span>${face(b.expert, b.expert_name)}
    <span class="grow"><strong>${nameOf(b.expert, b.expert_name)}</strong><small>with ${client(b.client)}<span class="phone-only">, ${(TYPE[b.mode] || TYPE.video)[0].toLowerCase()}</span></small></span>${type(b.mode)}</button></li>`;

  function alerts(a, asks) {
    const items = [], waiting = asks.totals.new, more = waiting - asks.rows.length;
    if (waiting) items.push(["", "mail", h`${count(waiting, "message is", "messages are")} waiting for a reply: ${names(asks.rows.map((p) => p.organisation || p.name).concat(more > 0 ? `${more} more` : []))}.`, h`<a class="btn small" href="#messages">Open</a>`]);
    a.refunds.forEach((b) => items.push(["urgent", "alert", h`${client(b.client)} paid ${money(b.amount)} for ${when(b.starts_at)} with ${nameOf(b.expert, b.expert_name)}, but the time was already taken. Refund it in Razorpay.`, h`<button class="btn small" type="button" data-booking="${b.id}">Open</button>`]));
    if (a.no_email.length) {
      const b = a.no_email[0];
      items.push(["urgent", "mail", a.no_email.length === 1 ? h`${nameOf(b.expert, b.expert_name)} wasn't emailed about the session ${near(b.starts_at) ? "" : "on "}${when(b.starts_at)}. Please let them know.`
        : h`The booking email didn't go out for ${a.no_email.length} upcoming sessions: ${names(a.no_email.slice(0, 5).map((x) => `${nameOf(x.expert, x.expert_name)}, ${when(x.starts_at)}`))}. Please let these experts know.`, ""]);
    }
    if (a.no_login.length) items.push(["", "key-round", h`${count(a.no_login.length, "expert has", "experts have")} no login yet, so they can't add times: ${names(a.no_login.map((s) => nameOf(s)))}.`, ""]);
    const quiet = a.no_times.filter((s) => !a.no_login.includes(s));
    if (quiet.length) items.push(["", "calendar-x", h`${count(quiet.length, "expert has", "experts have")} no times in the next 7 days: ${names(quiet.map((s) => nameOf(s)))}.`, ""]);
    return items.length ? h`<ul class="alerts" aria-label="Needs a look">${items.map(([cls, icon, words, btn]) => h`<li class="${cls}">${ic(icon)}<p>${words}</p>${btn}</li>`)}</ul>` : "";
  }

  /* The week: one row per expert, one column per day. Each day is a strip from morning to evening with every time on it. */
  const SW = { open: "Open", booked: "Booked", paying: "Being paid for", gone: "Not booked", blocked: "Closed" };
  const hour = (m) => `${(m / 60) % 12 || 12} ${m < 720 || m === 1440 ? "am" : "pm"}`;
  const look = (t) => (t.st === "open" && Date.parse(t.s) < Date.now() ? "gone" : t.st);
  function board(times, from, me) {
    const days = [...Array(7)].map((_, i) => shift(from, i)), today = key(Date.now()), rows = {};
    times.forEach((t) => { ((rows[t.e] = rows[t.e] || {})[key(t.s)] = rows[t.e][key(t.s)] || []).push(t); });
    const experts = Object.keys(rows).sort((a, b) => nameOf(a).replace(/^Dr\.? /, "").localeCompare(nameOf(b).replace(/^Dr\.? /, "")));
    const lo = Math.min(9 * 60, ...times.map((t) => mins(t.s))), hi = Math.max(20 * 60, ...times.map((t) => mins(t.s) + 45));
    const a = Math.floor(lo / 60) * 60, z = Math.ceil(hi / 60) * 60, x = (m) => (((m - a) / (z - a)) * 100).toFixed(2);
    const none = A.me.experts.filter((e) => !rows[e.slug]);
    const week = me.keep.week || 0;
    const cell = (e, d, i) => {
      const list = (rows[e] || {})[d]; if (!list) return h`<div class="cell c${i}"></div>`;
      const n = (st) => list.filter((t) => look(t) === st).length, parts = [n("booked") && h`<b>${n("booked")} booked</b>`, n("paying") && `${n("paying")} paying`, n("open") && `${n("open")} open`].filter(Boolean);
      const words = `${nameOf(e)}, ${date(at(d))}: ${list.map((t) => `${clock(t.s)} ${SW[look(t)].toLowerCase()}`).join(", ")}`;
      return h`<button class="cell c${i}" type="button" data-cell="${e}|${d}" aria-label="${words}" aria-expanded="false">
        <svg class="strip" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">${list.map((t) => { const [y, tall] = { open: [1, 18], paying: [8, 12] }[look(t)] || [0, 20]; return h`<rect class="${look(t)}" x="${x(mins(t.s))}" y="${y}" width="${((45 / (z - a)) * 100).toFixed(2)}" height="${tall}"/>`; })}</svg>
        <span class="sum">${parts.length ? parts.map((p, k) => h`${k ? ", " : ""}${p}`) : "None booked"}</span>
        <span class="pills">${list.map((t) => h`<span class="pill ${look(t)}">${clock(t.s)}</span>`)}</span></button>`;
    };
    return h`<div class="panel-head"><h2>${week === 0 ? "The next 7 days" : `${cap(day(at(days[0])))} to ${day(at(days[6]))}`}</h2>
        <div class="key"><span><i class="sw booked"></i>Booked</span><span><i class="sw open"></i>Open</span><span><i class="sw paying"></i>Being paid for</span></div>
        <div class="week-nav"><button class="icon-btn" type="button" data-week="-1" aria-label="7 days earlier">${ic("chevron-left")}</button><button class="btn small" type="button" data-week="0" ${week ? "" : new Html("disabled")}>Today</button><button class="icon-btn" type="button" data-week="1" aria-label="7 days later">${ic("chevron-right")}</button></div></div>
      ${experts.length ? h`<div class="days" role="group" aria-label="Day">${days.map((d, i) => h`<button type="button" data-day="${i}" aria-pressed="false">${wday(at(d))}<b>${+d.slice(8)}</b></button>`)}</div>
        <div class="board"><div class="dh">Bars run ${hour(a)} to ${hour(z)}</div>${days.map((d, i) => h`<div class="dh c${i} ${d === today ? "now" : ""}"><b>${d === today ? "Today" : wday(at(d))} ${dayMonth(at(d))}</b></div>`)}
        ${experts.map((e) => h`<a class="who" href="#experts/${e}">${face(e)}<span class="who-name">${nameOf(e)}</span></a>${days.map((d, i) => cell(e, d, i))}`)}</div><p class="empty day-none" hidden>Nobody has times on this day.</p>
        ${none.length ? h`<p class="board-none">No times in these 7 days: ${names(none.map((e) => nameOf(e.slug, e.name)))}.</p>` : ""}`
        : h`<div class="empty"><strong>No times in these 7 days</strong>When experts open times in their portal, they appear here.</div>`}`;
  }
  function wireBoard(el, times, from, me) {
    $$("[data-week]", el).forEach((b) => {
      b.onclick = async () => {
        me.keep.week = b.dataset.week === "0" ? 0 : (me.keep.week || 0) + +b.dataset.week;
        const f2 = shift(key(Date.now()), me.keep.week * 7);
        try { const t = await rpc("times", { p_from: f2, p_days: 7 }); if (cur !== me) return; me.data.times = t; me.data.from = f2; me.sig = ""; show(el, board(t, f2, me)); wireBoard(el, t, f2, me); }
        catch (err) { toast(explain(err), true); }
      };
    });
    const pick = (i) => {   // phones: one day at a time
      me.keep.day = i;
      $$("[data-day]", el).forEach((b) => b.setAttribute("aria-pressed", +b.dataset.day === i));
      $$(".cell", el).forEach((c) => c.classList.toggle("show", c.classList.contains("c" + i)));
      $$(".board .who", el).forEach((w) => { let c = w.nextElementSibling; for (let k = 0; k < i; k++) c = c.nextElementSibling; w.classList.toggle("off", c.tagName !== "BUTTON"); });
      $(".day-none", el).hidden = !!$(".board .who:not(.off)", el);
    };
    $$("[data-day]", el).forEach((b) => { b.onclick = () => pick(+b.dataset.day); });
    if ($("[data-day]", el)) pick(me.keep.day || 0);
    $$("[data-cell]", el).forEach((c) => {
      const [e, d] = c.dataset.cell.split("|"), list = () => times.filter((t) => t.e === e && key(t.s) === d);
      c.onclick = () => (pop && pop.for === c ? closePop() : openPop(c, h`<h3>${nameOf(e)}, ${day(at(d))}</h3><ul>${list().map((t) => h`<li><i class="sw ${look(t)}"></i><b>${clock(t.s)}</b><span>${t.id ? h`<button class="link" type="button" data-booking="${t.id}">${client(t.client)}</button>, ${(TYPE[t.mode] || TYPE.video)[0].toLowerCase()}` : SW[look(t)]}</span></li>`)}</ul><a class="back" href="#experts/${e}">Open ${nameOf(e)}</a>`));
    });
  }
  let pop = null;
  function openPop(by, html) {
    closePop();
    const p = document.body.appendChild(make(h`<div class="pop" role="dialog" aria-label="Times">${html}</div>`)), r = by.getBoundingClientRect();
    p.style.left = Math.max(12, Math.min(r.left + scrollX, document.documentElement.clientWidth - p.offsetWidth - 12)) + "px";
    const below = r.bottom + 6 + p.offsetHeight < innerHeight || r.top < p.offsetHeight + 6;
    p.style.top = (below ? r.bottom + 6 : r.top - p.offsetHeight - 6) + scrollY + "px";
    by.setAttribute("aria-expanded", "true"); p.for = by; pop = p;
    wireBookings(p); const first = $("button, a", p); if (first) first.focus({ preventScroll: true });
  }
  function closePop() { if (pop) { pop.for.setAttribute("aria-expanded", "false"); pop.remove(); pop = null; } }
  document.addEventListener("click", (e) => { if (pop && !pop.contains(e.target) && !pop.for.contains(e.target)) closePop(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && pop) { const b = pop.for; closePop(); b.focus(); } });

  /* 30 days of bookings: paid, and started but not paid. */
  const chartPanel = (days, me) => h`<div class="panel-head"><h2>Bookings made in the last 30 days</h2>
      <div class="key"><span><i class="sw booked"></i>Paid</span><span><i class="sw unpaid"></i>Started, not paid</span></div>
      ${days.some((d) => d.paid + d.unpaid) ? h`<button class="text-btn week-nav" type="button" data-as>${me.keep.table ? "Show as chart" : "Show as table"}</button>` : ""}</div>
    ${!days.some((d) => d.paid + d.unpaid) ? h`<div class="empty">No bookings in the last 30 days.</div>`
      : me.keep.table ? h`<div class="chart-table"><table class="table"><thead><tr><th>Day</th><th class="num">Paid</th><th class="num">Started, not paid</th></tr></thead><tbody>${[...days].reverse().map((d) => h`<tr><td>${date(at(d.d))}</td><td class="num">${d.paid}</td><td class="num">${d.unpaid}</td></tr>`)}</tbody></table></div>`
        : h`<div class="chart"></div>`}`;
  function wireChart(el, days, me) {
    const sw = $("[data-as]", el), box = $(".chart", el);
    if (sw) sw.onclick = () => { me.keep.table = !me.keep.table; show(el, chartPanel(days, me)); wireChart(el, days, me); };
    if (!box) return;
    const H = 170, L = 26, B = 24, top = Math.max(...days.map((d) => d.paid + d.unpaid)), step = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => top / s <= 4) || 1000, max = Math.max(Math.ceil(top / step), 1) * step;
    let W = 0, on = -1;
    const plot = () => {
      const w = box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) * 2; if (!w || w === W) return; W = w;
      const slot = (W - L) / days.length, bw = Math.min(24, Math.max(3, slot * 0.66)), y = (v) => 6 + (H - 6) * (1 - v / max), r = Math.min(4, bw / 2);
      const bar = (cls, x0, y0, y1, round) => (y1 - y0 <= 0 ? "" : round ? h`<path class="${cls}" d="M${x0} ${y1}V${y0 + Math.min(r, y1 - y0)}q0 ${-Math.min(r, y1 - y0)} ${r} ${-Math.min(r, y1 - y0)}h${bw - 2 * r}q${r} 0 ${r} ${Math.min(r, y1 - y0)}V${y1}z"/>` : h`<rect class="${cls}" x="${x0}" y="${y0}" width="${bw}" height="${y1 - y0}"/>`);
      const every = W < 520 ? 7 : 4;
      show(box, h`<svg viewBox="0 0 ${W} ${H + B}" height="${H + B}" tabindex="0" role="img" aria-label="Bar chart. ${count(days.reduce((n, d) => n + d.paid, 0), "paid booking")} and ${days.reduce((n, d) => n + d.unpaid, 0)} not paid in 30 days. Use the left and right arrow keys to read each day.">
        ${days.map((d, i) => h`<rect class="hit" data-i="${i}" x="${L + i * slot}" y="0" width="${slot}" height="${H}"/>`)}
        ${[...Array(max / step + 1)].map((_, k) => h`<line class="grid" x1="${L}" x2="${W}" y1="${y(k * step)}" y2="${y(k * step)}"/><text x="${L - 8}" y="${y(k * step) + 4}" text-anchor="end">${k * step}</text>`)}
        <g pointer-events="none">${days.map((d, i) => { const x0 = L + i * slot + (slot - bw) / 2, yp = y(d.paid), gap = d.paid && d.unpaid ? 2 : 0; return h`${bar("paid", x0, yp, H, !d.unpaid)}${bar("unpaid", x0, y(d.paid + d.unpaid), yp - gap, true)}`; })}</g>
        ${days.map((d, i) => ((days.length - 1 - i) % every === 0 ? h`<text x="${Math.min(L + i * slot + slot / 2, W - 16)}" y="${H + 18}" text-anchor="middle">${i === days.length - 1 ? "Today" : dayMonth(at(d.d))}</text>` : ""))}</svg><div class="tip" role="status" hidden></div>`);
      const svg = $("svg", box), tip = $(".tip", box);
      const pick = (i) => {
        on = i; $$(".hit", svg).forEach((q, k) => q.classList.toggle("on", k === i));
        tip.hidden = i < 0; if (i < 0) return;
        const d = days[i];
        show(tip, h`<b>${cap(day(at(d.d)))}</b><span><i class="sw booked"></i>${d.paid} paid</span><span><i class="sw unpaid"></i>${d.unpaid} not paid</span>`);
        const cx = L + (i + 0.5) * slot + 20; tip.style.left = Math.max(4, Math.min(cx - tip.offsetWidth / 2, box.clientWidth - tip.offsetWidth - 4)) + "px"; tip.style.top = Math.max(-8, y(d.paid + d.unpaid) - tip.offsetHeight - 6) + "px";
      };
      svg.onpointermove = (e) => { const t = e.target.closest(".hit"); if (t && +t.dataset.i !== on) pick(+t.dataset.i); };
      svg.onpointerleave = () => pick(-1); svg.onblur = () => pick(-1);
      svg.onkeydown = (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); pick(on < 0 ? days.length - 1 : Math.max(0, Math.min(days.length - 1, on + s))); } else if (e.key === "Escape") pick(-1); };
    };
    plot();
    if (window.ResizeObserver) new ResizeObserver(plot).observe(box);
  }

  /* -------------------------------------------------------------- activity */
  const GROUPS = [["", "Everything"], ["bookings", "Bookings"], ["times", "Experts' times"], ["blog", "Blog"], ["people", "People"]];
  const PAGE = 60;
  const expertPicker = (value) => h`<select class="select" data-expert aria-label="Expert"><option value="">All experts</option>${A.me.experts.map((e) => h`<option value="${e.slug}" ${e.slug === value ? new Html("selected") : ""}>${nameOf(e.slug, e.name)}</option>`)}</select>`;
  VIEWS.activity = {
    title: () => "Activity",
    load: (me) => rpc("activity", { p_group: me.rest[0] || null, p_expert: me.q.get("expert") || null, p_limit: me.keep.n || PAGE }),
    draw: (list, me) => {
      const g = me.rest[0] || "", ex = me.q.get("expert"), q = ex ? "?expert=" + ex : "";
      let last = "";
      return h`${head("Activity", "Everything that happens on the website, newest first.")}
        <div class="filters">${GROUPS.map(([id, label]) => h`<a class="seg" href="#activity${id && "/" + id}${q}" ${id === g ? new Html('aria-current="true"') : ""}>${label}</a>`)}${expertPicker(ex)}</div>
        <section class="panel">${list.length ? h`<ul class="feed">${list.map((a) => { const k = key(a.at), t = k !== last && h`<li class="day-title" role="presentation">${cap(near(a.at)) || longDay(a.at)}</li>`; last = k; return h`${t}${feedItem(a, true, true)}`; })}</ul>`
          : h`<div class="empty"><strong>Nothing here yet</strong>${g === "times" ? "When an expert opens or removes times, it's listed here." : g === "blog" ? "Articles you publish or change are listed here." : "New activity appears here by itself."}</div>`}</section>
        ${list.length >= (me.keep.n || PAGE) ? h`<button class="btn more-btn" type="button" data-older>Show older</button>` : ""}`;
    },
    wire: (el, list, me) => {
      $("[data-expert]", el).onchange = (e) => A.go("activity" + (me.rest[0] ? "/" + me.rest[0] : "") + (e.target.value ? "?expert=" + e.target.value : ""));
      wireBookings(el);
      const b = $("[data-older]", el), last = list[list.length - 1];
      if (b) b.onclick = async () => {
        b.disabled = true;
        try {
          const more = await rpc("activity", { p_group: me.rest[0] || null, p_expert: me.q.get("expert") || null, p_before: last.at, p_before_id: last.id, p_limit: PAGE });
          if (cur !== me) return;
          me.keep.n = Math.min((me.keep.n || PAGE) + PAGE, 200); me.data = list.concat(more); me.sig = ""; const y = scrollY; paint(); window.scrollTo(0, y);
          if (more.length < PAGE) { const o = $("[data-older]", main); if (o) o.remove(); }
        } catch (err) { toast(explain(err), true); b.disabled = false; }
      };
    }
  };

  /* -------------------------------------------------------------- bookings */
  const known = {};   // bookings already on the page, so their details open at once
  const TABS = [["upcoming", "Upcoming"], ["past", "Past"], ["unpaid", "Not paid"], ["cancelled", "Cancelled"], ["refunds", "To refund"], ["all", "All"]];
  const EMPTY = { upcoming: ["No upcoming sessions", "Bookings appear here as soon as they're paid for."], past: ["No past sessions yet", "Sessions move here once they're over."], unpaid: ["Nobody left without paying", "If someone picks a time and doesn't pay within 10 minutes, it's listed here."], cancelled: ["No cancelled sessions", ""], refunds: ["Nothing to refund", "If someone pays just after their time was taken, it's listed here so you can refund them."], all: ["No bookings yet", ""] };
  VIEWS.bookings = {
    title: () => "Bookings",
    load: (me) => rpc("bookings", { p_view: me.rest[0] || "upcoming", p_expert: me.q.get("expert") || null, p_limit: me.keep.n || 50 }),
    draw: (d, me) => {
      const v = me.rest[0] || "upcoming", ex = me.q.get("expert"), q = ex ? "?expert=" + ex : "", n = d.totals[v];
      return h`${head("Bookings", "Clients are shown as numbers. Their names, contact details and notes are only visible to their expert.")}
        <div class="filters">${TABS.filter(([id]) => id === v || (id !== "refunds" && id !== "cancelled") || d.totals[id]).map(([id, label]) => h`<a class="seg" href="#bookings/${id}${q}" ${id === v ? new Html('aria-current="true"') : ""}>${label} <small>${d.totals[id]}</small></a>`)}${expertPicker(ex)}</div>
        <section class="panel">${d.rows.length ? bookingTable(d.rows) : h`<div class="empty"><strong>${EMPTY[v][0]}</strong>${EMPTY[v][1]}</div>`}</section>
        ${n > d.rows.length ? h`<button class="btn more-btn" type="button" data-more>Show more (${n - d.rows.length} left)</button>` : ""}`;
    },
    wire: (el, d, me) => {
      if (!me.q.get("expert")) badge("bookings", d.totals.refunds);
      d.rows.forEach((b) => { known[b.id] = b; });
      $("[data-expert]", el).onchange = (e) => A.go(`bookings/${me.rest[0] || "upcoming"}${e.target.value ? "?expert=" + e.target.value : ""}`);
      const m = $("[data-more]", el); if (m) m.onclick = () => { m.disabled = true; me.keep.n = Math.min((me.keep.n || 50) + 50, 200); refresh(); if (me.keep.n >= 200) toast("This list shows the latest 200. Pick an expert to see further back."); };
      wireBookings(el);
    }
  };
  const bookingTable = (rows, short) => h`<table class="table"><thead><tr><th>Session</th>${short ? "" : h`<th>Expert</th>`}<th>Client</th><th>Type</th><th class="num">Amount</th><th>Status</th><th>Booked</th></tr></thead><tbody>
    ${rows.map((b) => { const real = /confirmed|completed|no_show/.test(b.status); return h`<tr data-open="${b.id}">
      <td class="${short ? "" : "full"}"><button class="link" type="button" data-booking="${b.id}">${cap(when(b.starts_at))}</button></td>
      ${short ? "" : h`<td class="full"><span class="who">${face(b.expert, b.expert_name)}<span>${nameOf(b.expert, b.expert_name)}</span></span></td>`}
      <td>${client(b.client)}${real && b.visit > 1 ? h`<small>${nth(b.visit)} session</small>` : ""}</td>
      <td class="wide-only">${type(b.mode)}</td><td class="num wide-only">${b.amount ? money(b.amount) : ""}</td>
      <td>${tag(state(b))}</td><td class="wide-only muted">${cap(ago(b.created_at))}</td></tr>`; })}</tbody></table>`;
  function wireBookings(el) {
    $$("[data-booking]", el).forEach((b) => { b.onclick = (e) => { e.stopPropagation(); openBooking(b.dataset.booking); }; });
    $$("tr[data-open]", el).forEach((r) => { r.onclick = () => openBooking(r.dataset.open); });
  }
  async function openBooking(id) {
    closePop();
    let changed = false;
    await dialog("sheet", h`<div data-in>${known[id] ? bookingSheet(known[id]) : h`<div class="sheet-head"><p class="muted">Loading…</p><button class="icon-btn" data-end="" aria-label="Close">${ic("x")}</button></div>`}</div>`, async (d) => {
      const box = $("[data-in]", d);
      const wire = (b) => {
        const r = $("[data-refunded]", d);
        if (r) r.onclick = async () => {
          if (!(await ask("Mark as refunded?", `Do this after you've refunded ${money(b.amount)} in Razorpay. This page doesn't send any money.`, "Yes, it's refunded"))) return;
          r.disabled = true;
          try { const now = await rpc("mark_refunded", { p_booking: id }); changed = true; known[id] = now; toast("Marked as refunded."); fill(); }
          catch (err) { r.disabled = false; toast(explain(err), true); }
        };
      };
      const fill = async () => {
        try { const b = await rpc("booking", { p_booking: id }); if (!b) throw new Error("We couldn't find that booking."); known[id] = b; show(box, bookingSheet(b)); wire(b); }
        catch (err) { if (lost(err)) { A.guard = null; return gate("Your session has ended. Please log in again."); } if (!known[id]) show(box, h`<div class="sheet-head"><p>${explain(err)}</p><button class="icon-btn" data-end="" aria-label="Close">${ic("x")}</button></div>`); }
      };
      if (known[id]) wire(known[id]);
      fill();
    });
    if (changed) refresh();
  }
  function bookingSheet(b) {
    const over = Date.parse(b.ends_at) < Date.now(), real = /confirmed|completed|no_show/.test(b.status), st = state(b);
    const step = (done, words, t) => h`<li class="${done ? "done" : ""}">${words}${t && h`<small>${cap(when(t))}</small>`}</li>`;
    const last = (kind) => ((b.steps || []).filter((s) => s.kind === kind).pop() || {}).at;
    return h`<div class="sheet-head"><div><h2>${cap(when(b.starts_at))}</h2><p>${tag(st)}</p></div><button class="icon-btn" data-end="" aria-label="Close">${ic("x")}</button></div>
      ${b.status === "refund_due" || (b.status === "cancelled" && b.paid === "paid") ? h`<div class="act"><p>${b.status === "refund_due" ? "This was paid for after someone else took the time, so there is no session." : "This session was cancelled after it was paid for."} Refund ${money(b.amount)} in Razorpay (Transactions, Payments), then mark it here.</p>
        ${b.payment_ref && h`<p>Payment ID: <strong>${b.payment_ref}</strong></p>`}<button class="btn" type="button" data-refunded>Mark as refunded</button></div>` : ""}
      <dl class="facts"><div><dt>Expert</dt><dd><a class="link" href="#experts/${b.expert}">${nameOf(b.expert, b.expert_name)}</a></dd></div>
        <div><dt>Client</dt><dd>${client(b.client)}${real ? h`, ${nth(b.visit)} session` : ""}</dd></div>
        <div><dt>Session</dt><dd>${(TYPE[b.mode] || TYPE.video)[0]}, ${clock(b.starts_at)} to ${clock(b.ends_at)}</dd></div>
        <div><dt>Amount</dt><dd>${b.amount ? money(b.amount) : "None"}</dd></div>
        <div><dt>Booking</dt><dd>${b.ref}</dd></div></dl>
      <ol class="steps">
        ${step(true, b.amount ? "Chose the time and went to pay" : "Booked", b.created_at)}
        ${b.paid_at ? step(true, `Paid ${money(b.amount)}`, b.paid_at) : b.status === "pending_payment" ? step(false, `Has until ${clock(b.hold_until)} to pay`) : b.status === "expired" ? step(false, "Didn't pay in time, so the time was opened again", last("booking.unpaid")) : ""}
        ${real ? step(b.expert_emailed, b.expert_emailed ? "Expert told by email" : "Expert not emailed", b.expert_emailed_at) : ""}
        ${real ? step(b.client_emailed, b.client_emailed ? "Confirmation emailed to the client" : "No email to the client. They may not have given one.", b.client_emailed_at) : ""}
        ${real ? step(over || b.status !== "confirmed", b.status === "no_show" ? "Client didn't attend" : over || b.status === "completed" ? "Session finished" : "Session", b.starts_at) : ""}
        ${b.status === "cancelled" || b.status === "refund_due" ? step(true, b.status === "refund_due" || last("booking.refund_due") ? "Time was already taken" : "Cancelled", last("booking.refund_due") || last("booking.cancelled")) : ""}
        ${b.paid === "refunded" ? step(true, "Marked as refunded", last("booking.refunded")) : ""}
      </ol>
      <p class="private">${ic("lock-keyhole")}<span>The client's name, contact details and what they wrote are private. Only their expert can see them.</span></p>`;
  }

  /* -------------------------------------------------------------- messages */
  const ASKS = [["new", "New"], ["contacted", "Contacted"], ["all", "All"]];
  const NO_ASKS = { new: ["No new messages", "When someone sends the Contact form or requests a proposal on the website, it appears here."], contacted: ["Nobody marked as contacted yet", "Open a message and mark it once you've got back to them."], all: ["No messages yet", "When someone sends the Contact form or requests a proposal on the website, it appears here."] };
  const askTag = (p) => tag(p.contacted_at ? ["Contacted", "good"] : ["New", "warn"]);
  VIEWS.messages = {
    title: () => "Messages",
    load: (me) => rpc("messages", { p_view: me.rest[0] || "new", p_limit: me.keep.n || 50 }),
    draw: (d, me) => {
      const v = NO_ASKS[me.rest[0]] ? me.rest[0] : "new", left = d.totals[v] - d.rows.length;
      return h`${head("Messages", "From the Contact page and the \u201cRequest a proposal\u201d forms, newest first.")}
        <div class="filters">${ASKS.map(([id, label]) => h`<a class="seg" href="#messages/${id}" ${id === v ? new Html('aria-current="true"') : ""}>${label} <small>${d.totals[id]}</small></a>`)}</div>
        <section class="panel">${d.rows.length ? h`<ul class="rows">${d.rows.map((p) => h`<li><button class="row" type="button" data-ask="${p.id}"><span class="date"><b>${cap(day(p.at))}</b>${clock(p.at)}</span>
          <span class="grow"><strong>${p.organisation || p.name}</strong><small>${p.kind === "proposal" ? `Proposal request, ${p.org_type}` : "Contact form"}</small><small class="clip">${p.requirement || p.message}</small></span>${askTag(p)}</button></li>`)}</ul>`
          : h`<div class="empty"><strong>${NO_ASKS[v][0]}</strong>${NO_ASKS[v][1]}</div>`}</section>
        ${left > 0 && d.rows.length < 500 ? h`<button class="btn more-btn" type="button" data-more>Show more (${left} left)</button>` : ""}`;
    },
    wire: (el, d, me) => {
      badge("messages", d.totals.new);
      $$("[data-ask]", el).forEach((b) => { b.onclick = () => openAsk(d.rows.find((p) => p.id === +b.dataset.ask)); });
      const m = $("[data-more]", el); if (m) m.onclick = () => { m.disabled = true; me.keep.n = (me.keep.n || 50) + 50; refresh(); };
    }
  };
  async function openAsk(p) {
    const fact = (label, v) => v && h`<div><dt>${label}</dt><dd>${v}</dd></div>`, proposal = p.kind === "proposal";
    const done = await dialog("sheet", h`<div class="sheet-head"><div><h2>${p.organisation || p.name}</h2><p>${askTag(p)}</p></div><button class="icon-btn" data-end="" aria-label="Close">${ic("x")}</button></div>
      <dl class="facts">${fact("Sent with", proposal ? "Request a proposal" : "Contact form")}${fact("Organisation type", p.org_type)}${fact("Name", p.name)}${fact("Designation", p.designation)}
        ${fact("Contact number", h`<a href="tel:${p.phone.replace(/[^+\d]/g, "")}">${p.phone}</a>`)}
        ${fact("Email", h`<a href="mailto:${p.email}?subject=${encodeURIComponent(`Your ${proposal ? "proposal request" : "message"} to Vishakha Foundation`)}">${p.email}</a>`)}
        ${fact("Age", p.age)}${fact("Gender", p.gender)}${fact("Occupation", p.occupation)}${fact("Sent", cap(when(p.at)))}${p.contacted_at ? fact("Marked as contacted", h`${cap(when(p.contacted_at))}${p.contacted_by && `, by ${p.contacted_by}`}`) : ""}</dl>
      <div class="said">${p.requirement ? h`<h3>Requirement</h3><p>${p.requirement}</p>` : ""}${p.message ? h`<h3>Message</h3><p>${p.message}</p>` : ""}</div>
      <div class="sheet-foot"><button class="btn ${p.contacted_at ? "" : "main"}" type="button" data-contacted>${p.contacted_at ? "Move back to New" : "Mark as contacted"}</button></div>`, (d, end) => {
      const b = $("[data-contacted]", d);
      b.onclick = async () => {
        b.disabled = true;
        try { await rpc("message_contacted", { p_id: p.id, p_contacted: !p.contacted_at }); end("yes"); }
        catch (err) { if (lost(err)) { A.guard = null; return gate("Your session has ended. Please log in again."); } b.disabled = false; toast(explain(err), true); }
      };
    });
    if (done) { toast(p.contacted_at ? "Moved back to New." : "Marked as contacted."); refresh(); }
  }

  /* --------------------------------------------------------------- experts */
  const loginState = (e) => (!e.active ? ["Switched off", "bad"] : !e.login ? ["No login yet", "warn"] : !e.last_login ? ["Hasn't logged in yet", "warn"] : [`Logged in ${ago(e.last_login)}`, ""]);
  const lastChange = (c) => (!c ? "Nothing yet" : `${c.kind === "slots.moved" ? "Moved a time" : `${c.kind === "slots.added" ? "Opened" : "Removed"} ${count(c.count || 1, "time")}`} ${ago(c.at)}`);
  VIEWS.experts = {
    title: (me) => (me.rest[0] ? nameOf(me.rest[0]) : "Experts"),
    load: async (me) => {
      const slug = me.rest[0];
      if (!slug) return { list: await rpc("experts") };
      const [list, times, feed, next, past] = await Promise.all([rpc("experts"), rpc("times", { p_days: 14, p_expert: slug }), rpc("activity", { p_group: "times", p_expert: slug, p_limit: 12 }), rpc("bookings", { p_view: "upcoming", p_expert: slug, p_limit: 8 }), rpc("bookings", { p_view: "past", p_expert: slug, p_limit: 5 })]);
      return { list, times, feed, next, past };
    },
    draw: (d, me) => (me.rest[0] ? expertPage(d, me.rest[0]) : expertList(d.list)),
    wire: (el, d) => { if (d.next) d.next.rows.concat(d.past.rows).forEach((b) => { known[b.id] = b; }); wireBookings(el); $$("tr[data-go]", el).forEach((r) => { r.onclick = (e) => { if (!e.target.closest("a")) A.go(r.dataset.go); }; }); }
  };
  function expertList(list) {
    const slugs = list.map((e) => e.slug), rest = Object.keys(PEOPLE).filter((s) => !slugs.includes(s));
    const row = (e) => h`<tr data-open data-go="experts/${e.slug}"><td class="full"><a class="who" href="#experts/${e.slug}">${face(e.slug, e.name)}<span><span class="who-name">${nameOf(e.slug, e.name)}</span><small>${(PEOPLE[e.slug] || {}).role}</small></span></a></td>
      <td data-label="Open times:">${e.open_14d ? h`<b>${e.open_14d}</b>` : h`<span class="muted">None</span>`}</td>
      <td class="nowrap" data-label="Next session:">${e.next_session ? cap(when(e.next_session)) : h`<span class="muted">None booked</span>`}</td>
      <td class="num wide-only">${e.done}</td><td class="wide-only">${lastChange(e.last_change)}</td><td>${tag(loginState(e))}</td></tr>`;
    return h`${head("Experts", `${count(list.filter((e) => e.active).length, "expert")} can take bookings. Open one to see their times, changes and sessions.`)}
      <section class="panel">${list.length ? h`<table class="table"><thead><tr><th>Expert</th><th>Open, next 14 days</th><th>Next session</th><th class="num">Done</th><th>Last change to times</th><th>Login</th></tr></thead><tbody>${list.map(row)}</tbody></table>` : h`<div class="empty">No experts in the database yet.</div>`}</section>
      ${rest.length ? h`<section class="panel"><div class="panel-head"><h2>On the website, but can't be booked yet</h2></div>
        <ul class="rows">${rest.map((s) => h`<li><div class="row">${face(s)}<span class="grow"><strong>${nameOf(s)}</strong><small>${PEOPLE[s].role}</small></span><span class="muted">${PEOPLE[s].fee ? "Needs an email for their login" : "Needs fees and an email"}</span></div></li>`)}</ul></section>` : ""}`;
  }
  const sessions = (title, b, view, none) => h`<section class="panel"><div class="panel-head"><h2>${title}</h2>${b.totals[view] > b.rows.length ? h`<a href="#bookings/${view}?expert=${cur.rest[0]}">See all ${b.totals[view]}</a>` : ""}</div>
    ${b.rows.length ? h`<ul class="rows">${b.rows.map((x) => h`<li><button class="row" type="button" data-booking="${x.id}"><span class="date"><b>${cap(day(x.starts_at))}</b>${clock(x.starts_at)}</span><span class="grow"><strong>${client(x.client)}</strong><small>${(TYPE[x.mode] || TYPE.video)[0]}${x.amount ? `, ${money(x.amount)}` : ""}</small></span>${tag(state(x))}</button></li>`)}</ul>` : h`<div class="empty">${none}</div>`}</section>`;
  function expertPage({ list, times, feed, next, past }, slug) {
    const e = list.find((x) => x.slug === slug), p = PEOPLE[slug] || {};
    if (!e) return h`<a class="back" href="#experts">${ic("arrow-left")}Experts</a><div class="problem">This expert isn't in the database.</div>`;
    const days = {}; times.forEach((t) => { (days[key(t.s)] = days[key(t.s)] || []).push(t); });
    const fact = (label, v) => h`<div><dt>${label}</dt><dd>${v || h`<span class="missing">Missing</span>`}</dd></div>`;
    const login = loginState(e);
    return h`<a class="back" href="#experts">${ic("arrow-left")}Experts</a>
      <div class="head"><div class="xhead">${face(slug, e.name)}<div><h1>${nameOf(slug, e.name)}</h1><p>${p.role}</p>
        <p class="links">${p.name ? h`<a href="/team/${slug}" target="_blank" rel="noopener noreferrer">See their page on the website</a>` : ""}<span class="muted">${login[0]}${e.login && e.last_login && !e.own_password ? ". Still using the first password they were given." : ""}</span></p></div></div>
        <div class="head-side"><span class="fresh">Updated ${clock(Date.now())}</span><button class="icon-btn" data-refresh aria-label="Refresh" title="Refresh">${ic("refresh")}</button></div></div>
      <div class="cols"><div class="stack">
        <section class="panel"><div class="panel-head"><h2>Times, next 14 days</h2><div class="key"><span><i class="sw booked"></i>Booked</span><span><i class="sw open"></i>Open</span></div></div>
          ${times.length ? Object.keys(days).map((k) => h`<div class="dayline"><b>${cap(day(at(k)))}</b><div class="pills">${days[k].map((t) => (t.id ? h`<button class="pill ${look(t)}" type="button" data-booking="${t.id}" title="${client(t.client)}">${clock(t.s)}</button>` : h`<span class="pill ${look(t)}">${clock(t.s)}</span>`))}</div></div>`)
            : h`<div class="empty"><strong>No times in the next 14 days</strong>${e.login ? "They can add some in their portal, under Expert Log In." : "They need a login before they can add times."}</div>`}</section>
        <section class="panel"><div class="panel-head"><h2>Changes to their times</h2>${feed.length >= 12 ? h`<a href="#activity/times?expert=${slug}">See all</a>` : ""}</div>
          ${feed.length ? h`<ul class="feed">${feed.map((a) => feedItem(a, false, true, true))}</ul>` : h`<div class="empty">No changes yet.</div>`}</section></div>
        <div class="stack">${sessions("Upcoming sessions", next, "upcoming", "Nothing booked at the moment.")}${past.totals.past ? sessions("Past sessions", past, "past") : ""}
        <section class="panel"><div class="panel-head"><h2>On their website profile</h2></div><dl class="facts">
          ${fact("Fees", e.fee && `${rupees.format(e.fee)} video${e.voice_fee ? `, ${rupees.format(e.voice_fee)} voice call` : ", no voice calls"}`)}${fact("Photo", p.photo && "Added")}${fact("Languages", p.languages)}${fact("Experience", p.years)}${fact("About them", p.about && "Added")}${fact("Areas they help with", p.expertise && `${p.expertise} listed`)}${p.education === null ? "" : fact("Education", p.education && `${p.education} listed`)}
        </dl></section></div></div>`;
  }

  window.addEventListener("DOMContentLoaded", start);
})();
