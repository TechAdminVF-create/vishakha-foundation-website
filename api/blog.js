/* The blog pages: /blog and /blog/<article> (vercel.json sends both here).

   Articles are written on the admin page and kept in the database. This function reads the published ones and builds the
   page on the server, so search engines and WhatsApp or LinkedIn previews see the title, summary and photo.
   Pages are kept for half a minute at Vercel's edge, so a busy day doesn't mean a busy database.

   The page around the article (header, footer, styles) comes from tools/build_site.py through _blog-data.js.
   If the database can't be reached, the starter articles built into the site are shown instead. */
"use strict";
const data = require("./_blog-data.js");
const Clean = require("../tools/shared/clean-html.js");
const Blog = require("../tools/shared/blog-render.js")(data, Clean);

const CARD = "slug,title,summary,category,author,cover,icon,words,published_at";

async function read(query) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 6000);
  try {
    const res = await fetch(`${data.db.url}/rest/v1/posts?${query}`, {
      headers: { apikey: data.db.key, Accept: "application/json" }, signal: stop.signal
    });
    if (!res.ok) throw new Error(`database answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405; res.setHeader("Allow", "GET, HEAD"); return res.end();
  }
  const url = new URL(req.url, "http://localhost");
  let slug = url.searchParams.get("slug") || (req.query && req.query.slug) || (/^\/blog\/([^\/?#]+)/.exec(url.pathname) || [])[1] || "";
  slug = String(slug).toLowerCase();

  let page, path = "/blog", keep = "public, max-age=0, s-maxage=30, stale-while-revalidate=60";
  try {
    if (!slug) {
      page = Blog.list(await read(`select=${CARD}&status=eq.published&order=published_at.desc&limit=120`));
    } else if (!/^[a-z0-9-]{3,90}$/.test(slug)) {
      page = Blog.missing();
    } else {
      const [[post], latest] = await Promise.all([
        read(`select=${CARD},cover_alt,body,updated_at&status=eq.published&slug=eq.${slug}&limit=1`),
        read(`select=${CARD}&status=eq.published&order=published_at.desc&limit=4`)
      ]);
      page = post ? Blog.article(post, latest.filter((p) => p.slug !== slug).slice(0, 3)) : Blog.missing();
    }
  } catch (err) {
    console.error("blog:", err && err.message);
    const built = data.posts, post = built.find((p) => p.slug === slug);
    page = !slug ? Blog.list(built) : post ? Blog.article(post, built.filter((p) => p !== post)) : Blog.down();
    keep = "public, max-age=0, s-maxage=5";
  }
  if (page.status === 200 && slug) path += "/" + slug;
  if (page.status === 404) keep = "public, max-age=0, s-maxage=5";
  if (page.status === 503) { keep = "no-store"; res.setHeader("Retry-After", "60"); }

  const html = data.page.replace("%%HEAD%%", () => Blog.head(page, path)).replace("%%BODY%%", () => page.body);
  res.statusCode = page.status;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", keep);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.end(req.method === "HEAD" ? undefined : html);
};
