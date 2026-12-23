/* Reads a Word file (.docx) in the browser, so an article can start from one. Nothing is sent anywhere.

     VFWord.read(file) -> { title, blocks, pictures: [{ block, blob }], skipped }

   blocks are the ones clean-html.js writes (paragraphs, headings, lists, quotes, photos). A .docx is a zip of XML files:
   word/document.xml has the text, styles.xml says which styles are headings, numbering.xml which lists are numbered. */
window.VFWord = (() => {
  "use strict";
  const LIMIT = 80 * 1024 * 1024;   // more than this unpacked is not an article
  const fail = (m) => { throw new Error(m); };

  /* ------------------------------------------------------------- unzip */
  async function unzip(file) {
    const buf = await file.arrayBuffer(), v = new DataView(buf), bytes = new Uint8Array(buf), list = {};
    let end = -1;
    for (let i = buf.byteLength - 22; i >= 0 && i > buf.byteLength - 66000; i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) fail(bytes[0] === 0xd0 && bytes[1] === 0xcf ? "This is an older Word file (.doc), or it has a password. Open it in Word and use Save As to make a .docx without a password." : "This doesn't look like a Word file. Please choose a .docx file.");
    let at = v.getUint32(end + 16, true); const n = v.getUint16(end + 10, true), dec = new TextDecoder();
    for (let k = 0; k < n && at + 46 <= buf.byteLength && v.getUint32(at, true) === 0x02014b50; k++) {
      const len = v.getUint16(at + 28, true), name = dec.decode(bytes.subarray(at + 46, at + 46 + len));
      list[name] = { how: v.getUint16(at + 10, true), size: v.getUint32(at + 20, true), from: v.getUint32(at + 42, true) };
      at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
    let total = 0;
    const get = async (name) => {
      const f = list[name.replace(/^\//, "")]; if (!f) return null;
      const from = f.from + 30 + v.getUint16(f.from + 26, true) + v.getUint16(f.from + 28, true), data = bytes.subarray(from, from + f.size);
      if (f.how === 0) return data;
      if (f.how !== 8) fail("This Word file is packed in a way we can't read. Open it in Word, save it again, and try once more.");
      const r = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parts = [];
      for (;;) { const { done, value } = await r.read(); if (done) break; total += value.length; if (total > LIMIT) { r.cancel(); fail("This Word file is too large. Please make its pictures smaller first."); } parts.push(value); }
      return new Uint8Array(await new Blob(parts).arrayBuffer());
    };
    const xml = async (name) => { const d = await get(name); return d ? new DOMParser().parseFromString(dec.decode(d), "application/xml") : null; };
    return { get, xml };
  }

  /* --------------------------------------------------------- small helpers */
  const kids = (el, name) => (el ? [...el.children].filter((c) => !name || c.localName === name) : []);
  const kid = (el, name) => kids(el, name)[0] || null;
  const attr = (el, name) => { if (!el) return null; for (const a of el.attributes) if (a.localName === name) return a.value; return null; };
  const val = (el, name) => attr(kid(el, name), "val");
  const on = (el, name) => { const k = kid(el, name); return k ? !/^(0|false|off|none)$/.test(attr(k, "val") || "1") : undefined; };

  async function read(file) {
    if (typeof DecompressionStream === "undefined") fail("This browser can't read Word files. Please update it, or copy the text from Word and paste it here.");
    if (/\.doc$/i.test(file.name)) fail("This is an older Word file (.doc). Open it in Word and use Save As to make a .docx.");
    const zip = await unzip(file), doc = await zip.xml("word/document.xml");
    const body = doc && doc.documentElement && kid(doc.documentElement, "body");
    if (!body) fail("This doesn't look like a Word file. Please choose a .docx file.");
    const [stylesX, numX, relsX] = await Promise.all([zip.xml("word/styles.xml"), zip.xml("word/numbering.xml"), zip.xml("word/_rels/document.xml.rels")]);

    const rels = {}; if (relsX) kids(relsX.documentElement).forEach((r) => { rels[attr(r, "Id")] = { to: attr(r, "Target") || "", out: attr(r, "TargetMode") === "External" }; });
    const styles = {}; if (stylesX) kids(stylesX.documentElement, "style").forEach((s) => {
      styles[attr(s, "styleId")] = { name: (val(s, "name") || "").toLowerCase(), base: val(s, "basedOn"), pPr: kid(s, "pPr"), rPr: kid(s, "rPr") };
    });
    const chain = (id) => { const out = []; for (let k = 0; id && styles[id] && k < 12; k++) { out.push(styles[id]); id = styles[id].base; } return out; };
    const abs = {}, nums = {};
    if (numX) {
      kids(numX.documentElement, "abstractNum").forEach((a) => { const l = abs[attr(a, "abstractNumId")] = {}; kids(a, "lvl").forEach((x) => { l[attr(x, "ilvl")] = val(x, "numFmt"); }); });
      kids(numX.documentElement, "num").forEach((x) => { nums[attr(x, "numId")] = abs[val(x, "abstractNumId")] || {}; });
    }

    const blocks = [], wanted = [], fields = []; let skipped = 0, item = 0, title = "";

    /* The pieces of text in a paragraph (or in a link inside it). */
    function runs(el, out, link, extra) {
      for (const c of el.children) {
        const n = c.localName;
        if (n === "r") run(c, out, link, extra);
        else if (n === "hyperlink") { const r = rels[attr(c, "id")]; runs(c, out, r && r.out ? r.to : link, extra); }
        else if (n === "fldSimple") runs(c, out, hyper(attr(c, "instr")) || link, extra);
        else if (n === "sdt") runs(kid(c, "sdtContent") || c, out, link, extra);
        else if (/^(ins|moveTo|smartTag|customXml|dir|bdo)$/.test(n)) runs(c, out, link, extra);
      }
    }
    const hyper = (s) => ((/HYPERLINK\s+"([^"]+)"/i.exec(s || "") || [])[1] || "");
    function run(r, out, link, extra) {
      const pr = kid(r, "rPr"), look = { b: undefined, i: undefined };
      if (on(pr, "vanish")) return;
      [pr, ...chain(val(pr, "rStyle")).map((s) => s.rPr)].forEach((p) => { if (look.b === undefined) look.b = on(p, "b"); if (look.i === undefined) look.i = on(p, "i"); });
      const say = (x) => {
        const f = fields[fields.length - 1]; if (f && f.code) return;
        out.push({ x, b: look.b === undefined ? extra.b : look.b, i: look.i === undefined ? extra.i : look.i, a: link || (f && f.link) || "" });
      };
      for (const c of r.children) {
        const n = c.localName;
        if (n === "t") say(c.textContent);
        else if (n === "tab" || n === "ptab") say(" ");
        else if (n === "noBreakHyphen") say("-");
        else if (n === "br" || n === "cr") { if (!/^(page|column)$/.test(attr(c, "type") || "")) out.push({ br: true }); }
        else if (n === "fldChar") { const t = attr(c, "fldCharType"); if (t === "begin") fields.push({ code: true, text: "" }); else if (t === "separate" && fields.length) { const f = fields[fields.length - 1]; f.code = false; f.link = hyper(f.text); } else if (t === "end") fields.pop(); }
        else if (n === "instrText" && fields.length) fields[fields.length - 1].text += c.textContent;
        else if (n === "drawing" || n === "pict" || n === "object") picture(c, out);
        else if (n === "AlternateContent") { const pick = kid(c, "Choice") || kid(c, "Fallback"); if (pick) [...pick.children].forEach((x) => { if (/^(drawing|pict)$/.test(x.localName)) picture(x, out); }); }
      }
    }
    function picture(el, out) {
      const blip = [...el.getElementsByTagName("*")].find((x) => x.localName === "blip" || x.localName === "imagedata"); if (!blip) return;
      const r = rels[attr(blip, "embed") || attr(blip, "id")], about = [...el.getElementsByTagName("*")].find((x) => x.localName === "docPr");
      if (!r || r.out) { skipped++; return; }
      const kind = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", bmp: "image/bmp" }[r.to.split(".").pop().toLowerCase()];
      if (!kind) { skipped++; return; }
      const block = { t: "fig", src: "", w: 0, h: 0, alt: (attr(about, "descr") || "").replace(/\s*(Description automatically generated|AI-generated content may be incorrect\.?)\s*/gi, "").trim(), cap: [] };
      out.push({ fig: block }); wanted.push({ block, path: r.to.startsWith("/") ? r.to : "word/" + r.to.replace(/^\.\//, ""), kind });
    }

    function paragraph(p) {
      const pr = kid(p, "pPr"), st = chain(val(pr, "pStyle")), all = [pr, ...st.map((s) => s.pPr)];
      let kind = "p", num = null;
      for (const s of st) {
        const m = /^heading (\d)/.exec(s.name);
        if (m) { kind = +m[1] <= 2 ? "h2" : "h3"; break; }
        if (s.name === "title") { kind = "title"; break; }
        if (s.name === "subtitle") { kind = "h3"; break; }
        if (/quote/.test(s.name)) { kind = "q"; break; }
      }
      if (kind === "p") { const o = all.map((x) => val(x, "outlineLvl")).find((x) => x !== null); if (o !== undefined && +o < 6) kind = +o <= 1 ? "h2" : "h3"; }
      for (const x of all) { const np = kid(x, "numPr"); if (np) { num = { id: val(np, "numId"), lvl: +(val(np, "ilvl") || 0) }; break; } }
      const list = num && num.id && num.id !== "0" && nums[num.id] && kind === "p", extra = { b: undefined, i: undefined };
      st.forEach((s) => { if (extra.b === undefined) extra.b = on(s.rPr, "b"); if (extra.i === undefined && kind !== "q") extra.i = on(s.rPr, "i"); });
      const parts = []; runs(p, parts, "", extra);
      const words = parts.filter((r) => r.x).map((r) => r.x).join("").trim();
      if (!title && words && !blocks.length && (kind === "title" || kind === "h2")) { title = words.replace(/\s+/g, " "); parts.filter((r) => r.fig).forEach((r) => blocks.push(r.fig)); return; }
      if (kind === "title") kind = "h2";
      const deep = +((/^list (?:bullet|number) (\d)$/.exec((st[0] || {}).name || "") || [])[1] || 1);   // the built-in style "List Bullet 2" is a second level
      const start = () => (list ? { t: "li", depth: Math.max(num.lvl + 1, deep), ol: !/^(bullet|none)$/.test(nums[num.id][num.lvl] || "bullet"), list: "w" + num.id, item: ++item, runs: [] } : kind === "q" ? { t: "q", quote: "w", runs: [] } : { t: kind, runs: [] });
      let b = start();
      parts.forEach((r) => { if (r.fig) { if (b.runs.length) blocks.push(b); blocks.push(r.fig); b = start(); } else b.runs.push(r); });
      if (b.runs.length) blocks.push(b);
    }
    /* Articles have no tables: each row becomes a line, "Hours: Effect" or "a, b, c". Rows with photos or lists keep their blocks. */
    function tableRow(tr) {
      const from = blocks.length, ends = [];
      for (const tc of tr.children) if (/^(tc|sdt)$/.test(tc.localName)) { walk(tc.localName === "sdt" ? kid(tc, "sdtContent") || tc : tc); ends.push(blocks.length); }
      const made = blocks.slice(from);
      if (made.length < 2 || made.some((b) => b.t !== "p")) return;
      const line = { t: "p", runs: [] }, sep = ends.filter((e, i) => e > (i ? ends[i - 1] : from)).length === 2 ? ": " : ", ";
      made.forEach((b, i) => { if (i) line.runs.push({ x: ends.includes(from + i) ? sep : " " }); line.runs.push(...b.runs); });
      blocks.splice(from, made.length, line);
    }
    walk(body);
    function walk(el) {
      for (const c of el.children) {
        if (c.localName === "p") paragraph(c);
        else if (c.localName === "tbl") [...c.children].filter((r) => r.localName === "tr").forEach(tableRow);
        else if (/^(tc|sdtContent|customXml|ins)$/.test(c.localName)) walk(c);
        else if (c.localName === "sdt" && !kid(kid(c, "sdtPr"), "docPartObj")) { const s = kid(c, "sdtContent"); if (s) walk(s); }   // docPartObj: a table of contents
      }
    }

    const pictures = [];
    for (const w of wanted) { const d = await zip.get(w.path); if (d) pictures.push({ block: w.block, blob: new Blob([d], { type: w.kind }) }); else skipped++; }
    const left = new Set(pictures.map((p) => p.block));
    return { title, blocks: blocks.filter((b) => b.t !== "fig" || left.has(b)), pictures, skipped };
  }
  return { read };
})();
