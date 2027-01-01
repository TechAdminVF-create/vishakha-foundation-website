/* The HTML of the blog: article cards, the list page and a single article.

   Used by the website (api/blog.js) and by "Preview" on the admin page, so a preview is exactly what visitors get.
   data comes from tools/build_site.py: categories, authors, wording. Clean is clean-html.js.

     var Blog = VFBlog(data, VFClean);
     Blog.list(posts)  Blog.article(post, more)  Blog.missing()  Blog.down()   -> { title, text, body, image, status }
     Blog.head(page, path)                                                     -> the tags for <head> */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make;
  else root.VFBlog = make;
})(typeof self !== "undefined" ? self : this, function (data, Clean) {
  "use strict";
  var esc = Clean.escAttr, MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

  function ic(name) { return '<svg class="icon" aria-hidden="true"><use href="#i-' + String(name).replace(/[^a-z0-9-]/g, "") + '"/></svg>'; }
  function day(iso) {   /* the date in India */
    var t = Date.parse(iso || ""), d = new Date((isNaN(t) ? Date.now() : t) + 330 * 60000);
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }
  function minutes(p) {
    var n = p.words || (Clean.text(p.body || "").match(/\S+/g) || []).length;
    return Math.max(1, Math.round(n / 200)) + " min read";
  }
  function cat(p) { return data.cats[p.category] || data.cats.tips; }
  function author(p) { return data.authors[p.author] || data.authors.team; }
  function face(a) {
    return '<span class="by-avatar' + (a.logo ? " logo" : "") + '">' + (a.photo ? '<img src="' + esc(a.photo) + '" alt="' + (a.logo ? "" : esc(a.name)) + '">' : ic("user")) + "</span>";
  }
  function photo(p) { return p.cover && Clean.safePhoto(p.cover, data.preview); }

  function card(p) {
    var c = cat(p), src = photo(p);
    return '\n      <li class="post-card" data-cat="' + esc(p.category) + '"><a href="/blog/' + esc(p.slug) + '">'
      + '\n        <span class="post-cover ' + (src ? "has-photo" : "cover-" + esc(p.category)) + '">'
      + (src ? '<img src="' + esc(src) + '" alt="" loading="lazy">' : '<span class="cover-icon">' + ic(p.icon || c.icon) + "</span>") + "</span>"
      + '\n        <span class="post-body"><span class="post-cat">' + esc(c.label) + "</span><h3>" + esc(p.title) + '</h3><span class="post-sum">' + esc(p.summary) + "</span>"
      + '\n          <span class="post-meta">' + esc(author(p).name) + " · " + minutes(p) + "</span></span></a></li>";
  }

  function list(posts) {
    var chips = '<button class="cat-chip" type="button" aria-pressed="true" data-filter="all">All</button>' + data.order.map(function (k) {
      return '<button class="cat-chip" type="button" aria-pressed="false" data-filter="' + k + '">' + ic(data.cats[k].icon) + esc(data.cats[k].label) + "</button>";
    }).join("");
    var empties = data.order.map(function (k) {
      return '<p class="blog-empty" data-empty="' + k + '" hidden>' + esc(data.cats[k].empty) + "</p>";
    }).join("");
    return {
      title: "Blog — " + data.name, text: data.lead, status: 200,
      body: data.hero + '\n<section class="section section-page">\n  <div class="container">'
        + (posts.length ? '\n    <div class="cat-chips" role="group" aria-label="Filter articles">' + chips + "</div>"
            + '\n    <ul class="post-grid" data-posts>' + posts.map(card).join("") + "</ul>\n    " + empties
          : '\n    <p class="blog-empty">New articles are coming soon.</p>')
        + "\n  </div>\n</section>"
    };
  }

  /* The article's photo is the background of the top of its page. An expert's own portrait stands beside the title;
     the team's articles keep the small logo under it. */
  function article(p, more) {
    var c = cat(p), a = author(p), src = photo(p), who = a.photo && !a.logo;
    return {
      title: p.title + " — " + data.name, text: p.summary, image: src || "", type: "article", post: p, status: 200,
      body: '\n<section class="article-hero teal-surface' + (src ? " with-photo" : "") + '">'
        + (src ? '\n  <img class="article-bg" src="' + esc(src) + '" alt="' + esc(p.cover_alt || "") + '" fetchpriority="high">'
          : '\n  <span class="glow"></span><span class="glow g2"></span>')
        + '\n  <div class="container article-head' + (who ? " with-face" : "") + '">'
        + '\n    <div class="article-words">'
        + '\n      <p class="crumbs"><a href="/blog">' + ic("arrow-left") + 'Blog</a><span class="post-cat on-dark">' + esc(c.label) + "</span></p>"
        + "\n      <h1>" + esc(p.title) + "</h1>"
        + '\n      <p class="article-sum">' + esc(p.summary) + "</p>"
        + "\n    </div>"
        + '\n    <div class="byline">' + face(a) + "<span><strong>" + esc(a.name) + "</strong>" + (who ? "<small>" + esc(a.role) + "</small>" : "")
        + "<small>" + day(p.published_at) + " · " + minutes(p) + "</small></span></div>"
        + "\n  </div>\n</section>"
        + '\n<section class="section">'
        + '\n  <div class="container article-wrap">'
        + '\n    <article class="prose">' + Clean.clean(p.body, { blobs: data.preview }) + "</article>"
        + '\n    <aside class="article-cta"><div><h2>Want to talk to someone?</h2><p>Book a confidential session with one of our psychologists, by video or voice call.</p></div>'
        + '\n      <a class="btn btn-teal" href="/book">Book a session ' + ic("arrow-right") + "</a></aside>"
        + '\n    <div class="author-box' + (who ? " with-face" : "") + '">' + face(a) + '<div><p class="eyebrow">Written by</p><h2>' + esc(a.name) + "</h2><p>" + esc(a.role) + "</p>"
        + (a.url ? '<p class="author-link"><a href="' + esc(a.url) + '">View profile ' + ic("arrow-right") + "</a></p>" : "") + "</div></div>"
        + "\n  </div>\n</section>"
        + (more && more.length ? '\n<section class="section section-soft">\n  <div class="container">' + data.moreHead + '\n    <ul class="post-grid">' + more.map(card).join("") + "</ul>\n  </div>\n</section>" : "")
    };
  }

  function note(status, title, text) {
    return {
      title: title + " — " + data.name, text: text, status: status, noindex: true,
      body: '\n<section class="article-hero teal-surface">\n  <span class="glow"></span><span class="glow g2"></span>'
        + '\n  <div class="container article-head"><h1>' + esc(title) + '</h1><p class="article-sum">' + esc(text) + "</p>"
        + '\n    <p class="article-back"><a class="btn btn-lime" href="/blog">See all articles</a></p></div>\n</section>'
    };
  }
  function missing() { return note(404, "We couldn't find that article", "It may have been moved or taken down. You can find everything we've written on the blog page."); }
  function down() { return note(503, "This article didn't load", "Something went wrong on our side. Please try again in a minute."); }

  function head(page, path) {
    var img = data.site + (page.image || data.image), p = page.post, tags = [
      "<title>" + esc(page.title) + "</title>",
      '<meta name="description" content="' + esc(page.text) + '">',
      '<meta property="og:title" content="' + esc(p ? p.title : page.title) + '">',
      '<meta property="og:description" content="' + esc(page.text) + '">',
      '<meta property="og:type" content="' + (page.type || "website") + '">',
      '<meta property="og:site_name" content="' + esc(data.name) + '">',
      '<meta property="og:url" content="' + esc(data.site + path) + '">',
      '<meta property="og:image" content="' + esc(img) + '">',
      '<meta name="twitter:card" content="summary_large_image">'
    ];
    if (page.noindex) tags.push('<meta name="robots" content="noindex">');
    else tags.push('<link rel="canonical" href="' + esc(data.site + path) + '">');
    if (p) {
      tags.push('<script type="application/ld+json">' + JSON.stringify({
        "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.summary, image: [img], mainEntityOfPage: data.site + path,
        datePublished: p.published_at || undefined, dateModified: p.updated_at || p.published_at || undefined,
        author: { "@type": author(p).logo ? "Organization" : "Person", name: author(p).name, url: author(p).url ? data.site + author(p).url : undefined },
        publisher: { "@type": "Organization", name: data.name, logo: { "@type": "ImageObject", url: data.site + "/assets/images/brand/icon-192.png" } }
      }).replace(/</g, "\\u003c").replace(/\u2028|\u2029/g, " ") + "</script>");
    }
    return tags.join("\n");
  }

  return { card: card, list: list, article: article, missing: missing, down: down, head: head, day: day, minutes: minutes };
});
