/* The blog part of the admin page: the list of articles and the editor.

   Articles are saved in the database (public.posts) and their photos in Supabase storage, both writable by an admin only.
   Whatever is typed, pasted or read from a Word file goes through clean-html.js, which keeps headings, lists, links,
   quotes and photos and drops everything else. The website cleans it again before showing it (api/blog.js). */
(() => {
  "use strict";
  const A = window.VFA, { $, $$, h, Html, show, make, ic, DATA, DB, VIEWS, toast, dialog, ask, explain, lost, ago, cap, clock, date } = A;
  const Clean = window.VFClean, BLOG = DATA.blog, CFG = window.VF_SB, Blog = window.VFBlog({ ...BLOG, preview: true }, Clean);
  const FOLDER = "/sb/storage/v1/object/public/blog/", MAX_SUMMARY = 320;
  const author = (s) => (BLOG.authors[s] || BLOG.authors.team).name;
  const link = (p) => `/blog/${p.slug}?v=${Date.parse(p.updated_at)}`;   // ?v= shows the newest version straight away

  /* ------------------------------------------------------------ the list */
  VIEWS.blog = {
    title: () => "Blog",
    load: () => DB.select("posts", "select=id,slug,title,summary,category,author,cover,icon,status,published_at,updated_at&order=updated_at.desc&limit=400"),
    draw: (list) => {
      const live = list.filter((p) => p.status === "published").sort((a, b) => b.published_at.localeCompare(a.published_at)), drafts = list.filter((p) => p.status !== "published");
      const row = (p) => h`<li class="post-row"><a class="thumb" href="#blog/${p.id}" tabindex="-1" aria-hidden="true">${p.cover ? h`<img src="${p.cover}" alt="" loading="lazy">` : ic(p.icon || BLOG.cats[p.category].icon)}</a>
        <div><h3><a href="#blog/${p.id}">${p.title}</a></h3><p>${BLOG.cats[p.category].label}, by ${author(p.author)}</p><p>${p.status === "published" ? `Published ${Blog.day(p.published_at)}` : `Changed ${ago(p.updated_at)}`}</p></div>
        <div class="end">${p.status === "published" ? h`<a class="btn small" href="${link(p)}" target="_blank" rel="noopener noreferrer">View</a>` : ""}<a class="btn small" href="#blog/${p.id}">Edit</a></div></li>`;
      return h`${A.head("Blog", list.length ? `${A.count(live.length, "article")} on the website${drafts.length ? `, ${A.count(drafts.length, "draft")}` : ""}.` : "Write the first article, or start from a Word file.", h`<a class="btn main" href="#blog/new">${ic("plus")}New article</a>`)}
        ${drafts.length ? h`<section class="panel"><div class="panel-head"><h2>Drafts</h2></div><ul class="rows">${drafts.map(row)}</ul></section>` : ""}
        <section class="panel"><div class="panel-head"><h2>On the website</h2><a href="/blog" target="_blank" rel="noopener noreferrer">Open the blog page</a></div>
          ${live.length ? h`<ul class="rows">${live.map(row)}</ul>` : h`<div class="empty"><strong>No articles on the website</strong>Publish one and it appears on the blog page within a minute.</div>`}</section>`;
    }
  };

  /* ---------------------------------------------------------- the editor */
  let S = null;   // the article being edited
  const BLANK = { title: "", summary: "", category: "tips", author: "team", slug: "", body: "", cover: null, cover_alt: "", status: "draft" };
  const backupKey = () => "vf_admin_draft_" + (S.id || "new");
  VIEWS.edit = {
    still: true,   // never redrawn by the minute timer: someone is typing
    title: (me, row) => (row && row.id ? row.title : "New article"),
    load: async (me) => {
      if (me.rest[0] === "new") return { ...BLANK };
      const [row] = await DB.select("posts", "select=*&id=eq." + encodeURIComponent(me.rest[0]));
      if (!row) throw new Error("We couldn't find that article. It may have been deleted.");
      return row;
    },
    draw: (p) => h`
      <div class="edit-bar"><a class="back" href="#blog">${ic("arrow-left")}Blog</a><span class="state" role="status" data-state></span>
        <button class="btn" type="button" data-do="preview">Preview</button><button class="btn" type="button" data-do="save"></button><button class="btn main" type="button" data-do="publish">Publish</button></div>
      <div data-notes></div>
      <div class="edit"><div class="sheet-paper">
          <label class="sr" for="p-title">Title</label><textarea class="title-in" id="p-title" rows="1" maxlength="160" placeholder="Title">${p.title}</textarea>
          <div class="tools" role="toolbar" aria-label="Formatting">
            ${tool("h2", "Heading", "Heading")}${tool("h3", "Subheading", "Subheading")}<i></i>${tool("bold", ic("bold"), "Bold")}${tool("italic", ic("italic"), "Italic")}${tool("link", ic("link"), "Link")}<i></i>
            ${tool("ul", ic("list"), "Bulleted list")}${tool("ol", ic("list-ordered"), "Numbered list")}${tool("quote", ic("quote"), "Quote")}<i></i>${tool("photo", h`${ic("image")}Photo`, "Add a photo")}${tool("hr", ic("minus"), "Dividing line")}<i></i>${tool("undo", ic("undo"), "Undo")}${tool("redo", ic("redo"), "Redo")}</div>
          <div class="write" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Article" spellcheck="true" data-hint="Write here, or paste from Word or Google Docs."></div>
          <div class="word-hint" data-word>${ic("file-up")}<p><b>Have it in Word already?</b> Choose the .docx file and its text, headings and photos are filled in here.</p><button class="btn small" type="button" data-do="word">Choose Word file</button></div>
        </div>
        <form class="side-form" novalidate>
          <div><span class="label" id="l-cover">Photo at the top</span><button class="cover" type="button" data-do="cover" aria-labelledby="l-cover"></button><div class="cover-btns" data-cover-btns></div>
            <label class="field" data-alt-field hidden><span>What does the photo show?</span><input class="input" name="cover_alt" maxlength="200" value="${p.cover_alt}"><p class="hint">Read out to people who can't see it.</p></label></div>
          <label class="field"><span>Short summary</span><textarea class="input" name="summary" rows="4" maxlength="${MAX_SUMMARY + 80}">${p.summary}</textarea><p class="hint" data-count></p></label>
          <fieldset class="radios"><legend class="label">Category</legend>${BLOG.order.map((k) => h`<label><input type="radio" name="category" value="${k}" ${k === p.category ? new Html("checked") : ""}>${BLOG.cats[k].label}</label>`)}</fieldset>
          <label class="field"><span>Written by</span><select class="input" name="author">${Object.keys(BLOG.authors).map((k) => h`<option value="${k}" ${k === p.author ? new Html("selected") : ""}>${BLOG.authors[k].name}</option>`)}</select></label>
          <div class="field"><label class="label" for="p-slug">Web address</label><div class="addr"><span>/blog/</span><input id="p-slug" name="slug" maxlength="90" value="${p.slug}" spellcheck="false" autocapitalize="off"></div><p class="hint" data-slug-hint></p></div>
          <div data-actions></div>
        </form></div>
      <input type="file" accept="image/*" multiple hidden data-pick="photo"><input type="file" accept="image/*" hidden data-pick="cover"><input type="file" accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden data-pick="word">`,
    wire: (el, row) => begin(el, row)
  };
  const tool = (id, face, label) => h`<button type="button" data-tool="${id}" title="${label}" aria-label="${label}" ${/^(photo|hr|undo|redo|link)$/.test(id) ? "" : new Html('aria-pressed="false"')}>${face}</button>`;

  function begin(el, row) {
    S = { el, id: row.id || null, row: row.id ? row : null, cover: row.cover || null, ownSlug: !!row.id, dirty: false, busy: new Set(), pics: {}, saving: false };
    const me = S, title = $(".title-in", el), form = $(".side-form", el), write = $(".write", el);
    S.title = title; S.form = form; S.write = write;
    setBody(Clean.clean(row.body));
    title.oninput = () => { title.value = title.value.replace(/\n/g, " "); grow(); if (!S.ownSlug) form.slug.value = slugOf(title.value); touched(); };
    title.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); write.focus(); } };
    form.onsubmit = (e) => e.preventDefault();
    form.oninput = (e) => {
      if (e.target.name === "slug") S.ownSlug = !!e.target.value;
      if (e.target.name === "summary") counter();
      touched();
    };
    form.slug.onchange = () => { form.slug.value = slugOf(form.slug.value) || slugOf(title.value); if (!form.slug.value) S.ownSlug = false; };
    write.oninput = () => { blank(); touched(); };
    write.onpaste = paste;
    write.ondragover = (e) => { if ([...e.dataTransfer.types].includes("Files")) { e.preventDefault(); write.classList.add("drop"); } };
    write.ondragleave = () => write.classList.remove("drop");
    write.ondrop = (e) => { write.classList.remove("drop"); if (e.dataTransfer.files.length) { e.preventDefault(); files([...e.dataTransfer.files]); } };
    write.onclick = (e) => { const fig = e.target.closest("figure"); if (fig) photoBox(fig); };
    write.onkeydown = (e) => {
      const fig = e.target.closest && e.target.closest("figure");
      if (fig && e.key === "Enter") { e.preventDefault(); return photoBox(fig); }
      const k = (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase();
      if (k === "k") { e.preventDefault(); linkBox(); }
    };
    try { document.execCommand("defaultParagraphSeparator", false, "p"); document.execCommand("styleWithCSS", false, false); } catch (e) { /* older browsers */ }
    $$("[data-tool]", el).forEach((b) => { b.onmousedown = (e) => e.preventDefault(); b.onclick = () => TOOLS[b.dataset.tool](); });
    $$("[data-pick]", el).forEach((i) => { i.onchange = () => { const list = [...i.files]; i.value = ""; if (!list.length) return; if (i.dataset.pick === "cover") setCover(list[0]); else if (i.dataset.pick === "word") fromWord(list[0]); else files(list); }; });
    const DO = { preview, save: () => save(S.row && S.row.status === "published" ? "published" : "draft"), publish: () => save("published"), cover: () => pick("cover"), word: () => pick("word") };
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (b && S === me && DO[b.dataset.do]) DO[b.dataset.do](); });
    document.addEventListener("selectionchange", marks);
    window.addEventListener("beforeunload", unload);
    if (window.ResizeObserver) new ResizeObserver(grow).observe(title);
    grow(); counter(); cover(); buttons(); says();
    A.guard = leave;
    offerBackup();
    if (!S.id && matchMedia("(min-width: 861px)").matches) title.focus();
  }
  const pick = (what) => $(`[data-pick=${what}]`, S.el).click();
  function unload(e) { if (S && S.dirty && S.el.isConnected) { e.preventDefault(); e.returnValue = ""; } }
  async function leave() {   // true when it's fine to go
    if (!S || !S.el.isConnected) return true;
    if (S.saving) return false;
    if (S.dirty || S.busy.size) {
      const v = await dialog("box", h`<h2>Leave without saving?</h2><p>Your latest changes to this article haven't been saved.</p><div class="box-btns"><button class="btn danger" data-end="go">Leave</button><button class="btn main" data-end="" autofocus>Keep writing</button></div>`);
      if (v !== "go") return false;
      dropBackup();
    }
    document.removeEventListener("selectionchange", marks); window.removeEventListener("beforeunload", unload);
    S = null;
    return true;
  }

  /* ------------------------------------------------------- what it shows */
  function grow() { if (!S) return; const t = S.title; t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
  const slugOf = (s) => s.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
  function touched() { if (!S) return; S.dirty = true; says(); clearTimeout(S.timer); S.timer = setTimeout(backup, 1200); }
  function says(words) {
    const r = S.row, on = r && r.status === "published";
    $("[data-state]", S.el).textContent = words || (S.busy.size ? "Uploading a photo…" : S.dirty ? "Not saved yet" : on ? `On the website since ${Blog.day(r.published_at)}` : r ? `Draft, saved ${ago(r.updated_at)}` : "New article");
  }
  function buttons() {
    const on = S.row && S.row.status === "published", s = $("[data-do=save]", S.el), p = $("[data-do=publish]", S.el);
    s.textContent = on ? "Save changes" : "Save draft"; s.classList.toggle("main", !!on); p.hidden = !!on;
    $("[data-slug-hint]", S.el).textContent = on ? "Changing this breaks links people have already shared." : "Made from the title. You can shorten it.";
    const box = show($("[data-actions]", S.el), h`<div class="cover-btns">${on ? h`<a class="link" href="${link(S.row)}" target="_blank" rel="noopener noreferrer">View on the website</a><button class="text-btn" type="button" data-off>Take off the website</button>` : ""}${S.id ? h`<button class="text-btn" type="button" data-del>Delete article</button>` : ""}</div>`);
    const off = $("[data-off]", box), del = $("[data-del]", box);
    if (off) off.onclick = async () => { if (await ask("Take this article off the website?", "It becomes a draft that only admins can see. You can publish it again any time.", "Take it off")) save("draft"); };
    if (del) del.onclick = remove;
  }
  function counter() {
    const n = S.form.summary.value.trim().length, c = $("[data-count]", S.el);
    c.classList.toggle("over", n > MAX_SUMMARY);
    c.textContent = n > MAX_SUMMARY ? `${n - MAX_SUMMARY} characters too long.` : n ? `${n} of ${MAX_SUMMARY} characters. Shown on the blog page and when the link is shared.` : "One or two sentences. Shown on the blog page and when the link is shared.";
  }
  function cover() {
    const c = $(".cover", S.el), src = S.coverUrl || S.cover;
    c.classList.toggle("full", !!src);
    show(c, src ? h`<img src="${src}" alt="Photo at the top of the article">` : h`${ic("image")}<span>Choose a photo</span><span class="hint">Optional. It goes behind the title. Wide photos work best.</span>`);
    show($("[data-cover-btns]", S.el), src ? h`<button class="text-btn" type="button" data-do="cover">Change</button><button class="text-btn" type="button" data-cover-off>Remove</button>` : "");
    const off = $("[data-cover-off]", S.el); if (off) off.onclick = () => { S.cover = null; S.coverUrl = null; S.form.cover_alt.value = ""; cover(); touched(); };
    $("[data-alt-field]", S.el).hidden = !src;
  }
  function blank() {
    const none = !S.write.textContent.trim() && !$("figure, li, hr", S.write);
    S.write.classList.toggle("blank", none); $("[data-word]", S.el).hidden = !none;
  }
  function setBody(html) {
    S.write.innerHTML = html || "<p><br></p>"; dress(); blank();
  }
  function dress() {   // photos in the editor are clicked, not typed in; there's always a line to type on after one
    $$("figure", S.write).forEach((x) => { x.contentEditable = "false"; x.tabIndex = 0; x.setAttribute("role", "button"); x.setAttribute("aria-label", "Photo. Press Enter to describe, caption or remove it."); });
    const last = S.write.lastElementChild; if (!last || /^(FIGURE|HR)$/.test(last.tagName)) S.write.append(make(h`<p><br></p>`));
  }

  /* ------------------------------------------------------------- toolbar */
  const run = (cmd, v) => { S.write.focus(); document.execCommand(cmd, false, v); blank(); touched(); marks(); };
  function inside(tag) {   // the element of that kind around the cursor
    const s = getSelection(); let n = s.rangeCount && s.anchorNode;
    while (n && n !== S.write) { if (n.nodeType === 1 && tag.includes(n.tagName)) return n; n = n.parentNode; }
    return null;
  }
  const inEditor = () => { const s = getSelection(); return s.rangeCount && S.write.contains(s.anchorNode); };
  const block = (tag) => run("formatBlock", inside([tag.toUpperCase()]) ? "p" : tag);
  const TOOLS = {
    h2: () => block("h2"), h3: () => block("h3"), bold: () => run("bold"), italic: () => run("italic"), ul: () => run("insertUnorderedList"), ol: () => run("insertOrderedList"),
    hr: () => { run("insertHorizontalRule"); dress(); }, undo: () => run("undo"), redo: () => run("redo"), photo: () => { S.spot = here(); pick("photo"); }, link: () => linkBox(),
    quote: () => {
      const q = inside(["BLOCKQUOTE"]);
      if (!q) return run("formatBlock", "blockquote");
      const s = getSelection(), r = s.getRangeAt(0).cloneRange();
      const parts = [...q.childNodes].some((n) => n.nodeType === 1 && /^(P|UL|OL)$/.test(n.tagName)) ? [...q.childNodes] : [Object.assign(document.createElement("p"), {})];
      if (parts.length === 1 && !parts[0].parentNode) parts[0].append(...q.childNodes);
      q.replaceWith(...parts); try { s.removeAllRanges(); s.addRange(r); } catch (e) { /* the spot is gone */ }
      touched(); marks();
    }
  };
  function marks() {
    if (!S || !S.el.isConnected || !inEditor()) return;
    const is = { h2: !!inside(["H2"]), h3: !!inside(["H3"]), quote: !!inside(["BLOCKQUOTE"]), ul: false, ol: false, bold: document.queryCommandState("bold") && !inside(["H2", "H3"]), italic: document.queryCommandState("italic") && !inside(["BLOCKQUOTE"]) };
    const l = inside(["UL", "OL"]); if (l) is[l.tagName.toLowerCase()] = true;
    $$("[data-tool][aria-pressed]", S.el).forEach((b) => b.setAttribute("aria-pressed", !!is[b.dataset.tool]));
  }
  /* The top-level block the cursor is in, so a photo can go after it. */
  function here() { if (!inEditor()) return null; let n = getSelection().anchorNode; while (n && n.parentNode !== S.write) n = n.parentNode; return n && n.nodeType === 1 ? n : null; }

  async function linkBox() {
    if (!inEditor()) S.write.focus();
    const s = getSelection(), r = s.rangeCount && s.getRangeAt(0).cloneRange(), old = inside(["A"]);
    let url = "";
    const v = await dialog("box", h`<form novalidate><h2>${old ? "Change link" : "Add a link"}</h2><label class="field"><span>Web address, email or page on our site</span><input class="input" name="url" placeholder="https://" value="${old ? old.getAttribute("href") : ""}" autofocus autocapitalize="off" spellcheck="false"></label>
      <div class="problem" role="alert" hidden></div><div class="box-btns">${old ? h`<button class="btn" type="button" data-end="off">Remove link</button>` : ""}<button class="btn" type="button" data-end="">Cancel</button><button class="btn main">${old ? "Save" : "Add link"}</button></div></form>`, (d, end) => {
      const f = $("form", d);
      f.onsubmit = (e) => {
        e.preventDefault(); let u = f.url.value.trim();
        if (/^[^\s@:/]+@[^\s@]+\.[a-z]+$/i.test(u)) u = "mailto:" + u; else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(u)) u = "https://" + u;
        url = Clean.safeUrl(u);
        if (!url) { const b = $(".problem", d); b.textContent = "That doesn't look like a web address. It should start with https:// or be a page like /book."; b.hidden = false; return f.url.focus(); }
        end("ok");
      };
    });
    if (!v || !S) return;
    if (r) { S.write.focus(); s.removeAllRanges(); s.addRange(r); }
    if (old) { if (v === "off") old.replaceWith(...old.childNodes); else old.setAttribute("href", url); touched(); }
    else if (r && r.collapsed) run("insertHTML", `<a href="${Clean.escAttr(url)}">${Clean.esc(url.replace(/^(https?:\/\/|mailto:)/, ""))}</a>`);
    else run("createLink", url);
  }

  /* ------------------------------------------------------------- pasting */
  function paste(e) {
    const c = e.clipboardData, html = c.getData("text/html"), text = c.getData("text/plain"), pics = [...c.files].filter((x) => /^image\//.test(x.type));
    e.preventDefault();
    if (pics.length && !text.trim()) { S.spot = here(); return files(pics); }
    let out;
    if (html) out = Clean.clean(new DOMParser().parseFromString(html, "text/html").body.innerHTML);
    else out = text.split(/\n\s*\n/).map((p) => `<p>${Clean.esc(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
    if (!Clean.text(out).trim()) return;
    const one = /^<p>((?:(?!<p>|<\/p>).)*)<\/p>$/s.exec(out);   // a few words go into the line they're pasted in
    const lost = html && /<img\b/i.test(html) && !/<figure/.test(out);
    run("insertHTML", one ? one[1] : out);
    $$("figure", S.write).length && dress();
    if (lost) toast("The text was pasted. Photos don't come along when pasting: add them with the Photo button, or choose the Word file.");
  }
  function files(list) {
    const doc = list.find((x) => /\.docx?$/i.test(x.name)); if (doc) return fromWord(doc);
    const pics = list.filter((x) => /^image\//.test(x.type) || /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(x.name));
    if (!pics.length) return toast("Only photos and Word files (.docx) can be added here.", true);
    pics.forEach(addPhoto);
  }

  /* -------------------------------------------------------------- photos */
  /* Phone photos are 5 MB or more. Make them the size a web page needs, the right way up. */
  async function shrink(blob, most, type, quality) {
    let pic;
    try { pic = await createImageBitmap(blob, { imageOrientation: "from-image" }); }
    catch (e) { throw new Error(/heic|heif/i.test(blob.type + (blob.name || "")) ? "iPhone HEIC photos can't be read here. Please save it as JPG first, or send it to yourself on WhatsApp and use that copy." : "That photo couldn't be read. Please use a JPG or PNG."); }
    const k = Math.min(1, most / Math.max(pic.width, pic.height)), w = Math.max(1, Math.round(pic.width * k)), hgt = Math.max(1, Math.round(pic.height * k)), c = document.createElement("canvas");
    c.width = w; c.height = hgt;
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, hgt); x.imageSmoothingQuality = "high"; x.drawImage(pic, 0, 0, w, hgt); pic.close();
    const save = (t, q) => new Promise((ok) => c.toBlob(ok, t, q));
    let out = await save(type, quality);
    if (!out || out.type !== type) out = await save("image/jpeg", quality);   // Safari can't write WebP
    for (let q = quality - 0.12; out.size > 450000 && q > 0.4; q -= 0.12) out = await save(out.type, q);
    return { blob: out, w, h: hgt };
  }
  async function upload(blob, name) {
    const s = await DB.session(); if (!s) throw Object.assign(new Error("Your session has ended. Please log in again."), { status: 401 });
    const now = new Date(), ext = { "image/webp": "webp", "image/png": "png" }[blob.type] || "jpg", id = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const path = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${id}-${slugOf((name || "photo").replace(/\.\w+$/, "")).slice(0, 40) || "photo"}.${ext}`;
    let res;
    try { res = await fetch(`${CFG.url}/storage/v1/object/blog/${path}`, { method: "POST", headers: { apikey: CFG.key, Authorization: "Bearer " + s.access_token, "Content-Type": blob.type, "Cache-Control": "max-age=31536000" }, body: blob }); }
    catch (e) { throw new Error("We couldn't reach the server. Please check your internet connection and try again."); }
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(/bucket/i.test(b.message || "") ? "Photo storage isn't set up yet. Run admin-setup.sql in Supabase again." : "The photo couldn't be uploaded. Please try again."); }
    return FOLDER + path;
  }
  function busy(job) { const mine = S; mine.busy.add(job); says(); job.finally(() => { mine.busy.delete(job); if (S === mine) says(); }).catch(() => {}); return job; }

  async function addPhoto(file) {
    const mine = S, after = S.spot && S.spot.isConnected ? S.spot : here();
    let small; try { small = await shrink(file, 1600, "image/webp", 0.82); } catch (e) { return toast(e.message, true); }
    if (S !== mine) return;
    const url = URL.createObjectURL(small.blob), fig = make(h`<figure><img src="${url}" width="${small.w}" height="${small.h}" alt=""></figure>`);
    if (after && after.isConnected) { if (!after.textContent.trim() && !$("img", after) && after.tagName === "P") after.replaceWith(fig); else after.after(fig); }
    else if (S.write.classList.contains("blank")) S.write.replaceChildren(fig); else S.write.append(fig);
    S.spot = fig; dress(); blank(); touched();
    send(fig, small.blob, file.name);
  }
  function send(fig, blob, name) {
    const mine = S; fig.setAttribute("data-busy", "");
    busy(upload(blob, name)).then((path) => { const i = $("img", fig); i.src = path; fig.removeAttribute("data-busy"); if (S === mine) touched(); },
      (err) => { fig.remove(); if (S === mine) { dress(); blank(); toast(err.message, true); } });
  }
  async function setCover(file) {
    const mine = S;
    try {
      const small = await shrink(file, 1600, "image/jpeg", 0.84);   // JPEG, because WhatsApp previews don't always show WebP
      if (S !== mine) return;
      S.coverUrl = URL.createObjectURL(small.blob); cover(); touched();
      const url = S.coverUrl, path = await busy(upload(small.blob, file.name));
      if (S === mine && S.coverUrl === url) { S.cover = path; S.coverUrl = null; cover(); touched(); }
    } catch (err) { if (S === mine) { S.coverUrl = null; cover(); toast(err.message, true); } }
  }
  async function photoBox(fig) {
    if (fig.hasAttribute("data-busy")) return;
    fig.classList.add("on");
    const img = $("img", fig), cap0 = $("figcaption", fig); let alt = img.getAttribute("alt") || "", text = cap0 ? cap0.textContent : "";
    const v = await dialog("box", h`<form novalidate><h2>Photo</h2><label class="field"><span>Caption (optional)</span><input class="input" name="cap" maxlength="250" value="${text}" autofocus></label>
      <label class="field"><span>What does it show?</span><input class="input" name="alt" maxlength="250" value="${alt}"><p class="hint">Read out to people who can't see it. Not shown on the page.</p></label>
      <div class="box-btns"><button class="btn danger" type="button" data-end="off">Remove photo</button><button class="btn main">Done</button></div></form>`, (d, end) => { const f = $("form", d); f.onsubmit = (e) => { e.preventDefault(); alt = f.alt.value.trim(); text = f.cap.value.trim(); end("ok"); }; });
    fig.classList.remove("on"); if (!v || !S) return;
    if (v === "off") fig.remove();
    else { img.setAttribute("alt", alt); if (text !== (cap0 ? cap0.textContent : "")) { if (cap0) cap0.remove(); if (text) fig.append(make(h`<figcaption>${text}</figcaption>`)); } }
    dress(); blank(); touched();
  }

  /* ----------------------------------------------------------- Word file */
  async function fromWord(file) {
    const mine = S;
    if (!S.write.classList.contains("blank") && !(await ask("Replace what's written here?", `The text and photos from “${file.name}” will take the place of this article's text.`, "Replace"))) return;
    says("Reading the Word file…");
    try {
      const w = await window.VFWord.read(file), blobs = {};
      let missed = w.skipped;
      for (const p of w.pictures) {
        try { const s = await shrink(p.blob, 1600, "image/webp", 0.82); if (s.w < 40 || s.h < 40) { p.block.src = ""; continue; } p.block.src = URL.createObjectURL(s.blob); p.block.w = s.w; p.block.h = s.h; blobs[p.block.src] = s.blob; }
        catch (e) { p.block.src = ""; missed++; }
      }
      if (S !== mine) return;
      const blocks = w.blocks.filter((b) => b.t !== "fig" || b.src);
      if (!blocks.length) throw new Error("There's no text in that Word file.");
      setBody(Clean.write(blocks));
      $$("figure", S.write).forEach((fig) => { const src = $("img", fig).getAttribute("src"); if (blobs[src]) send(fig, blobs[src], file.name); });
      if (!S.title.value.trim()) { S.title.value = (w.title || file.name.replace(/\.docx?$/i, "").replace(/[_-]+/g, " ")).trim().slice(0, 160); S.title.oninput(); }
      touched();
      toast(missed ? `The Word file is in. ${A.count(missed, "picture")} couldn't be read, so please add ${missed === 1 ? "it" : "them"} with the Photo button.` : "The Word file is in. Have a look through, then add a summary.");
    } catch (err) { toast(err.message || "That Word file couldn't be read.", true); }
    if (S === mine) says();
  }

  /* ------------------------------------------------------ saving */
  function values() {
    const f = S.form;
    return { title: S.title.value.trim().replace(/\s+/g, " "), summary: f.summary.value.trim().replace(/\s+/g, " "), category: (f.querySelector("[name=category]:checked") || {}).value || "tips", author: f.author.value, slug: slugOf(f.slug.value) || slugOf(S.title.value), body: Clean.clean(S.write.innerHTML), cover: S.cover, cover_alt: S.cover ? f.cover_alt.value.trim() : "" };
  }
  function wrong(items) {
    const box = $("[data-notes]", S.el);
    show(box, items.length ? h`<div class="problem" role="alert">${items.length === 1 ? items[0][0] : h`Before publishing: ${items.map((x, i) => h`${i ? " " : ""}${x[0]}`)}`}</div>` : "");
    if (items.length) { box.scrollIntoView({ block: "nearest" }); window.scrollTo({ top: 0 }); items[0][1].focus({ preventScroll: true }); }
    return items.length > 0;
  }
  async function save(status) {
    if (!S || S.saving) return;
    const mine = S, was = S.row && S.row.status; S.saving = true;
    const all = $$(".edit-bar .btn", S.el); all.forEach((b) => { b.disabled = true; });
    const done = () => { mine.saving = false; all.forEach((b) => { b.disabled = false; }); if (S === mine) says(); };
    if (S.busy.size) { says("Waiting for the photos…"); await Promise.allSettled([...S.busy]); if (S !== mine) return; }
    const v = { ...values(), status }, issues = [];
    if (v.title.length < 3) issues.push(["Give the article a title.", S.title]);
    if (v.summary.length > MAX_SUMMARY) issues.push([`Shorten the summary to ${MAX_SUMMARY} characters.`, S.form.summary]);
    if (v.title.length >= 3 && v.slug.length < 3) issues.push(["Write a web address using English letters, such as exam-stress-tips.", S.form.slug]);
    if (status === "published") {
      if (v.summary.length < 10) issues.push(["Add a short summary.", S.form.summary]);
      if (Clean.text(v.body).length < 50) issues.push(["Write the article.", S.write]);
    }
    if (v.body.length > 290000) issues.push(["This article is too long to save. Please split it in two.", S.write]);
    if (wrong(issues)) return done();
    says(status === "published" && was !== "published" ? "Publishing…" : "Saving…");
    try {
      let row = null;
      for (let n = 1; !row; n++) {
        const base = v.slug, send = { ...v, slug: n > 1 ? `${base.slice(0, 84)}-${n}` : base };
        try {
          if (S.id) {
            [row] = await DB.update("posts", `id=eq.${S.id}&updated_at=eq.${encodeURIComponent(S.row.updated_at)}`, send);
            if (!row) {
              const [now] = await DB.select("posts", `select=*&id=eq.${S.id}`);
              if (!now) { S.id = null; S.row = null; continue; }   // deleted meanwhile: save it as a new article
              if (!(await ask("Someone else changed this article", `It was changed ${ago(now.updated_at)}, after you opened it. Saving now replaces that version with yours.`, "Save mine", true))) return done();
              S.row = now; n--; continue;
            }
          } else [row] = await DB.insert("posts", send);
        } catch (err) {
          if (err.code === "23505" && !mine.ownSlug && n < 20) continue;   // the address is taken: add a number
          if (err.code === "23505") { wrong([["Another article already uses this web address. Please choose a different one.", S.form.slug]]); return done(); }
          throw err;
        }
      }
      if (S !== mine) return;
      const fresh = !S.id || S.id !== row.id; dropBackup();
      S.id = row.id; S.row = row; S.dirty = false; S.ownSlug = true; S.form.slug.value = row.slug;
      if (fresh) A.moved("blog/" + row.id);
      wrong([]); buttons(); done();
      if (status === "published") toast(h`${was === "published" ? "Saved. The website shows it within a minute." : "Published."} <a href="${link(row)}" target="_blank" rel="noopener noreferrer">View it</a>`);
      else toast(was === "published" ? "Taken off the website. It's a draft now." : "Draft saved.");
    } catch (err) {
      done();
      if (lost(err)) { backup(); toast("You've been logged out. Your changes are kept on this device: log in again to carry on.", true); S = null; A.guard = null; return A.refresh(); }
      toast(explain(err), true);
    }
  }
  async function remove() {
    const mine = S;
    if (!(await ask("Delete this article?", `“${S.row.title}” will be gone for good${S.row.status === "published" ? ", and its page on the website will stop working" : ""}.`, "Delete", true))) return;
    try {
      await DB.remove("posts", "id=eq." + S.id);
      const pics = [...new Set([S.row.cover, ...Clean.photos(S.row.body)].filter(Boolean))].map((x) => x.replace(FOLDER, ""));
      if (pics.length) DB.session().then((s) => s && fetch(`${CFG.url}/storage/v1/object/blog`, { method: "DELETE", headers: { apikey: CFG.key, Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: pics }) })).catch(() => { /* the photos stay; nothing links to them */ });
      if (S === mine) { S.dirty = false; S.busy.clear(); dropBackup(); }
      toast("Article deleted."); A.go("blog");
    } catch (err) { toast(explain(err), true); }
  }

  /* --------------------------- unsaved words, kept on this device */
  function backup() {
    if (!S || !S.dirty) return;
    try { localStorage.setItem(backupKey(), JSON.stringify({ at: Date.now(), v: values() })); } catch (e) { /* full or blocked */ }
  }
  function dropBackup() { clearTimeout(S.timer); try { localStorage.removeItem(backupKey()); } catch (e) { /* blocked */ } }
  function offerBackup() {
    let b = null; try { b = JSON.parse(localStorage.getItem(backupKey())); } catch (e) { /* nothing kept */ }
    if (!b || !b.v || (!b.v.title && !Clean.text(b.v.body)) || (S.row && b.at < Date.parse(S.row.updated_at))) return;
    const box = show($("[data-notes]", S.el), h`<div class="notice"><p>There are changes from ${ago(b.at)} that weren't saved.</p><button class="btn small main" type="button" data-back>Bring them back</button><button class="btn small" type="button" data-bin>Throw away</button></div>`);
    $("[data-bin]", box).onclick = () => { try { localStorage.removeItem(backupKey()); } catch (e) { /* blocked */ } show(box, ""); };
    $("[data-back]", box).onclick = () => {
      const f = S.form, v = b.v; S.title.value = v.title; f.summary.value = v.summary; f.author.value = v.author; f.slug.value = v.slug; f.cover_alt.value = v.cover_alt; S.ownSlug = !!S.id || (!!v.slug && v.slug !== slugOf(v.title));
      const c = f.querySelector(`[name=category][value=${v.category}]`); if (c) c.checked = true;
      S.cover = Clean.safePhoto(v.cover) || null; setBody(Clean.clean(v.body)); cover(); counter(); grow(); touched(); show(box, "");
    };
  }

  /* ------------------------------------------------------------- preview */
  function preview() {
    const v = values(), p = { ...v, title: v.title || "Title", cover: S.coverUrl || S.cover, body: Clean.clean(S.write.innerHTML, { blobs: true }), published_at: (S.row && S.row.published_at) || new Date().toISOString() };
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    const doc = `<!DOCTYPE html><html lang="en"${dark ? ' data-theme="dark"' : ""}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base target="_blank">${DATA.css.map((x) => `<link rel="stylesheet" href="${x}">`).join("")}</head><body>${document.getElementById("sprite").outerHTML}<main>${Blog.article(p, []).body}</main></body></html>`;
    dialog("preview", h`<div class="preview-bar"><h2>Preview</h2><button class="seg" type="button" data-w="" aria-pressed="true">Computer</button><button class="seg" type="button" data-w="phone" aria-pressed="false">Phone</button><button class="icon-btn" type="button" data-end="" aria-label="Close preview">${ic("x")}</button></div><div class="preview-stage"><iframe title="How the article will look" sandbox="allow-same-origin"></iframe></div>`, (d) => {
      $("iframe", d).srcdoc = doc;
      $$("[data-w]", d).forEach((b) => { b.onclick = () => { d.classList.toggle("phone", !!b.dataset.w); $$("[data-w]", d).forEach((x) => x.setAttribute("aria-pressed", x === b)); }; });
    });
  }
})();
