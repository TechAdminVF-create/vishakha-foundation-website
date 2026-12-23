/* Turns any HTML into the simple, safe HTML our blog articles use.

   Used in three places, so an article looks the same everywhere and nothing unsafe can get through:
     - the admin page, when text is pasted in (Word, Google Docs, a web page) and when an article is saved;
     - the Word file reader on the admin page;
     - the website (api/blog.js), every time an article is shown, whatever the database holds.

   It never passes HTML through. It reads the text and a few facts about it (paragraph, heading, list, bold, italic,
   link, photo) and writes new HTML from those, so scripts, styles, event handlers and unknown tags cannot survive.

   What comes out: p, h2, h3, ul, ol, li, blockquote, figure (img + figcaption), hr, strong, em, a, br. Nothing else.
   Cleaning clean HTML changes nothing.

     VFClean.clean(html, { blobs: true })   tidy HTML (blobs: also keep photos that are still being uploaded)
     VFClean.write(blocks)                  the same, from a list of blocks (see "blocks" below)
     VFClean.text(html)                     just the words
     VFClean.photos(html)                   the blog photos it uses */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make();
  else root.VFClean = make();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SITE = /^https?:\/\/(?:www\.)?vishakhafoundation\.co\.in(?=[\/?#]|$)/i;
  var PHOTO = /^\/sb\/storage\/v1\/object\/public\/blog\/[A-Za-z0-9\/_.-]+$/;

  /* Tags that start a new block of text. "" = just a break, the text goes in a paragraph. */
  var BLOCKS = { p: "p", h1: "h2", h2: "h2", h3: "h3", h4: "h3", h5: "h3", h6: "h3", blockquote: "q", ul: "ul", ol: "ol", li: "li", figure: "figure", figcaption: "cap" };
  "div section article header footer main aside nav table thead tbody tfoot tr td th caption dl dt dd address form fieldset legend pre center details summary body html menu dir label"
    .split(" ").forEach(function (t) { BLOCKS[t] = ""; });
  var VOID = /^(br|hr|img|input|meta|link|base|area|col|embed|source|track|wbr|param)$/;
  /* Dropped together with everything inside them. */
  var DROP = /^(script|style|title|head|template|noscript|iframe|object|applet|svg|math|canvas|audio|video|select|textarea|button|xml|noembed|noframes|plaintext|xmp|frameset)$/;

  var NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", bdquo: "„",
    hellip: "…", bull: "•", middot: "·", copy: "©", reg: "®", trade: "™", deg: "°", times: "×", divide: "÷", frac12: "½", frac14: "¼", frac34: "¾", laquo: "«", raquo: "»", euro: "€", pound: "£", cent: "¢", sect: "§", para: "¶",
    eacute: "é", egrave: "è", ecirc: "ê", agrave: "à", aacute: "á", acirc: "â", auml: "ä", ouml: "ö", uuml: "ü", ccedil: "ç", ntilde: "ñ", iacute: "í", oacute: "ó", uacute: "ú", szlig: "ß", shy: "", zwj: "\u200d", zwnj: "\u200c",
    larr: "←", rarr: "→", uarr: "↑", darr: "↓", infin: "∞", ne: "≠", le: "≤", ge: "≥", minus: "−", plusmn: "±", check: "✓", hearts: "♥", colon: ":", sol: "/", Tab: "\t", NewLine: "\n", lpar: "(", rpar: ")" };

  function decode(s) {
    return s.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,30}));?/g, function (all, dec, hex, name) {
      if (name) return Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : all;
      var n = dec ? parseInt(dec, 10) : parseInt(hex, 16);
      if (n < 32 && n !== 9 && n !== 10 && n !== 13) return "";
      if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return "\ufffd";
      return String.fromCodePoint(n);
    });
  }
  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function escAttr(s) { return esc(s).replace(/"/g, "&quot;"); }
  /* Control characters, and halves of characters that lost their other half (they break saving). */
  function plainChars(s) {
    return s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufeff\u200b\u2028\u2029\u00ad]/g, "")
      .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(^|[^\ud800-\udbff])[\udc00-\udfff]/g, "$1");
  }

  /* A web address we are willing to link to, or "". */
  function safeUrl(u) {
    u = plainChars(u || "").replace(/[\s\\"<>`{}|^]+/g, "");
    var g = /^https?:\/\/(?:www\.)?google\.[a-z.]+\/url\?(?:[^#]*&)?q=([^&#]+)/i.exec(u);   /* links copied from a Google Doc */
    if (g) { try { u = decodeURIComponent(g[1]).replace(/[\s\\"<>`{}|^]+/g, ""); } catch (e) { return ""; } }
    if (SITE.test(u)) u = u.replace(SITE, "") || "/";
    if (/^[?#]/.test(u)) return "";
    if (/^www\.[a-z0-9-]+\.[a-z]/i.test(u)) u = "https://" + u;
    u = u.replace(/^[a-z]+:/i, function (x) { return x.toLowerCase(); });
    if (/^https?:\/\/[^\/?#]+/i.test(u) || /^mailto:[^@]+@[^@]+$/i.test(u) || /^tel:\+?[0-9()-]{3,20}$/i.test(u) || /^\/(?!\/)/.test(u)) return u.slice(0, 1000);
    return "";
  }
  function safePhoto(u, blobs) {
    u = plainChars(u || "").trim().replace(SITE, "");
    if (PHOTO.test(u) && u.indexOf("..") < 0) return u;
    return blobs && /^blob:https?:\/\/[A-Za-z0-9.:\/_-]+$/.test(u) ? u : "";
  }

  /* ---------------------------------------------------------------- reading */
  /* blocks: a flat list of
       { t: "p" | "h2" | "h3", runs }                  runs: [{ x: text, b: bold, i: italic, a: link } | { br: true }]
       { t: "li", depth: 1.., ol: true/false, runs, list: anything that tells two lists apart, item: ditto for items }
       { t: "q", runs, quote: ditto }
       { t: "fig", src, w, h, alt, cap: runs }
       { t: "hr" } */
  var TOKEN = /<!--[\s\S]*?(?:-->|$)|<!\[[^>]*>|<![^>]*(?:>|$)|<\?[^>]*(?:>|$)|<(\/?)([A-Za-z][A-Za-z0-9:_-]*)((?:"[^"]*"|'[^']*'|[^'">])*)(?:>|$)|[^<]+|</g;
  var ATTR = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  function attrs(s) {
    var out = {}, m;
    ATTR.lastIndex = 0;
    while ((m = ATTR.exec(s))) {
      var k = m[1].toLowerCase();
      if (!Object.prototype.hasOwnProperty.call(out, k)) out[k] = decode(m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4] || "");
    }
    return out;
  }

  function read(html, opts) {
    var blobs = !!(opts && opts.blobs), blocks = [], stack = [], cur = null, uid = 0, m, i;
    html = String(html == null ? "" : html);

    function near(kinds) { for (var j = stack.length - 1; j >= 0; j--) if (kinds.test(stack[j].as)) return stack[j]; return null; }
    function open() {   /* the block that text at this point belongs to */
      if (cur) return cur;
      var li = near(/^(li|mso)$/), cap = near(/^cap$/), q = near(/^q$/), h = near(/^h[23]$/), b;
      if (cap) {
        var last = blocks[blocks.length - 1];
        if (last && last.t === "fig" && last.fig === cap.fig && cap.fig) return (cur = { t: "cap", runs: last.cap });
        b = { t: "p", runs: [] };
      } else if (li) {
        var depth = 0, list = null;
        if (li.as === "mso") { depth = li.depth; list = { ol: li.ol, id: li.list }; }
        else stack.some(function (e) { if (e.as === "ul" || e.as === "ol") { depth++; list = { ol: e.as === "ol", id: e.id }; } return e === li; });
        b = { t: "li", depth: depth || 1, ol: !!(list && list.ol), runs: [], list: list ? list.id : li.id, item: li.id };
      } else if (h) b = { t: h.as, runs: [] };
      else if (q) b = { t: "q", runs: [], quote: q.id };
      else b = { t: "p", runs: [] };
      blocks.push(b);
      return (cur = b);
    }
    function close() { cur = null; }
    function look() {   /* bold, italic and link at this point */
      var f = { b: false, i: false, a: "" };
      stack.forEach(function (e) {
        if (e.b !== undefined) f.b = e.b;
        if (e.i !== undefined) f.i = e.i;
        if (e.a !== undefined) f.a = e.a;
      });
      return f;
    }
    function text(s) {
      s = plainChars(decode(s)).replace(/[\s\u00a0]+/g, " ");
      if (!s || (s === " " && !cur)) return;
      var f = look(), b = open();
      b.runs.push({ x: s, b: f.b && b.t !== "h2" && b.t !== "h3", i: f.i, a: f.a });
    }
    function popTo(k) {   /* close stack[k] and everything opened inside it */
      while (stack.length > k) { var e = stack.pop(); if (e.block) close(); }
    }

    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(html))) {
      if (m[0] === "" ) break;
      if (!m[2]) { if (m[0].charAt(0) !== "<" || m[0] === "<") text(m[0] === "<" ? "&lt;" : m[0]); continue; }
      var name = m[2].toLowerCase(), closing = !!m[1], a, st;

      if (DROP.test(name)) {
        if (closing || /\/\s*$/.test(m[3]) && /^(svg|math|xml)$/.test(name)) continue;
        var end = new RegExp("</" + name + "[^>]*(?:>|$)", "ig");
        end.lastIndex = TOKEN.lastIndex;
        var e2 = end.exec(html);
        TOKEN.lastIndex = e2 ? end.lastIndex : html.length;
        if (!e2) break;
        continue;
      }

      if (closing) {
        for (i = stack.length - 1; i >= 0 && stack[i].name !== name; i--) { /* find what it closes */ }
        if (i >= 0) popTo(i);
        else if (BLOCKS[name] !== undefined) close();
        continue;
      }

      a = attrs(m[3]); st = (a.style || "").toLowerCase();
      if (name === "br") { if (cur) cur.runs.push({ br: true }); continue; }
      if (name === "hr") { close(); blocks.push({ t: "hr" }); continue; }
      if (name === "img") {
        var src = safePhoto(a.src, blobs), fg = near(/^figure$/);
        close();
        if (src) blocks.push({ t: "fig", src: src, w: size(a.width), h: size(a.height), alt: words(a.alt), cap: [], fig: fg ? fg.id : 0 });
        continue;
      }
      if (VOID.test(name)) continue;

      var el = { name: name, as: "", id: ++uid };
      if (/mso-list:\s*ignore/.test(st)) {   /* Word's own bullet or number: note which it is, then skip it */
        var span = skip(html, TOKEN.lastIndex, name), mso = near(/^mso$/);
        if (mso) mso.ol = /^\s*\(?(\d+|[a-z]|[ivxlc]+)[.)]/i.test(plainChars(decode(span.inner.replace(/<[^>]*>/g, ""))));
        TOKEN.lastIndex = span.end;
        continue;
      }
      if (/(?:^|;)\s*(?:display:\s*none|mso-hide:\s*all)/.test(st)) { TOKEN.lastIndex = skip(html, TOKEN.lastIndex, name).end; continue; }

      if (BLOCKS[name] !== undefined) {
        el.as = BLOCKS[name]; el.block = true;
        if (el.as === "p") {   /* a new paragraph ends one that was left open */
          for (i = stack.length - 1; i >= 0 && !/^(li|q|cap|ul|ol|figure)$/.test(stack[i].as); i--) if (stack[i].name === "p") { popTo(i); break; }
          var lvl = /mso-list:[^;]*level(\d)/.exec(st);
          if (lvl) { el.as = "mso"; el.depth = +lvl[1]; el.ol = false; el.list = "mso" + (/lfo\d+/.exec(st) || [""])[0]; }
          else if (/\bmsotitle\b/i.test(a["class"] || "")) el.as = "h2";
        }
        if (el.as === "li") {
          for (i = stack.length - 1; i >= 0 && !/^(ul|ol)$/.test(stack[i].as); i--) if (stack[i].as === "li") { popTo(i); break; }
        }
        if (el.as === "cap") { var f2 = near(/^figure$/); el.fig = f2 ? f2.id : 0; }
        close();
      } else {
        if (name === "b" || name === "strong") el.b = true;
        if (name === "i" || name === "em" || name === "cite") el.i = true;
        if (name === "a") el.a = safeUrl(a.href);
      }
      var w = /(?:^|;)\s*font-weight:\s*([a-z0-9]+)/.exec(st), it = /(?:^|;)\s*font-style:\s*([a-z]+)/.exec(st);
      if (w) el.b = /^(bold|bolder|[6-9]00)$/.test(w[1]);
      if (it) el.i = it[1] !== "normal";
      if (!/\/\s*$/.test(m[3]) || BLOCKS[name] !== undefined || name === "a" || name === "b" || name === "i") stack.push(el);
    }
    return blocks;
  }
  /* The end of the element that starts at `from` (just after its opening tag), counting same-named ones inside it. */
  function skip(html, from, name) {
    var re = new RegExp("<(/?)" + name.replace(/[^a-z0-9]/g, "\\$&") + "(?=[\\s/>])[^>]*>", "ig"), depth = 1, m;
    re.lastIndex = from;
    while ((m = re.exec(html))) {
      depth += m[1] ? -1 : 1;
      if (!depth) return { inner: html.slice(from, m.index), end: re.lastIndex };
    }
    return { inner: html.slice(from), end: html.length };
  }
  function size(v) { return /^\d{1,5}$/.test(v || "") ? +v : 0; }
  function words(s) { return plainChars(s || "").replace(/[\s\u00a0]+/g, " ").trim().slice(0, 300); }

  /* ---------------------------------------------------------------- writing */
  /* Tidy the pieces of text in a block: one space at most, none at the ends or around line breaks. */
  function tidy(runs) {
    var out = [], space = true;   /* space: the last thing written was a space or a break */
    runs.forEach(function (r) {
      if (r.br) {
        trimEnd(out);
        out.push({ br: true }); space = true;
        return;
      }
      var x = plainChars(String(r.x == null ? "" : r.x)).replace(/[\s\u00a0]+/g, " ");
      if (space) x = x.replace(/^ /, "");
      if (!x) return;
      space = / $/.test(x);
      var last = out[out.length - 1], f = { x: x, b: !!r.b, i: !!r.i, a: r.a || "" };
      if (last && !last.br && last.b === f.b && last.i === f.i && last.a === f.a) last.x += x;
      else out.push(f);
    });
    trimEnd(out);
    while (out.length && out[0].br) out.shift();
    while (out.length && out[out.length - 1].br) { out.pop(); trimEnd(out); }
    return out;
  }
  function trimEnd(out) {
    while (out.length && !out[out.length - 1].br) {
      var l = out[out.length - 1];
      l.x = l.x.replace(/ $/, "");
      if (l.x) return;
      out.pop();
    }
  }
  function splitBreaks(runs) {   /* two line breaks in a row start a new paragraph */
    var parts = [[]];
    for (var i = 0; i < runs.length; i++) {
      if (runs[i].br && runs[i + 1] && runs[i + 1].br) {
        while (runs[i + 1] && runs[i + 1].br) i++;
        parts.push([]);
      } else parts[parts.length - 1].push(runs[i]);
    }
    return parts.filter(function (p) { return p.length; });
  }
  function inline(runs) {
    var html = "", a = "", b = false, i = false;
    function shut(toA) { if (i) { html += "</em>"; i = false; } if (b) { html += "</strong>"; b = false; } if (toA && a) { html += "</a>"; a = ""; } }
    runs.forEach(function (r) {
      if (r.br) { html += "<br>"; return; }
      if (r.a !== a) shut(true); else if (r.b !== b) shut(); else if (r.i !== i && i) { html += "</em>"; i = false; }
      if (r.a && !a) { html += '<a href="' + escAttr(r.a) + '"' + (/^https?:/i.test(r.a) ? ' target="_blank" rel="noopener"' : "") + ">"; a = r.a; }
      if (r.b && !b) { html += "<strong>"; b = true; }
      if (r.i && !i) { html += "<em>"; i = true; }
      html += esc(r.x);
    });
    shut(true);
    return html;
  }

  function write(blocks) {
    var out = [], flat = [];
    blocks.forEach(function (b) {
      if (b.t === "hr") { if (flat.length && flat[flat.length - 1].t !== "hr") flat.push(b); return; }
      if (b.t === "fig") { flat.push({ t: "fig", src: b.src, w: b.w, h: b.h, alt: b.alt || "", cap: oneLine(tidy(b.cap || [])) }); return; }
      var runs = tidy(b.runs), prev = flat[flat.length - 1];
      if (!runs.some(function (r) { return !r.br; })) return;
      if (b.t === "li") {
        runs = singleBreaks(runs);
        /* several paragraphs in one list item: keep them in the item, on their own lines */
        if (prev && prev.t === "li" && prev.item === b.item && b.item !== undefined) { prev.runs = prev.runs.concat([{ br: true }], runs); return; }
        flat.push({ t: "li", depth: Math.min(Math.max(b.depth || 1, 1), 4), ol: !!b.ol, runs: runs, list: b.list, item: b.item });
      } else if (b.t === "p" || b.t === "q") {
        splitBreaks(runs).forEach(function (r) { flat.push({ t: b.t, runs: r, quote: b.quote }); });
      } else flat.push({ t: b.t, runs: oneLine(runs.map(function (r) { return r.br ? r : { x: r.x, i: r.i, a: r.a }; })) });   /* headings are bold already */
    });
    while (flat.length && flat[flat.length - 1].t === "hr") flat.pop();

    var lists = [];   /* open lists: { ol, list } */
    function endLists(to) { while (lists.length > to) { out.push("</li></" + (lists.pop().ol ? "ol" : "ul") + ">"); } }
    flat.forEach(function (b, k) {
      var prev = flat[k - 1], next = flat[k + 1];
      if (b.t !== "li") endLists(0);
      if (b.t === "li") {
        var d = Math.min(b.depth, lists.length + 1);
        endLists(d);
        if (lists.length === d && (lists[d - 1].ol !== b.ol || lists[d - 1].list !== b.list)) endLists(d - 1);
        if (lists.length === d) out.push("</li>");
        else { out.push(b.ol ? "<ol>" : "<ul>"); lists.push({ ol: b.ol, list: b.list }); }
        out.push("<li>" + inline(b.runs));
      } else if (b.t === "hr") out.push("<hr>");
      else if (b.t === "fig") {
        out.push('<figure><img src="' + escAttr(b.src) + '"' + (b.w && b.h ? ' width="' + b.w + '" height="' + b.h + '"' : "") + ' alt="' + escAttr(b.alt) + '" loading="lazy">'
          + (b.cap.length ? "<figcaption>" + inline(b.cap) + "</figcaption>" : "") + "</figure>");
      } else if (b.t === "q") {
        if (!prev || prev.t !== "q" || prev.quote !== b.quote) out.push("<blockquote>");
        out.push("<p>" + inline(b.runs) + "</p>");
        if (!next || next.t !== "q" || next.quote !== b.quote) out.push("</blockquote>");
      } else out.push("<" + b.t + ">" + inline(b.runs) + "</" + b.t + ">");
    });
    endLists(0);
    return out.join("");
  }
  function oneLine(runs) { return tidy(runs.map(function (r) { return r.br ? { x: " " } : r; })); }
  function singleBreaks(runs) { return runs.filter(function (r, i) { return !(r.br && runs[i - 1] && runs[i - 1].br); }); }

  function clean(html, opts) { return write(read(html, opts)); }
  function text(html) {
    return read(html, { blobs: true }).map(function (b) {
      return (b.runs || b.cap || []).map(function (r) { return r.br ? " " : r.x; }).join("");
    }).join("\n").replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").trim();
  }
  function photos(html) {
    var seen = {};
    return read(html).filter(function (b) { return b.t === "fig" && !seen[b.src] && (seen[b.src] = 1); }).map(function (b) { return b.src; });
  }

  return { clean: clean, read: read, write: write, text: text, photos: photos, safeUrl: safeUrl, safePhoto: safePhoto, esc: esc, escAttr: escAttr };
});
