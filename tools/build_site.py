"""Generates every HTML page of the Vishakha Foundation static site.

    python3 tools/build_site.py          # writes into ./site

Shared pieces (header, footer, CTA band, icon sprite) live here once, so a
change to e.g. the navigation is made in one place. Copy lives in content.py.
"""
import datetime, hashlib, html, json, os, pathlib, re, shutil
import markdown
from content import *  # noqa: F401,F403

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "site"
SPRITE = (pathlib.Path(__file__).parent / "icons_sprite.svg").read_text()
E = {e["slug"]: e for e in EXPERTS}
esc = html.escape


def ic(name, cls="icon"):
    return f'<svg class="{cls}" aria-hidden="true"><use href="#i-{name}"/></svg>'


def photo(e):
    return f"/assets/images/team/{e['slug']}.jpg" if e.get("photo") else None


def avatar(e, cls="avatar"):
    p = photo(e)
    inner = f'<img src="{p}" alt="{esc(e["name"])}, {esc(e["role"])}" loading="lazy">' if p else ic("user")
    return f'<span class="{cls}">{inner}</span>'


def inr(n):
    """Rupees with Indian digit grouping: 2000 -> ₹2,000, 150000 -> ₹1,50,000."""
    digits = str(int(n))
    head, tail = digits[:-3], digits[-3:]
    return "₹" + (re.sub(r"(\d)(?=(\d\d)+$)", r"\1,", head) + "," if head else "") + tail


def modes_of(e):
    """Session types the expert offers: video always; voice when they have a voice call fee (or no fee set yet)."""
    return e.get("modes") or (["video", "phone"] if e.get("voice_fee") or not e.get("fee") else ["video"])


def fees(e):
    """(video, voice call) fee in rupees for one session, voice None if they don't offer voice calls; None if the fee isn't set yet."""
    return (e["fee"], e.get("voice_fee") if "phone" in modes_of(e) else None) if e.get("fee") else None


def fee_text(e):
    f = fees(e)
    if not f:
        return '<span class="tba">On request</span>'
    return f"{inr(f[0])} video · {inr(f[1])} voice" if f[1] else f"{inr(f[0])} video"


# ------------------------------------------------------------------ layout
def header(active):
    ind_t, ind_d, ind_cta = SERVICES_MENU["individuals"]
    all_label, all_href = SERVICES_MENU["all"]
    org_icon = {"schools": "school", "colleges": "graduation-cap", "corporates": "briefcase"}
    org_links = "".join(f'<a href="/services/{o["slug"]}">{ic(org_icon[o["slug"]])}<span>{o["title"]}</span>{ic("chevron-right", "icon go")}</a>'
                        for o in ORG_PAGES)
    mega = f"""
        <div class="mega" id="services-menu">
          <div class="mega-panel">
            <a class="mega-ind" href="/book"><span class="mega-icon">{ic("user-round")}</span><strong>{ind_t}</strong>
              <span class="mega-text">{ind_d}</span><span class="mega-cta">{ind_cta}{ic("arrow-right")}</span></a>
            <div class="mega-orgs"><p class="mega-label">{SERVICES_MENU['orgs_label']}</p><p class="mega-text">{SERVICES_MENU['orgs_text']}</p>
              <div class="mega-org-links">{org_links}</div></div>
            <a class="mega-all" href="{all_href}">{all_label}{ic("arrow-right")}</a>
          </div>
        </div>"""
    links, mlinks = "", ""
    for label, href in NAV:
        cur = " aria-current=page" if href == active else ""
        if href == "/services":
            links += (f'<li class="has-menu"><a href="{href}"{cur}>{label}</a>'
                      f'<button class="menu-caret" type="button" aria-expanded="false" aria-controls="services-menu" aria-label="Show service options">{ic("chevron-down")}</button>{mega}</li>')
            m_orgs = "".join(f'<a href="/services/{o["slug"]}">{o["title"]}</a>' for o in ORG_PAGES)
            mlinks += f"""<details class="m-services"><summary>{label}{ic("chevron-down")}</summary>
      <div class="m-sub"><a class="m-ind" href="/book">{ind_t}<small>{ind_cta}</small></a>
        <p class="m-label">{SERVICES_MENU['orgs_label']}</p>{m_orgs}<a href="{all_href}">{all_label}</a></div></details>"""
        else:
            links += f'<li><a href="{href}"{cur}>{label}</a></li>'
            mlinks += f'<a href="{href}">{label}</a>'
    account = (f'<a class="btn btn-teal btn-sm when-guest" href="/login">{ic("log-in")}Log In / Sign Up</a>'
               f'<a class="btn btn-teal btn-sm when-authed" href="/account">{ic("circle-user-round")}My Account</a>')
    return f"""
<header class="site-header" data-header>
  <nav class="container nav" aria-label="Primary">
    <a class="brand" href="/"><img src="/assets/images/brand/logo-wings-160.png" alt="" width="58" height="44"><span>{SITE['name']}</span></a>
    <ul class="nav-links">{links}</ul>
    <div class="nav-actions">
      <a class="btn btn-lime btn-sm" href="/book">Book a Session</a>
      {account}
    </div>
    <button class="theme-toggle" type="button" aria-label="Switch to dark mode" aria-pressed="false" data-theme-toggle>{ic("moon", "icon i-moon")}{ic("sun", "icon i-sun")}</button>
    <button class="nav-toggle" type="button" aria-label="Menu" aria-expanded="false">{ic("menu")}</button>
  </nav>
  <div class="mobile-menu">{mlinks}<div class="btns"><a class="btn btn-lime" href="/book">Book a Session</a>{account.replace(" btn-sm", "")}</div></div>
</header>"""


def contact_items(with_site=True):
    out = [f'<a href="tel:{tel}">{ic("phone")}{label}</a>' for label, tel in SITE["phones"]]
    out.append(f'<a href="mailto:{SITE["email"]}">{ic("mail")}{SITE["email"]}</a>')
    if with_site:
        out.append(f'<span>{ic("globe")}{SITE["website"]}</span>')
    return out


def cta_band():
    return f"""
<section class="cta teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container reveal">
    <h2>{CTA['title']}</h2>
    <p>{CTA['text']}</p>
  </div>
</section>"""


# Footer illustration beside "Expert Log In": a lime tile with an expert glyph and a speech bubble.
EXPERT_ART = """<svg class="expert-art" viewBox="0 0 124 112" aria-hidden="true">
  <rect x="4" y="24" width="86" height="86" rx="26" fill="#98d762"/>
  <g fill="none" stroke="#033a3c" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="40" cy="57" r="12.5"/><path d="M19 95c2.6-11.5 11-17.5 21-17.5 5.2 0 9.6 1.5 13 4.2"/><path d="m59 90 7 7 14-14"/></g>
  <path d="M77 3h32a13 13 0 0 1 13 13v11a13 13 0 0 1-13 13H90l-11 10V40h-2a13 13 0 0 1-13-13V16A13 13 0 0 1 77 3z" fill="#fff"/>
  <circle cx="81" cy="21.5" r="3.6" fill="#065b5e"/><circle cx="93" cy="21.5" r="3.6" fill="#065b5e"/><circle cx="105" cy="21.5" r="3.6" fill="#065b5e"/>
</svg>"""


def footer():
    numbers = dict(zip(("sessions", "assessments", "webinars"), (f"{v:,}" for _, v, _, _ in STATS)))
    sep = '<span aria-hidden="true">|</span>'
    links = sep.join(f'<a href="{href}">{label}</a>' for label, href in FOOTER["links"])
    ex = FOOTER["expert"]
    reach = ([f'<a href="mailto:{SITE["email"]}">{ic("mail")}{SITE["email"]}</a>']
             + [f'<a href="tel:{tel}">{ic("phone")}{label}</a>' for label, tel in SITE["phones"]]
             + [f'<span>{ic("map-pin")}{SITE["address_short"]}</span>'])
    L = SITE["legal"]
    return f"""
<footer class="site-footer">
  <div class="container footer-main">
    <div class="footer-about">
      <a class="footer-brand" href="/"><img src="/assets/images/brand/logo-wings-160.png" alt="" width="50" height="38"><span>{SITE['name']}</span></a>
      <h2 class="footer-title">{FOOTER['about_title']}</h2>
      <p>{FOOTER['about'].format(**numbers)}</p>
      <p class="footer-note">{FOOTER['disclaimer']}</p>
    </div>
    <nav class="footer-legal" aria-label="Policies and contact">{links}</nav>
    <div class="footer-side">
      <div class="expert-cta">{EXPERT_ART}<div><h2>{ex['title']}</h2><p>{ex['text']}</p></div></div>
      <a class="btn btn-lime expert-btn" href="{ex['href']}">{ic("log-in")}{ex['button']}</a>
      <h3 class="footer-kicker">Reach Us</h3>
      <div class="footer-reach">{''.join(reach)}</div>
    </div>
  </div>
  <div class="footer-bottom"><div class="container">&copy; {SITE['year']} {SITE['name']}. All rights reserved.
    <span class="footer-legal-id">{SITE['name']} is a sole proprietorship of {L['proprietor']} · GSTIN {L['gstin']}</span></div></div>
</footer>"""


# Set before the page draws, so the header shows "My Account" or "Log In / Sign Up" without a flicker.
HEAD_JS = '<script>document.documentElement.classList.add("js");try{if(localStorage.getItem("vf_session"))document.documentElement.classList.add("authed");if(localStorage.getItem("vf_theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch(e){}</script>'
# gate="auth": signed-out visitors go to log in first and come back after. gate="guest": signed-in visitors skip the login page.
GATES = {
    "auth": '<script>try{if(!localStorage.getItem("vf_session"))location.replace("/login?next="+encodeURIComponent(location.pathname+location.search))}catch(e){}</script>',
    "guest": '<script>try{if(localStorage.getItem("vf_session")){var n=new URLSearchParams(location.search).get("next")||"";location.replace(/^\\/(?!\\/)/.test(n)?n:"/account")}}catch(e){}</script>',
}


def meta_tags(title, noindex=False):
    robots = '\n<meta name="robots" content="noindex">' if noindex else ""
    return f"""<title>{esc(title)}</title>{robots}
<meta name="description" content="{esc(SITE['description'])}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(SITE['description'])}">
<meta property="og:image" content="/assets/images/hero/hero-workshop.jpg">"""


def page(path, title, body, **options):
    """Write one page. Options: see render()."""
    dest = OUT / path
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(render(meta_tags(title, options.pop("noindex", False)), body, **options))


def render(meta, body, active=None, scripts=(), extra_head="", gate=None, db=False):
    """The whole HTML of a page: header, footer, styles and scripts around `body`.
    db=True loads the database connection (vf-db.js) with its settings, before the page's own scripts."""
    gate_js = GATES.get(gate, "")
    live = SITE.get("accounts") == "live"
    if live:   # client accounts use the database on every page (header, log out, form prefill)
        db = True
    if db:
        sb = SITE["supabase"]
        extra_head += f'\n<script>window.VF_SB = {json.dumps({"url": sb["url"], "key": sb["key"], "tz": SITE["timezone"][0], "tzOffset": SITE["timezone"][2]})};</script>'
        scripts = ["/assets/js/vf-db.js"] + [x for x in scripts if x != "/assets/js/vf-db.js"]
    core = ["/assets/js/auth-live.js", "/assets/js/main.js"] if live else ["/assets/js/auth.js", "/assets/js/main.js"]
    if live:   # vf-db.js must run before auth-live.js
        scripts = ["/assets/js/vf-db.js"] + core + [x for x in scripts if x != "/assets/js/vf-db.js"]
        core = []
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{gate_js}{HEAD_JS}
{meta}
<meta name="theme-color" content="#065b5e">
<link rel="icon" type="image/png" sizes="48x48" href="/assets/images/brand/icon-48.png">
<link rel="icon" type="image/png" sizes="192x192" href="/assets/images/brand/icon-192.png">
<link rel="apple-touch-icon" href="/assets/images/brand/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/OpenSans-Variable.woff" as="font" type="font/woff" crossorigin>
<link rel="stylesheet" href="/assets/css/styles.css">
<link rel="stylesheet" href="/assets/css/dark.css">
<noscript><style>.splash{{display:none}}.reveal{{opacity:1;transform:none}}</style></noscript>{extra_head}
</head>
<body data-forms="{SITE['forms']}">
{SPRITE}
<div class="splash" aria-hidden="true"><img src="/assets/images/brand/logo-wings.webp" alt="" width="520" height="391"></div>
{header(active)}
<main id="main">
{body}
</main>
{footer()}
{''.join(f'<script src="{s}" defer></script>' for s in list(core) + list(scripts))}
</body>
</html>
"""
    return version_assets(doc)


_hashes = {}


def version_assets(doc):
    """Add ?v=<content hash> to every /assets/ file a page links to. Vercel caches /assets/ for a week,
    so a changed CSS, JS, image or video file gets a new URL and visitors never see a stale copy."""
    def repl(m):
        attr, url = m.group(1), m.group(2)
        f = OUT / url.lstrip("/")
        if not f.is_file() or url.startswith("/assets/fonts/"):  # fonts are also referenced from the CSS; keep URLs identical
            return m.group(0)
        if url not in _hashes:
            _hashes[url] = hashlib.md5(f.read_bytes()).hexdigest()[:8]
        return f'{attr}="{url}?v={_hashes[url]}"'
    return re.sub(r'(src|href|poster|data-src-desktop|data-src-mobile|content)="(/assets/[^"?#]+)"', repl, doc)


def page_hero(title, text=None, eyebrow=SITE["name"], cls=""):
    p = f"<p>{text}</p>" if text else ""
    return f"""
<section class="page-hero teal-surface {cls}">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container">{f'<p class="eyebrow">{eyebrow}</p>' if eyebrow else ""}<h1>{title}</h1>{p}</div>
</section>"""


def section_head(eyebrow, title, lead=None):
    lead_html = f'<p class="lead">{lead}</p>' if lead else ""
    eb = f'<p class="eyebrow">{eyebrow}</p>' if eyebrow else ""
    return f'<div class="section-head reveal">{eb}<h2>{title}</h2><span class="bar"></span>{lead_html}</div>'


def values_grid(flush=False):
    cards = "".join(f"""
      <li><button class="value-card" type="button" aria-pressed="false" aria-label="{t}: {esc(d)}">
        <span class="value-inner">
          <span class="value-face value-front"><span class="blob">{ic(i)}</span><span class="value-title">{t}</span>
            <span class="value-hint">{ic("rotate-ccw")}Tap to explore</span></span>
          <span class="value-face value-back"><span class="value-title">{t}</span><p>{d}</p></span>
        </span></button></li>""" for i, t, d in VALUES)
    return f"""
<section class="section section-soft{' flush-top' if flush else ''}">
  <div class="container">{section_head("What Matters To Us", "Our Core Values")}
    <ul class="values reveal">{cards}</ul>
  </div>
</section>"""


# ------------------------------------------------------------------ pages
def hero_title_html():
    """Wrap each headline word in a span with its position, so CSS can reveal them left to right."""
    i, lines = 0, []
    for text, accent in HERO["lines"]:
        words = []
        for w in text.split():
            words.append(f'<span class="w" style="--i:{i}">{esc(w)}</span>')
            i += 1
        lines.append(f'<span class="hero-line{" accent" if accent else ""}">{" ".join(words)}</span>')
    return " ".join(lines)


def build_home():
    hero_title = hero_title_html()
    why = "".join(f'<li class="feature-card"><span class="icon-tile">{ic(i)}</span><h3>{t}</h3><p>{esc(d)}</p></li>' for i, t, d in HOME_WHY)
    top = max(v for _, v, _, sfx in STATS if sfx == "+")
    stats = "".join(f"""
      <li class="stat" data-stat data-value="{v}" data-suffix="{sfx}" data-ratio="{(v / 100 if sfx == '%' else v / top):.3f}">
        <div class="stat-ring">
          <svg class="ring" viewBox="0 0 146 146" aria-hidden="true"><circle class="track" cx="73" cy="73" r="64" fill="none" stroke-width="10"/>
          <circle class="progress" cx="73" cy="73" r="64" fill="none" stroke-width="10" stroke-dasharray="402" stroke-dashoffset="402"/></svg>
          <span class="stat-num">{v:,}{sfx}</span><span class="stat-badge">{ic(i)}</span>
        </div><p>{label}</p></li>""" for i, v, label, sfx in STATS)
    founders = [e for e in EXPERTS if e.get("founder")]
    fcards = "".join(f"""
      <li class="cofounder-card">
        <span class="founder-photo"><img src="{photo(e)}" alt="{e['name']}, {e['role']}"></span>
        <h3>{e['name']}</h3><p class="role">{e['role']}</p>
        <ul class="chips">{''.join(f'<li class="chip">{c}</li>' for c in e.get('card_chips', e['chips']))}</ul>
        <p class="blurb">{esc(e['blurb'])}</p>
        <div class="cofounder-actions">
          <button class="story-btn" type="button" data-modal="story-{e['slug']}">{ic("wand-sparkles")}Read full story</button>
          <a class="btn btn-outline btn-pill" href="/book?expert={e['slug']}">Book a session</a>
        </div></li>""" for e in founders)
    ind_t, ind_d = GLANCE["individuals"]
    org_t, org_d = GLANCE["organisations"]
    org_btns = "".join(f'<li><a href="/services/{o["slug"]}">{o["title"]}</a></li>' for o in ORG_PAGES)
    proposal_modal = f"""
<div class="modal" id="proposal" role="dialog" aria-modal="true" aria-labelledby="proposal-title">
  <div class="modal-dialog form-dialog">
    <button class="modal-close" type="button" aria-label="Close">{ic("x")}</button>
    <div class="form-dialog-body">
      <p class="eyebrow">Schools · Colleges · Corporates</p>
      <h3 id="proposal-title">Request a proposal</h3>
      <p class="form-intro">Tell us about your organisation and what you need, and we'll get back to you with a proposal.</p>
      {proposal_form('p')}
    </div>
  </div>
</div>"""
    modals = "".join(f"""
<div class="modal" id="story-{e['slug']}" role="dialog" aria-modal="true" aria-label="{e['name']} profile">
  <div class="modal-dialog">
    <button class="modal-close" type="button" aria-label="Close">{ic("x")}</button>
    <div class="modal-media teal-surface"><img src="{photo(e)}" alt="{e['name']}, {e['role']}"></div>
    <div class="modal-body">
      <h3>{e['name']}</h3><p class="modal-sub">{e['story_role']}</p>
      <ul class="chips">{''.join(f'<li class="chip">{c}</li>' for c in e['chips'])}</ul>
      {''.join(f'<p>{p}</p>' for p in e['about'])}
    </div>
  </div>
</div>""" for e in founders)
    def blob(pic, alt):
        return (f'<div class="blob-photo"><img src="{pic}" alt="{esc(alt)}" loading="lazy"></div>' if pic else
                f'<div class="blob-photo placeholder" aria-hidden="true">{ic("user")}</div>')
    team = "".join(
        f'<li>{blob(pic, n + ", " + phrases[0])}<p class="name">{esc(n)}</p>'
        f'<ul class="credentials">{"".join(f"<li>{esc(p)}</li>" for p in phrases)}</ul></li>'
        for n, phrases, pic in ADVISORS)
    logos = "".join(f'<li class="logo-card"><img src="/assets/images/affiliations/{f}" alt="{a}"></li>' for f, a, _ in AFFILIATIONS)
    logos_dup = logos.replace('<li class="logo-card">', '<li class="logo-card" aria-hidden="true">').replace(' alt="', ' alt="" data-alt="')
    quotes = "".join(f"""
      <figure class="quote-card">{ic("quote")}<blockquote>&ldquo;{q}&rdquo;</blockquote>
        <figcaption class="who">{n}<span class="org">{o}</span></figcaption></figure>""" for q, n, o in TESTIMONIALS)
    body = f"""
<section class="hero" data-hero>
  <video class="hero-video" autoplay muted loop playsinline preload="none" poster="{HERO['poster']}" aria-hidden="true" tabindex="-1"
         data-hero-video data-src-desktop="{HERO['video_desktop']}" data-src-mobile="{HERO['video_mobile']}"></video>
  <div class="hero-scrim"></div>
  <span class="glow hero-glow"></span>
  <div class="container hero-content">
    <h1 class="hero-title">{hero_title}</h1>
    <p class="hero-lede">{HERO['text']}</p>
    <div class="hero-actions"><a class="btn btn-lime" href="/book">Book a Session {ic("arrow-right")}</a><a class="btn btn-outline-light" href="/contact">Get In Touch</a></div>
  </div>
  <button class="hero-toggle" type="button" aria-label="Pause background video" data-hero-toggle>{ic("pause")}</button>
</section>

<section class="section">
  <div class="container">{section_head("The People", "Co-Founders")}
    <ul class="cofounders reveal">{fcards}</ul>
  </div>
</section>

<section class="section flush-top">
  <div class="container">{section_head(None, GLANCE['title'], GLANCE['lead'])}
    <div class="glance reveal">
      <div class="glance-card glance-individuals">
        <h3>{ind_t}</h3><p>{ind_d}</p>
        <div class="glance-action"><a class="btn btn-teal" href="/book">Book a session {ic("arrow-right")}</a></div>
      </div>
      <div class="glance-card glance-orgs teal-surface">
        <h3>{org_t}</h3><p>{org_d}</p>
        <ul class="org-types">{org_btns}</ul>
        <div class="glance-action"><button class="btn btn-lime" type="button" data-modal="proposal">Request a proposal {ic("arrow-right")}</button></div>
      </div>
    </div>
  </div>
</section>

<section class="section section-soft">
  <div class="container">{section_head(None, "Why Choose Us?")}
    <ul class="grid-4 reveal">{why}</ul>
    <div class="center-cta"><a class="btn btn-teal btn-lg" href="/book">Book a Session {ic("arrow-right")}</a></div>
  </div>
</section>
{values_grid(flush=True)}
<section class="section teal-surface dark">
  <div class="container" style="position:relative">{section_head("By The Numbers", "Our Success Record")}
    <ul class="stats">{stats}</ul>
  </div>
</section>

<section class="section section-soft">
  <div class="container">{section_head("Guiding Our Work", "Our Distinguished Advisors")}
    <ul class="advisors reveal">{team}</ul>
    <div class="center-cta"><a class="btn btn-teal btn-lg" href="/team">Meet Our Experts {ic("arrow-right")}</a></div>
  </div>
</section>
{modals}{proposal_modal}
<section class="section">
  <div class="container">{section_head("Recognised &amp; Certified", "Our Affiliations &amp; Certifications", "Recognised and certified by the bodies that set the standard for our field.")}
    <div class="marquee reveal"><ul class="marquee-track">{logos}{logos_dup}</ul></div>
  </div>
</section>

<section class="section flush-top">
  <div class="container">{section_head("In Their Words", "You Will Love Being With Us")}
    <div class="quotes reveal">{quotes}</div>
  </div>
</section>
{cta_band()}"""
    fonts = "".join(f'\n<link rel="preload" href="/assets/fonts/{f}" as="font" type="font/woff" crossorigin>'
                    for f in ("Lora-Variable.woff", "Lora-Italic-Variable.woff"))
    page("index.html", f"{SITE['name']} — {SITE['tagline']}", body, active="/", extra_head=fonts)


def build_about():
    t1, t2 = ABOUT["title"]
    paras = lambda ps: "".join(f"<p>{x}</p>" for x in ps)  # noqa: E731
    beliefs = "".join(f"""
      <li class="belief-card{' wide' if n == 2 else ''}"><span class="icon-tile">{ic(i)}</span><div><h3>{h}</h3><p>{d}</p></div></li>"""
                      for n, (i, h, d) in enumerate(ABOUT["beliefs"]))
    _, sessions, label, sfx = STATS[0]
    body = f"""
<section class="org-hero about-hero teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container org-hero-grid">
    <div class="org-hero-text">
      <p class="eyebrow">About Us</p>
      <h1>{t1} <em>{t2}</em></h1>
      <p class="org-intro">{ABOUT['intro']}</p>
      <div class="org-actions"><a class="btn btn-lime" href="/book">Book a Session {ic("arrow-right")}</a>
        <a class="btn btn-outline-light" href="/services">Explore our services</a></div>
    </div>
    <div class="about-hero-media">
      <div class="org-photo main"><img src="/assets/images/about/about-classroom.jpg" alt="Students in a classroom holding up Vishakha Foundation leaflets"></div>
      <p class="about-badge"><b>{sessions:,}{sfx}</b>{label}</p>
    </div>
  </div>
</section>

<section class="section">
  <div class="container story">
    <div class="story-head reveal"><p class="eyebrow">Our Story</p><h2>Why we began</h2><span class="bar"></span></div>
    <div class="story-body reveal">{paras(ABOUT['story'])}</div>
  </div>
</section>

<section class="section section-soft">
  <div class="container">{section_head("Our Approach", "What we believe")}
    <ul class="beliefs reveal">{beliefs}</ul>
  </div>
</section>

<section class="section teal-surface dark">
  <span class="glow" style="left:-80px;top:40%"></span>
  <div class="container" style="position:relative">{section_head("Where We're Headed", "Our Vision &amp; Mission")}
    <ul class="vm-list reveal">
      <li class="vm-row"><span class="vm-blob">{ic("eye")}</span><div class="vm-text"><h3>Vision</h3>{paras(ABOUT['vision'])}</div></li>
      <li class="vm-row"><span class="vm-blob b2">{ic("target")}</span><div class="vm-text"><h3>Mission</h3>{paras(ABOUT['mission'])}</div></li>
    </ul>
  </div>
</section>
{cta_band()}"""
    fonts = "".join(f'\n<link rel="preload" href="/assets/fonts/{f}" as="font" type="font/woff" crossorigin>'
                    for f in ("Lora-Variable.woff", "Lora-Italic-Variable.woff"))
    page("about/index.html", "About Us — Vishakha Foundation", body, active="/about", extra_head=fonts)


def build_services():
    H = SERVICES_HUB
    points = "".join(f"<li>{ic('check')}<span>{t}</span></li>" for t in H["ind_points"])
    modes = "".join(f'<li><span class="icon-tile">{ic(i)}</span><div><h3>{t}</h3><p>{d}</p></div></li>' for i, t, d in H["modes"])
    orgs = ""
    for o in ORG_PAGES:
        src, alt = o["photos"][0]
        chips = "".join(f"<li>{t}</li>" for _, t, _, _ in o["services"][:3])
        orgs += f"""
      <li><a class="org-card" href="/services/{o['slug']}">
        <span class="org-card-img"><img src="{src}" alt="{esc(alt)}" loading="lazy"></span>
        <span class="org-card-body"><h3>{o['title']}</h3><span class="org-card-aud">{o['audience']}</span>
          <span class="org-card-text">{o['intro']}</span><ul class="org-chips">{chips}</ul>
          <span class="org-card-link">Explore {o['title']} {ic("arrow-right")}</span></span></a></li>"""
    progs = "".join(f"""
      <li class="prog-card"><span class="prog-img"><img src="/assets/images/services/{img}" alt="" loading="lazy"></span>
        <h3>{t}</h3><p>{d}</p></li>""" for img, t, d in PROGRAMS)
    title, text = H["hero"]
    body = f"""{page_hero(title, text, eyebrow=None, cls="tight")}
<section class="section">
  <div class="container ind-split">
    <div class="ind-text reveal">
      <p class="eyebrow">{H['ind_eyebrow']}</p>
      <h2 class="h2">{H['ind_title']}</h2><span class="bar"></span>
      <p class="ind-lead">{H['ind_text']}</p>
      <ul class="ind-points">{points}</ul>
      <div class="ind-actions"><a class="btn btn-teal" href="/book">Book a session {ic("arrow-right")}</a>
        <a class="btn btn-outline" href="/team">Meet our experts</a></div>
    </div>
    <div class="mode-wrap reveal"><ul class="mode-list">{modes}</ul>
      <p class="mode-note">{ic("indian-rupee")}<span>{H['price_note']} <a href="/pricing">See all fees</a></span></p></div>
  </div>
</section>
<section class="section section-soft">
  <div class="container">{section_head(H['org_eyebrow'], H['org_title'], H['org_lead'])}
    <ul class="org-grid reveal">{orgs}</ul>
  </div>
</section>
<section class="section">
  <div class="container">{section_head(None, H['prog_title'], H['prog_lead'])}
    <ul class="prog-grid reveal">{progs}</ul>
  </div>
</section>
{cta_band()}"""
    page("services/index.html", "Our Services — Vishakha Foundation", body, active="/services")


def person_fields():
    return """
        <div class="field full"><label for="f-name">Name</label><input id="f-name" name="name" autocomplete="name" required></div>
        <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label for="f-phone">Phone number</label><input id="f-phone" name="phone" type="tel" autocomplete="tel" required></div>
        <div class="field"><label for="f-age">Age</label><input id="f-age" name="age" type="number" min="1" max="120"></div>
        <div class="field"><label for="f-occ">Occupation</label><input id="f-occ" name="occupation"></div>
        <div class="field full"><label for="f-gender">Gender</label><select id="f-gender" name="gender"><option value="" disabled selected>Select gender</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></div>"""


def tba(value, render):
    """Show a value, or a muted 'To be added' while it is still missing in content.py."""
    return render(value) if value else '<span class="tba">To be added</span>'


def info_rows(rows):
    return '<dl class="info-list">' + "".join(f"<div><dt>{k}</dt><dd>{v}</dd></div>" for k, v in rows) + "</dl>"


def grievance_rows():
    g = SITE["grievance"]
    return [("Grievance Officer", esc(g["name"])),
            ("Email", tba(g["email"], lambda v: f'<a href="mailto:{v}">{v}</a>')),
            ("Phone", tba(g["phone"], lambda v: f'<a href="tel:{re.sub(r"[^+0-9]", "", v)}">{v}</a>'))]


def build_contact():
    items = "".join(f"<li>{i}</li>" for i in contact_items())
    label1, tel1 = SITE["phones"][0]
    L = SITE["legal"]
    address = info_rows([("Name", SITE["name"]), ("Proprietor", L["proprietor"]), ("Address", SITE["address"]),
                         ("GSTIN", L["gstin"]), ("Udyam", L["udyam"]), ("Website", SITE["website"])])
    body = f"""{page_hero(*CONTACT["hero"])}
<section class="section">
  <div class="container help-grid">
    <div class="help-panel teal-surface reveal">
      <span class="glow"></span>
      <span class="icon-tile">{ic("headset")}</span>
      <h2>{CONTACT['help_title']}</h2>
      <p>{CONTACT['help_text']}</p>
      <div class="help-actions">
        <a class="btn btn-lime" href="#message">{ic("send")}Send a message</a>
        <a class="btn btn-outline-light" href="tel:{tel1}">{ic("phone")}Call {label1}</a>
      </div>
    </div>
    <div class="help-cards">
      <article class="info-card reveal"><span class="icon-tile">{ic("map-pin")}</span>
        <div><h3>Registered Address</h3>{address}</div></article>
      <article class="info-card reveal"><span class="icon-tile">{ic("scale")}</span>
        <div><h3>For any escalations write to</h3>{info_rows(grievance_rows())}</div></article>
    </div>
  </div>
</section>
<section class="section section-soft" id="message">
  <div class="container contact-grid">
    <div class="contact-info reveal"><h2>Contact Details</h2><p>Reach us directly, or use the form and we'll respond by email.</p>
      <ul class="contact-list">{items}</ul></div>
    <div class="form-card reveal">
      <form name="contact" method="POST" data-netlify="true" netlify-honeypot="bot-field" data-netlify-form data-prefill data-mail-to="{SITE['email']}" data-mail-subject="Website enquiry">
        <input type="hidden" name="form-name" value="contact"><p hidden><label>Leave empty <input name="bot-field"></label></p>
        <div class="form-grid">{person_fields()}
          <div class="field full"><label for="f-msg">Message</label><textarea id="f-msg" name="message" required></textarea></div>
        </div>
        <div class="form-actions"><button class="btn btn-teal btn-lg" type="submit">Send message</button></div>
        <p class="form-status" role="status" tabindex="-1">Thank you — your message has been sent. We'll get back to you by email.</p>
        <p class="form-email" role="status" tabindex="-1">Your email app should open with your message to <strong>{SITE['email']}</strong>, ready to send. If it doesn't, <a href="mailto:{SITE['email']}">open it here</a> or call {SITE['phones'][0][0]}.</p>
      </form>
    </div>
  </div>
</section>"""
    page("contact/index.html", "Contact Us — Vishakha Foundation", body, active="/contact")


# ------------------------------------------------------------------ policy pages
LEGAL_DIR = pathlib.Path(__file__).parent / "legal"


def _slug(value, separator="-"):
    """Heading ids without the clause number: '3. Not for emergencies' -> 'not-for-emergencies'."""
    value = re.sub(r"^\d+\.\s*", "", value).lower()
    return re.sub(r"[^a-z0-9]+", separator, value).strip(separator)


# The two paragraphs of the Privacy Policy that depend on whether accounts and booking are live.
PRIVACY_PREVIEW = {
    "forms_note": "**How our website forms work.** At present, our contact, booking and proposal forms do not store anything on our website. When you press send, your own email app opens with your message ready, and nothing reaches us until you send that email.",
    "account_note": "**Your account.** If you log in with your mobile number, we use it with your profile details to show your sessions in My Account. At present, your account is kept only in your own browser on this device, and we receive a booking request only when you send it to us by email.",
}
PRIVACY_LIVE = {
    "forms_note": "**How our website forms work.** Our contact and proposal forms do not store anything on our website. When you press send, your own email app opens with your message ready, and nothing reaches us until you send that email.",
    "account_note": "**Your account and bookings.** When you log in, we send a one-time code to your mobile number on WhatsApp. Your account keeps your mobile number, the profile details you give us (name, age and, if you choose, email, gender and occupation), and your bookings: the expert, time, session type, what you would like help with, any note you add, and the payment amount and reference. These are stored with our database provider on servers in India, and your expert sees the booking details they need for your session. Video sessions run on a private room that is created for your booking and is not recorded.",
}


def render_policy(slug):
    """Markdown in tools/legal/<slug>.md -> (intro html, body html, [(id, heading)]) with {{tokens}} filled from SITE."""
    mail = lambda a: f"[{a}](mailto:{a})"  # noqa: E731
    tokens = {"website": SITE["website"], "address": SITE["address"], "email": mail(SITE["email"]),
              "proprietor": SITE["legal"]["proprietor"], "gstin": SITE["legal"]["gstin"], "udyam": SITE["legal"]["udyam"],
              "security_email": mail(SITE["security_email"]),
              "phone1": f"[{SITE['phones'][0][0]}](tel:{SITE['phones'][0][1]})"}
    tokens.update(PRIVACY_LIVE if SITE.get("accounts") == "live" else PRIVACY_PREVIEW)
    text = (LEGAL_DIR / f"{slug}.md").read_text()
    for k, v in tokens.items():
        text = text.replace("{{" + k + "}}", v)
    md = markdown.Markdown(extensions=["toc", "sane_lists"], extension_configs={"toc": {"slugify": _slug}})
    html_out = md.convert(text)
    card = info_rows(grievance_rows() + [("Postal address", f"{SITE['name']}, {SITE['address']}")]).replace("info-list", "info-list legal-card")
    html_out = html_out.replace("<p>{{grievance_block}}</p>", card)
    left = re.findall(r"\{\{\w+\}\}", html_out)
    assert not left, f"{slug}: unfilled tokens {left}"
    intro, _, rest = html_out.partition("<h2")
    return intro, "<h2" + rest, [(t["id"], t["name"]) for t in md.toc_tokens]


def build_pricing():
    P = PRICING
    how = "".join(f'<li class="reveal"><span class="icon-tile">{ic(i)}</span><h3>{t}</h3><p>{d}</p></li>' for i, t, d in P["how"])
    rows = ""
    for e in EXPERTS:
        f = fees(e)
        if not f:
            continue
        rows += f"""
        <tr><th scope="row"><a class="pr-expert" href="/team/{e['slug']}">{avatar(e)}<span><strong>{e['name']}</strong><small>{e['role']}</small></span></a></th>
          <td data-label="Video call">{inr(f[0])}</td><td data-label="Voice call">{inr(f[1]) if f[1] else '<span class="tba">Not offered</span>'}</td>
          <td class="pr-book"><a class="btn btn-teal btn-sm" href="/book?expert={e['slug']}">Book</a></td></tr>"""
    org_links = "".join(f'<a href="/services/{o["slug"]}">{o["title"]}{ic("arrow-right")}</a>' for o in ORG_PAGES)
    title, text = P["hero"]
    body = f"""{page_hero(title, text, eyebrow=None, cls="tight")}
<section class="section">
  <div class="container"><ul class="price-how">{how}</ul></div>
</section>
<section class="section section-soft" id="fees">
  <div class="container">{section_head(None, P['table_title'], P['table_lead'])}
    <div class="price-table-wrap reveal">
      <table class="price-table">
        <thead><tr><th scope="col">Expert</th><th scope="col">{ic("video")}Video call</th><th scope="col">{ic("phone-call")}Voice call</th><th scope="col"><span class="sr-only">Book</span></th></tr></thead>
        <tbody>{rows}</tbody>
      </table>
    </div>
    <p class="price-more">{P['more_note']}</p>
  </div>
</section>
<section class="section">
  <div class="container price-extra">
    <div class="price-box reveal"><span class="icon-tile">{ic("building-2")}</span><h2>{P['org_title']}</h2><p>{P['org_text']}</p>
      <div class="price-links">{org_links}</div></div>
    <div class="price-box reveal"><span class="icon-tile">{ic("receipt-indian-rupee")}</span><h2>{P['policy_title']}</h2><p>{P['policy_text']}</p>
      <div class="price-links"><a href="/cancellation-refund">Cancellation &amp; Refund Policy{ic("arrow-right")}</a><a href="/terms">Terms of Service{ic("arrow-right")}</a></div></div>
  </div>
</section>
{cta_band()}"""
    page("pricing/index.html", "Pricing — Vishakha Foundation", body, active="/pricing")


def build_policies():
    for slug, title, _, _ in POLICIES:
        intro, body_html, toc = render_policy(slug)
        toc_items = "".join(f'<li><a href="#{i}">{n}</a></li>' for i, n in toc)
        others = [(f"/{s}", t, i, d) for s, t, i, d in POLICIES if s != slug] + [("/contact", "Contact Us", "headset", "Questions about our policies? We're here to help.")]
        cards = "".join(f'<a class="policy-link" href="{h}"><span class="pl-icon">{ic(i)}</span><span><strong>{t}</strong><small>{d}</small></span>{ic("arrow-right", "icon go")}</a>'
                        for h, t, i, d in others)
        body = f"""{page_hero(title, f"Last updated {POLICY_UPDATED}", eyebrow="Policies", cls="compact legal-hero")}
<section class="section">
  <div class="container legal-layout">
    <nav class="legal-toc" aria-label="On this page"><p class="toc-title">On this page</p><ol>{toc_items}</ol></nav>
    <article class="legal-doc">
      <details class="legal-toc-mobile"><summary>On this page {ic("chevron-down")}</summary><ol>{toc_items}</ol></details>
      <div class="legal-intro">{intro}</div>
      {body_html}
      <div class="legal-more"><h2 class="more-title">Other policies and help</h2><div class="policy-links">{cards}</div></div>
    </article>
  </div>
</section>"""
        page(f"{slug}/index.html", f"{title} — Vishakha Foundation", body)


def pw_field(idp, name, auto, label):
    return f"""<label class="auth-label" for="{idp}">{label}</label>
        <div class="pw-field"><input id="{idp}" name="{name}" type="password" autocomplete="{auto}" required>
          <button class="pw-toggle" type="button" data-pw-toggle aria-label="Show password" aria-pressed="false">{ic("eye")}{ic("eye-off")}</button></div>"""


def build_expert_login():
    L = EXPERT_LOGIN
    points = "".join(f'<li><span class="pt-icon">{ic(i)}</span><span><strong>{t}</strong>{d}</span></li>' for i, t, d in L["points"])
    body = f"""
<section class="auth-page teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container auth-grid">
    <div class="auth-intro">
      <p class="eyebrow">For our experts</p>
      <h1>{L['title']}</h1>
      <p class="auth-lead">{L['lead']}</p>
      <ul class="auth-points">{points}</ul>
    </div>
    <div class="auth-card" data-expert-card>
      <p class="form-note" data-note role="status" hidden></p>
      <form class="auth-step" data-step="login" novalidate>
        <h2>Expert log in</h2>
        <p class="auth-sub">Use the email you registered with {SITE['name']}.</p>
        <label class="auth-label" for="ex-email">Email</label>
        <input class="auth-input" id="ex-email" name="email" type="email" autocomplete="username" required>
        {pw_field("ex-pw", "password", "current-password", "Password")}
        <p class="field-error" data-error role="alert"></p>
        <button class="btn btn-teal btn-block" type="submit">Log in {ic("arrow-right")}</button>
        <p class="auth-alt"><button class="link-btn" type="button" data-go="forgot">Forgot password?</button></p>
        <p class="auth-fine">{L['no_access']}</p>
      </form>
      <form class="auth-step" data-step="forgot" novalidate hidden>
        <button class="back-btn" type="button" data-go="login">{ic("arrow-left")}Back to log in</button>
        <h2>Reset your password</h2>
        <p class="auth-sub">Enter your registered email and we'll send you a link to choose a new password.</p>
        <label class="auth-label" for="ex-reset">Email</label>
        <input class="auth-input" id="ex-reset" name="email" type="email" autocomplete="username" required>
        <p class="field-error" data-error role="alert"></p>
        <button class="btn btn-teal btn-block" type="submit">Email me a reset link</button>
      </form>
      <div class="auth-step auth-done" data-step="sent" hidden>
        <span class="icon-tile">{ic("mail")}</span>
        <h2>Check your email</h2>
        <p class="auth-sub">If <strong data-sent-to></strong> is a registered expert email, a link to reset your password is on its way. It may take a few minutes; check your spam folder too.</p>
        <button class="btn btn-outline btn-block" type="button" data-go="login">Back to log in</button>
      </div>
      <form class="auth-step" data-step="newpw" novalidate hidden>
        <h2>Choose a new password</h2>
        <p class="auth-sub">For <strong data-email-label></strong>. Use at least 8 characters, mixing letters and numbers.</p>
        {pw_field("ex-new", "password", "new-password", "New password")}
        {pw_field("ex-confirm", "confirm", "new-password", "Type it again")}
        <p class="field-error" data-error role="alert"></p>
        <button class="btn btn-teal btn-block" type="submit">Save and continue {ic("arrow-right")}</button>
      </form>
    </div>
  </div>
</section>"""
    page("expert-login/index.html", "Expert Log In — Vishakha Foundation", body, scripts=["/assets/js/expert-login.js"], noindex=True, db=True)


def build_expert_portal():
    P = EXPERT_PORTAL
    tel_label, tel = SITE["phones"][0]
    info = {e["slug"]: {"photo": photo(e), "role": e["role"]} for e in EXPERTS}
    tabs = [("upcoming", "Upcoming"), ("past", "Past"), ("availability", "Availability")]
    tab_btns = "".join(
        f'<button type="button" role="tab" id="tab-{k}" aria-controls="panel-{k}" aria-selected="{"true" if n == 0 else "false"}"'
        f'{"" if n == 0 else " tabindex=\"-1\""} data-tab="{k}">{label} <span data-count="{k}">0</span></button>'
        for n, (k, label) in enumerate(tabs))
    panels = "".join(f'<div class="tab-panel" role="tabpanel" id="panel-{k}" aria-labelledby="tab-{k}" data-panel="{k}"{"" if n == 0 else " hidden"}></div>'
                     for n, (k, _) in enumerate(tabs))
    times = [f"{h:02d}:{m:02d}" for h in range(6, 24) for m in (0, 30)]
    def label(t):
        h, m = map(int, t.split(":"))
        return f"{(h - 1) % 12 + 1}:{m:02d} {'AM' if h < 12 else 'PM'}"
    from_opts = "".join(f'<option value="{t}"{" selected" if t == "10:00" else ""}>{label(t)}</option>' for t in times[:-1])
    to_opts = "".join(f'<option value="{t}"{" selected" if t == "13:00" else ""}>{label(t)}</option>' for t in times[1:])
    repeat = "".join(f'<option value="{v}">{t}</option>' for v, t in
                     [(1, "Just this date"), (2, "Every week for 2 weeks"), (4, "Every week for 4 weeks"),
                      (8, "Every week for 8 weeks"), (12, "Every week for 12 weeks")])
    body = f"""
<section class="account-hero teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container account-head">
    <div class="account-id"><span class="initials" data-avatar aria-hidden="true">{ic("user")}</span>
      <div><p class="eyebrow">Expert Portal</p><h1 data-hello>Welcome</h1><p class="account-phone" data-email></p></div></div>
    <div class="account-actions"><a class="btn btn-lime" data-profile-link href="/team" target="_blank" rel="noopener">{ic("external-link")}My public profile</a>
      <button class="btn btn-outline-light" type="button" data-signout>{ic("log-out")}Log out</button></div>
  </div>
</section>
<section class="section account-body">
  <div class="container">
    <p class="portal-loading" data-loading>{ic("clock")}Loading your portal…</p>
    <div data-portal hidden>
      <div class="notice-banner" data-pw-notice hidden>{ic("key-round")}<p>{P['pw_notice']}</p><button class="link-btn" type="button" data-open-pw>Change password</button></div>
      <ul class="account-stats">
        <li><span class="stat-icon">{ic("calendar-check")}</span><span><b data-count="upcoming">0</b>Upcoming sessions</span></li>
        <li><span class="stat-icon">{ic("calendar-plus")}</span><span><b data-count="open">0</b>Open times clients can book</span></li>
        <li><span class="stat-icon">{ic("history")}</span><span><b data-count="past">0</b>Past sessions</span></li>
      </ul>
      <div class="account-grid">
        <div class="sessions-card">
          <div class="tabs" role="tablist" aria-label="Your sessions and availability">{tab_btns}</div>
          {panels}
        </div>
        <aside class="profile-panel">
          <form class="add-times" data-add-form novalidate>
            <h2>Add available times</h2>
            <div class="form-grid">
              <div class="field full"><label for="at-date">Date</label><input id="at-date" name="date" type="date" required></div>
              <div class="field"><label for="at-from">From</label><select id="at-from" name="from">{from_opts}</select></div>
              <div class="field"><label for="at-to">To</label><select id="at-to" name="to">{to_opts}</select></div>
              <div class="field"><label for="at-len">Session length</label><input id="at-len" class="is-fixed" value="{SESSION_MINUTES} minutes" readonly aria-readonly="true"></div>
              <div class="field"><label for="at-gap">Break between</label><select id="at-gap" name="gap"><option value="5">5 minutes</option><option value="10" selected>10 minutes</option><option value="15">15 minutes</option></select></div>
              <div class="field full"><label for="at-repeat">Repeat</label><select id="at-repeat" name="repeat">{repeat}</select></div>
            </div>
            <p class="add-preview" data-add-preview aria-live="polite"></p>
            <p class="field-error" data-error role="alert"></p>
            <button class="btn btn-teal btn-block" type="submit">{ic("plus")}Add these times</button>
            <p class="add-note">{P['add_note']} All times are India time ({SITE['timezone'][1]}).</p>
          </form>
          <div class="help-box account-box">
            <h3>Your login</h3>
            <p class="acct-email" data-acct-email></p>
            <button class="link-btn" type="button" data-open-pw>{ic("key-round")}Change password</button>
            <form class="pw-form" data-pw-form novalidate hidden>
              {pw_field("pf-new", "password", "new-password", "New password")}
              {pw_field("pf-confirm", "confirm", "new-password", "Type it again")}
              <p class="field-error" data-error role="alert"></p>
              <div class="form-row-actions"><button class="btn btn-teal btn-sm" type="submit">Save password</button><button class="btn btn-outline btn-sm" type="button" data-cancel-pw>Cancel</button></div>
            </form>
            <p class="acct-help">{P['help']} <a href="tel:{tel}">{tel_label}</a> · <a href="mailto:{SITE['email']}">{SITE['email']}</a></p>
          </div>
        </aside>
      </div>
    </div>
  </div>
</section>
<div class="toast" data-toast role="status" aria-live="polite" hidden></div>"""
    head = f"\n<script>window.VF_EXPERT_INFO = {json.dumps(info)};window.VF_SESSION_MINUTES = {SESSION_MINUTES};</script>"
    page("expert/index.html", "Expert Portal — Vishakha Foundation", body, scripts=["/assets/js/expert-portal.js"],
         extra_head=head, noindex=True, db=True)


def build_session():
    tel_label, tel = SITE["phones"][0]
    body = f"""
<section class="session-page teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container">
    <div class="session-card" data-session-card aria-live="polite">
      <span class="icon-tile">{ic("video")}</span>
      <p class="eyebrow">Video session</p>
      <h1 data-title>Getting your room ready…</h1>
      <p class="session-text" data-text>Just a moment.</p>
      <p class="session-count" data-count hidden></p>
      <div class="session-actions" data-actions></div>
      <p class="session-help">Trouble joining? Call <a href="tel:{tel}">{tel_label}</a>. Allow camera and microphone when your browser asks.</p>
      <p class="session-safe">We are not an emergency service. If you feel unsafe, call Tele-MANAS on <a href="tel:14416">14416</a> (free, 24x7) or <a href="tel:112">112</a>.</p>
    </div>
  </div>
</section>"""
    page("session/index.html", "Your Session — Vishakha Foundation", body, scripts=["/assets/js/session.js"], noindex=True, db=True)


def proposal_form(idp, org=None):
    """The "Request a proposal" form: in the home page pop-up (type chosen with pills) and on each organisation page (type fixed)."""
    if org:
        type_field = f'<input type="hidden" name="type" value="{org["type"]}">'
        org_label, req_ph = org["org_label"], org["req_placeholder"]
    else:
        radios = "".join(f'<label class="pill-radio"><input type="radio" name="type" value="{v}"{" required" if n == 0 else ""}><span>{v}</span></label>'
                         for n, (_, v) in enumerate(GLANCE["org_types"]))
        type_field = f'<fieldset class="org-type"><legend>Organisation type</legend>{radios}</fieldset>'
        org_label, req_ph = "Organisation name", "e.g. career guidance for Classes 9–12, teacher training"
    return f"""<form name="proposal" method="POST" data-netlify="true" netlify-honeypot="bot-field" data-netlify-form data-prefill
            data-mail-to="{SITE['email']}" data-mail-subject="Proposal request" data-subject-fields="organisation,type">
        <input type="hidden" name="form-name" value="proposal"><p hidden><label>Leave empty <input name="bot-field"></label></p>
        {type_field}
        <div class="form-grid">
          <div class="field full"><label for="{idp}-org">{org_label}</label><input id="{idp}-org" name="organisation" autocomplete="organization" required></div>
          <div class="field"><label for="{idp}-name">Your name</label><input id="{idp}-name" name="name" autocomplete="name" required></div>
          <div class="field"><label for="{idp}-desig">Designation</label><input id="{idp}-desig" name="designation" autocomplete="organization-title" required></div>
          <div class="field"><label for="{idp}-email">Email</label><input id="{idp}-email" name="email" type="email" autocomplete="email" required></div>
          <div class="field"><label for="{idp}-phone">Contact number</label><input id="{idp}-phone" name="phone" type="tel" autocomplete="tel" required></div>
          <div class="field full"><label for="{idp}-req">Requirement</label><input id="{idp}-req" name="requirement" placeholder="{req_ph}" required></div>
          <div class="field full"><label for="{idp}-msg">Message <span class="opt">(optional)</span></label><textarea id="{idp}-msg" name="message"></textarea></div>
        </div>
        <div class="form-actions"><button class="btn btn-teal btn-lg" type="submit">Send request</button></div>
        <p class="form-status" role="status" tabindex="-1">Thank you — your request has been sent. We'll be in touch soon.</p>
        <p class="form-email" role="status" tabindex="-1">Your email app should open with your proposal request to <strong>{SITE['email']}</strong>, ready to send. If it doesn't, <a href="mailto:{SITE['email']}">open it here</a> or call {SITE['phones'][0][0]}.</p>
      </form>"""


# ------------------------------------------------------------------ Schools / Colleges / Corporates
def build_org_pages():
    tel_label, tel = SITE["phones"][0]
    for o in ORG_PAGES:
        noun = {"School": "school", "College": "college"}.get(o["type"], "organisation")
        tabs = "".join(f'<a href="/services/{x["slug"]}"{" aria-current=page" if x is o else ""}>{x["title"]}</a>' for x in ORG_PAGES)
        (main_src, main_alt), (small_src, small_alt) = o["photos"]
        cards = "".join(f"""
      <li class="svc-card{' featured' if feat else ''}">{'<span class="badge">Featured</span>' if feat else ''}
        <span class="icon-tile">{ic(i)}</span><h3>{t}</h3><p>{d}</p></li>""" for i, t, d, feat in o["services"])
        also = "".join(f"<li>{a}</li>" for a in o["also"])
        steps = "".join(f'<li><span class="step-num">{n}</span><div><h3>{t}</h3><p>{d.format(org=noun)}</p></div></li>'
                        for n, (t, d) in enumerate(PROPOSAL_STEPS, 1))
        body = f"""
<section class="org-hero teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container org-hero-grid">
    <div class="org-hero-text">
      <nav class="org-tabs" aria-label="Organisation types">{tabs}</nav>
      <h1>{o['title']}</h1>
      <p class="org-audience">{o['audience']}</p>
      <p class="org-intro">{o['intro']}</p>
      <div class="org-actions"><a class="btn btn-lime" href="#proposal">Request a proposal {ic("arrow-right")}</a>
        <a class="btn btn-outline-light" href="tel:{tel}">{ic("phone")}Call {tel_label}</a></div>
    </div>
    <div class="org-photos">
      <div class="org-photo main"><img src="{main_src}" alt="{main_alt}"></div>
      <div class="org-photo small"><img src="{small_src}" alt="{small_alt}"></div>
    </div>
  </div>
</section>
<section class="section">
  <div class="container">{section_head("What We Provide", o['heading'])}
    <ul class="svc-grid reveal">{cards}</ul>
    <div class="also reveal"><span class="also-label">{ic("sparkles")}Also available</span><ul>{also}</ul></div>
  </div>
</section>
<section class="section section-soft" id="proposal">
  <div class="container proposal-grid">
    <div class="proposal-side reveal">
      <p class="eyebrow">Request a Proposal</p>
      <h2>Let's plan support for your {noun}</h2>
      <p>Tell us about your {noun} and what you need, and we'll get back to you with a proposal.</p>
      <ol class="steps">{steps}</ol>
      <p class="proposal-contact">Prefer to talk? Call <a href="tel:{tel}">{tel_label}</a> or email <a href="mailto:{SITE['email']}">{SITE['email']}</a>.</p>
    </div>
    <div class="form-card reveal">{proposal_form("op", o)}</div>
  </div>
</section>"""
        page(f"services/{o['slug']}/index.html", f"{o['title']} — Vishakha Foundation", body, active="/services")


# ------------------------------------------------------------------ log in / sign up and My Account
def profile_fields(idp):
    return f"""
          <div class="field full"><label for="{idp}-name">Full name</label><input id="{idp}-name" name="name" autocomplete="name" required></div>
          <div class="field full"><label for="{idp}-email">Email <span class="opt">(optional)</span></label><input id="{idp}-email" name="email" type="email" autocomplete="email"></div>
          <div class="field"><label for="{idp}-age">Age</label><input id="{idp}-age" name="age" type="number" inputmode="numeric" min="5" max="110" required></div>
          <div class="field"><label for="{idp}-gender">Gender <span class="opt">(optional)</span></label><select id="{idp}-gender" name="gender"><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></div>
          <div class="field full"><label for="{idp}-occ">Occupation <span class="opt">(optional)</span></label><input id="{idp}-occ" name="occupation" placeholder="e.g. Student, Teacher, Engineer"></div>"""


def build_login():
    points = "".join(f'<li><span class="pt-icon">{ic(i)}</span><span><strong>{t}</strong>{d}</span></li>' for i, t, d in LOGIN["points"])
    boxes = "".join(f'<input class="otp-box" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="{"one-time-code" if n == 0 else "off"}" aria-label="Digit {n + 1} of 6">'
                    for n in range(6))
    body = f"""
<section class="auth-page teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container auth-grid">
    <div class="auth-intro">
      <p class="eyebrow">Your Account</p>
      <h1>{LOGIN['title']}</h1>
      <p class="auth-lead">{LOGIN['lead']}</p>
      <ul class="auth-points">{points}</ul>
    </div>
    <div class="auth-card" data-auth-card>
      {"" if SITE.get("accounts") == "live" else f'<p class="preview-note">{ic("info")}<span>{LOGIN["preview"]}</span></p>'}
      <form class="auth-step" data-step="phone" novalidate>
        <h2>Welcome</h2>
        <p class="auth-sub">Enter your mobile number to log in, or to create an account if you're new.</p>
        <label class="auth-label" for="auth-phone">Mobile number</label>
        <div class="phone-field"><span class="cc">+91</span><input id="auth-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="98765 43210" required></div>
        <p class="field-error" data-error role="alert"></p>
        <button class="btn btn-teal btn-block" type="submit">Get OTP {ic("arrow-right")}</button>
        <p class="auth-fine">By continuing, you agree to our <a href="/terms">Terms of Service</a> and <a href="/privacy">Privacy Policy</a>.</p>
      </form>
      <form class="auth-step" data-step="otp" novalidate hidden>
        <button class="back-btn" type="button" data-change>{ic("arrow-left")}Change number</button>
        <h2>Enter the code</h2>
        <p class="auth-sub">We've sent a 6-digit code {"on WhatsApp " if SITE.get("accounts") == "live" else ""}to <strong data-phone-label></strong>.</p>
        <div class="otp-boxes" role="group" aria-label="6-digit code">{boxes}</div>
        <p class="preview-code" data-preview-code hidden></p>
        <p class="field-error" data-error role="alert"></p>
        <button class="btn btn-teal btn-block" type="submit">Verify and continue</button>
        <p class="auth-resend"><span data-timer></span><button class="link-btn" type="button" data-resend hidden>Resend code</button></p>
      </form>
      <form class="auth-step" data-step="profile" novalidate hidden>
        <h2>Tell us about yourself</h2>
        <p class="auth-sub">This helps your expert prepare for your first session. You can change it later.</p>
        <div class="form-grid">{profile_fields("pf")}
        </div>
        <p class="minor-note" data-minor hidden>{ic("info")}<span>As you're under 18, we'll need consent from a parent or guardian before your first session. We'll contact you about this.</span></p>
        <label class="check"><input type="checkbox" name="consent" required><span>I agree to the <a href="/terms" target="_blank">Terms of Service</a> and <a href="/privacy" target="_blank">Privacy Policy</a>.</span></label>
        <p class="field-error" data-error role="alert"></p>
        <button class="btn btn-teal btn-block" type="submit">Create my account</button>
      </form>
    </div>
  </div>
</section>"""
    page("login/index.html", "Log In or Sign Up — Vishakha Foundation", body, scripts=["/assets/js/login.js"], gate="guest", noindex=True)


def build_account():
    data = [dict(slug=e["slug"], name=e["name"], role=e["role"], photo=photo(e)) for e in EXPERTS]
    tel_label, tel = SITE["phones"][0]
    body = f"""
<section class="account-hero teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container account-head">
    <div class="account-id"><span class="initials" data-initials aria-hidden="true"></span>
      <div><p class="eyebrow">My Account</p><h1 data-hello>Hello</h1><p class="account-phone" data-phone></p></div></div>
    <div class="account-actions"><a class="btn btn-lime" href="/book">{ic("calendar-check")}Book a session</a>
      <button class="btn btn-outline-light" type="button" data-logout>{ic("log-out")}Log out</button></div>
  </div>
</section>
<section class="section account-body">
  <div class="container">
    <div class="preview-banner" data-preview-banner>{ic("info")}<p>{ACCOUNT['preview']}</p><button class="link-btn" type="button" data-sample></button></div>
    <ul class="account-stats">
      <li><span class="stat-icon">{ic("calendar")}</span><span><b data-count="all">0</b>Booked sessions</span></li>
      <li><span class="stat-icon">{ic("calendar-check")}</span><span><b data-count="upcoming">0</b>Upcoming</span></li>
      <li><span class="stat-icon">{ic("history")}</span><span><b data-count="past">0</b>Past</span></li>
    </ul>
    <div class="account-grid">
      <div class="sessions-card">
        <div class="tabs" role="tablist" aria-label="Sessions">
          <button type="button" role="tab" id="tab-upcoming" aria-controls="panel-upcoming" aria-selected="true" data-tab="upcoming">Upcoming <span data-count="upcoming">0</span></button>
          <button type="button" role="tab" id="tab-past" aria-controls="panel-past" aria-selected="false" tabindex="-1" data-tab="past">Past <span data-count="past">0</span></button>
        </div>
        <div class="tab-panel" role="tabpanel" id="panel-upcoming" aria-labelledby="tab-upcoming" data-panel="upcoming"></div>
        <div class="tab-panel" role="tabpanel" id="panel-past" aria-labelledby="tab-past" data-panel="past" hidden></div>
      </div>
      <aside class="profile-panel">
        <div class="profile-head"><h2>Profile</h2><button class="link-btn" type="button" data-edit>{ic("pencil")}Edit</button></div>
        <dl class="info-list" data-profile-view></dl>
        <form class="profile-form" data-profile-form novalidate hidden>
          <div class="form-grid">{profile_fields("ap")}
          </div>
          <p class="field-error" data-error role="alert"></p>
          <div class="form-row-actions"><button class="btn btn-teal btn-sm" type="submit">Save changes</button><button class="btn btn-outline btn-sm" type="button" data-cancel>Cancel</button></div>
        </form>
        <div class="help-box"><h3>Need to reschedule or cancel?</h3>
          <p>Call <a href="tel:{tel}">{tel_label}</a> or email <a href="mailto:{SITE['email']}" data-help-email>{SITE['email']}</a>. To change your mobile number, please contact us.</p></div>
      </aside>
    </div>
  </div>
</section>"""
    head = f"\n<script>window.VF_EXPERTS = {json.dumps(data)};</script>"
    page("account/index.html", "My Account — Vishakha Foundation", body, scripts=["/assets/js/account.js"], extra_head=head, gate="auth", noindex=True)


# ------------------------------------------------------------------ Blog
BLOG_DIR = pathlib.Path(__file__).parent / "blog"
CATS = {k: (label, icon) for k, label, icon in BLOG["categories"]}


def read_posts():
    """tools/blog/<slug>.md: front matter (title, category, author, date, icon, summary) then Markdown."""
    posts = []
    for f in sorted(BLOG_DIR.glob("*.md")):
        _, front, body = f.read_text().split("---", 2)
        meta = dict(line.split(": ", 1) for line in front.strip().splitlines())
        assert meta["category"] in CATS, f"{f.name}: unknown category {meta['category']}"
        a = meta.get("author", "team")
        if a == "team":
            name, role = BLOG["team_author"]
            av = '<span class="by-avatar logo"><img src="/assets/images/brand/logo-wings-160.png" alt=""></span>'
        else:
            e = E[a]
            name, role = e["name"], e["role"]
            img = f'<img src="{photo(e)}" alt="">' if photo(e) else ic("user")
            av = f'<span class="by-avatar">{img}</span>'
        day = datetime.date.fromisoformat(meta["date"])
        posts.append(dict(meta, slug=f.stem, author_name=name, author_role=role, avatar=av,
                          date_label=f"{day.day} {day:%b %Y}", read=max(1, round(len(re.findall(r"\w+", body)) / 200)),
                          html=markdown.markdown(body, extensions=["sane_lists"])))
    return sorted(posts, key=lambda x: x["date"], reverse=True)


def post_card(x):
    label, icon = CATS[x["category"]]
    return f"""
      <li class="post-card" data-cat="{x['category']}"><a href="/blog/{x['slug']}">
        <span class="post-cover cover-{x['category']}"><span class="cover-icon">{ic(x.get('icon') or icon)}</span></span>
        <span class="post-body"><span class="post-cat">{label}</span><h3>{esc(x['title'])}</h3><span class="post-sum">{esc(x['summary'])}</span>
          <span class="post-meta">{x['author_name']} · {x['read']} min read</span></span></a></li>"""


def blog_data():
    """What the blog templates (tools/shared/blog-render.js) need: wording, categories and authors."""
    def person(name, role, img, **extra):
        return dict(name=name, role=role, photo=re.search('"(.*)"', version_assets(f'src="{img}"')).group(1) if img else None, **extra)
    return {
        "name": SITE["name"], "site": f"https://{SITE['website']}", "image": "/assets/images/hero/hero-workshop.jpg", "lead": BLOG["lead"],
        "order": [k for k, _, _ in BLOG["categories"]],
        "cats": {k: {"label": label, "icon": icon, "empty": BLOG["empty"].get(k, "No articles in this category yet.")} for k, label, icon in BLOG["categories"]},
        "authors": {"team": person(*BLOG["team_author"], "/assets/images/brand/logo-wings-160.png", logo=True),
                    **{e["slug"]: person(e["name"], e["role"], photo(e)) for e in EXPERTS}},
    }


def write_blog_function():
    """api/_blog-data.js: the page around the articles, and the starter articles (shown if the database can't be reached)."""
    starters = [dict(slug=x["slug"], title=x["title"], summary=x["summary"], category=x["category"], author=x.get("author", "team"), cover=None,
                     icon=x.get("icon"), words=len(re.findall(r"\S+", re.sub(r"<[^>]*>", " ", x["html"]))), published_at=f"{x['date']}T04:30:00+00:00", body=x["html"])
                for x in read_posts()]
    data = dict(blog_data(), db={"url": SITE["supabase"]["project"], "key": SITE["supabase"]["key"]},
                hero=page_hero(BLOG["title"], BLOG["lead"], eyebrow="Blog", cls="compact"), moreHead=section_head(None, "More from the blog"),
                posts=starters, page=render("%%HEAD%%", "%%BODY%%", active="/blog"))
    (ROOT / "api").mkdir(exist_ok=True)
    (ROOT / "api" / "_blog-data.js").write_text("// Generated by tools/build_site.py: don't edit here.\nmodule.exports = "
                                                + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")


def build_blog():
    write_blog_function()
    posts = read_posts()
    chips = '<button class="cat-chip" type="button" aria-pressed="true" data-filter="all">All</button>' + "".join(
        f'<button class="cat-chip" type="button" aria-pressed="false" data-filter="{k}">{ic(i)}{label}</button>' for k, label, i in BLOG["categories"])
    empties = "".join(f'<p class="blog-empty" data-empty="{k}" hidden>{BLOG["empty"].get(k, "No articles in this category yet.")}</p>'
                      for k, _, _ in BLOG["categories"])
    body = f"""{page_hero(BLOG['title'], BLOG['lead'], eyebrow="Blog", cls="compact")}
<section class="section section-page">
  <div class="container">
    <div class="cat-chips" role="group" aria-label="Filter articles">{chips}</div>
    <ul class="post-grid" data-posts>{''.join(post_card(x) for x in posts)}</ul>
    {empties}
  </div>
</section>"""
    page("blog/index.html", "Blog — Vishakha Foundation", body, active="/blog")
    for x in posts:
        label, _ = CATS[x["category"]]
        more = [y for y in posts if y is not x][:3]
        more_html = f"""
<section class="section section-soft">
  <div class="container">{section_head(None, "More from the blog")}
    <ul class="post-grid">{''.join(post_card(y) for y in more)}</ul>
  </div>
</section>""" if more else ""
        body = f"""
<section class="article-hero teal-surface">
  <span class="glow"></span><span class="glow g2"></span>
  <div class="container article-head">
    <p class="crumbs"><a href="/blog">{ic("arrow-left")}Blog</a><span class="post-cat on-dark">{label}</span></p>
    <h1>{esc(x['title'])}</h1>
    <p class="article-sum">{esc(x['summary'])}</p>
    <div class="byline">{x['avatar']}<span><strong>{x['author_name']}</strong><small>{x['date_label']} · {x['read']} min read</small></span></div>
  </div>
</section>
<section class="section">
  <div class="container article-wrap">
    <article class="prose">{x['html']}</article>
    <aside class="article-cta"><div><h2>Want to talk to someone?</h2><p>Book a confidential session with one of our psychologists, by video or voice call.</p></div>
      <a class="btn btn-teal" href="/book">Book a session {ic("arrow-right")}</a></aside>
    <div class="author-box">{x['avatar']}<div><p class="eyebrow">Written by</p><h2>{x['author_name']}</h2><p>{x['author_role']}</p></div></div>
  </div>
</section>{more_html}"""
        page(f"blog/{x['slug']}/index.html", f"{x['title']} — Vishakha Foundation", body, active="/blog")


def build_book():
    def strength(e, words):  # how many of the expert's expertise lines (or role) mention an area
        return sum(any(w in line.lower() for w in words) for line in e.get("expertise", []) + [e["role"]])
    data = [dict(slug=e["slug"], name=e["name"], role=e["role"], photo=photo(e), years=e.get("years"), fee=e.get("fee"),
                 voice_fee=e.get("voice_fee"), modes=modes_of(e),
                 languages=e.get("languages") or [], tags={k: strength(e, words) for k, _, words in EXPERTISE_AREAS if strength(e, words)})
            for e in EXPERTS]
    areas = [(k, label) for k, label, _ in EXPERTISE_AREAS if any(k in d["tags"] for d in data)]
    concern_opts = "".join(f'<option value="{k}">{label}</option>' for k, label in areas)
    langs = sorted({l for e in EXPERTS for l in (e.get("languages") or [])}, key=lambda l: (l not in ("English", "Hindi"), l))
    lang_opts = "".join(f"<option>{l}</option>" for l in langs)
    modes = [("video", "Video Call", "A face-to-face session over secure video, so your expert can read body language and non-verbal cues. Confidentiality is guaranteed."),
             ("phone", "Voice Call", f"Choose this if your internet is not great. Your expert calls you for a one-on-one conversation. Confidentiality is guaranteed.")]
    live = SITE.get("accounts") == "live"
    slot_note = ("These are the expert's real open times, in Indian time (IST). Your time is held for 10 minutes while you pay."
                 if live else "These are the expert's open times, in Indian time (IST). Choosing one sends a request: our team confirms your session by call or email.")
    mode_html = "".join(f"""
        <li class="mode" data-mode="{k}">
          <div class="mode-head"><p class="mode-price" data-price>&#8377; &mdash;</p>
            <div><h3>{t}</h3><p class="dur">{SESSION_LENGTH}</p><p class="desc">{d}</p></div>
            <button class="btn btn-teal" type="button" aria-pressed="false">Select</button></div>
          <div class="slots"><div class="dates" role="tablist" aria-label="Choose a date"></div>
            <p class="slot-hint">Please select a date first</p><ul class="times"></ul>
            <p class="slot-note">{slot_note}</p></div>
        </li>""" for k, t, d in modes)
    concern_names = "".join(f"<option>{label}</option>" for _, label in areas)
    steps = (f"""    <div class="book-step" data-step="details" hidden>
      <button class="back-btn" type="button" data-back-to="mode">{ic("arrow-left")}Back</button>
      <div class="details-card pay-card">
        <h2>Confirm and pay</h2>
        <ul class="pay-summary" data-pay-summary></ul>
        <p class="pay-person" data-person></p>
        <form class="pay-form" data-pay-form novalidate>
          <div class="form-grid">
            <div class="field full"><label for="p-concern">What would you like help with? <span class="opt">(optional)</span></label>
              <select id="p-concern" name="concern"><option value="">Choose a topic</option>{concern_names}</select></div>
            <div class="field full"><label for="p-note">Anything you'd like your expert to know? <span class="opt">(optional)</span></label>
              <textarea id="p-note" name="note" maxlength="2000"></textarea></div>
          </div>
          <label class="check"><input type="checkbox" name="agree" required><span>I agree to the <a href="/terms" target="_blank">Terms of Service</a> and the <a href="/cancellation-refund" target="_blank">Cancellation &amp; Refund Policy</a>.</span></label>
          <p class="field-error" data-error role="alert"></p>
          <button class="btn btn-teal btn-lg btn-block" type="submit" data-pay>Pay and confirm</button>
          <p class="pay-fine">{ic("lock-keyhole")}<span>Secure payment by Razorpay: UPI, cards, net banking or wallets. Your time is held for 10 minutes while you pay.</span></p>
        </form>
      </div>
    </div>
    <div class="book-step" data-step="done" hidden>
      <div class="details-card done-card" tabindex="-1"><span class="circle">{ic("check")}</span><h2 data-done-title>Your session is booked</h2>
        <p data-done-text></p>
        <div class="done-actions"><a class="btn btn-teal" href="/account">{ic("circle-user-round")}View My Account</a><a class="btn btn-outline" href="/">Back to home</a></div></div>
    </div>
""" if live else f"""    <div class="book-step" data-step="details" hidden>
      <button class="back-btn" type="button" data-back-to="mode">{ic("arrow-left")}Back</button>
      <div class="details-card">
        <h2>Almost there</h2><p class="summary" data-summary></p>
        <form name="booking" method="POST" data-netlify="true" netlify-honeypot="bot-field" data-netlify-form data-booking-form data-prefill data-mail-to="{SITE['email']}" data-mail-subject="Session request">
          <input type="hidden" name="form-name" value="booking"><p hidden><label>Leave empty <input name="bot-field"></label></p>
          <input type="hidden" name="expert"><input type="hidden" name="mode"><input type="hidden" name="fee"><input type="hidden" name="date"><input type="hidden" name="time">
          <div class="form-grid">{person_fields()}
            <div class="field full"><label for="f-note">Anything you'd like your expert to know? (optional)</label><textarea id="f-note" name="message"></textarea></div>
          </div>
          <div class="form-actions"><button class="btn btn-teal btn-lg" type="submit">Request this session</button></div>
        </form>
      </div>
    </div>
    <div class="book-step" data-step="done" hidden>
      <div class="details-card done-card" tabindex="-1"><span class="circle">{ic("check")}</span><h2>Request saved</h2>
        <p>We've added it to My Account as <strong>Awaiting confirmation</strong>. Our team will confirm the time by phone or email.</p>
        <p class="done-mail" data-done-mail hidden>Your email app should have opened with the request to <strong>{SITE['email']}</strong>.
          Please press send so our team receives it. If it didn't open, <a data-mail-link href="mailto:{SITE['email']}">open it here</a> or call {SITE['phones'][0][0]}.</p>
        <div class="done-actions"><a class="btn btn-teal" href="/account">{ic("circle-user-round")}View My Account</a><a class="btn btn-outline" href="/">Back to home</a></div></div>
    </div>
""")
    body = f"""{page_hero("Book Your Session", "Fix a one-on-one, confidential session with a Vishakha Foundation expert.")}
<section class="section section-page">
  <div class="container book-wrap">
    <div class="book-step" data-step="choose">
      <div class="choice-grid">
        <button class="choice" type="button" data-go="auto"><span class="circle">{ic("heart-handshake")}</span><span class="title">Let us select the right expert</span>
          <span class="text">Tell us what you'd like help with, and we'll suggest experts who work with it. You choose who to talk to.</span><span class="go">CONTINUE</span></button>
        <a class="choice" href="/team"><span class="circle">{ic("user-search")}</span><span class="title">Select your expert</span>
          <span class="text">Browse all our experts, read their profiles and choose the one you'd like to speak with.</span><span class="go">CONTINUE</span></a>
      </div>
    </div>
    <div class="book-step" data-step="match" hidden>
      <button class="back-btn" type="button" data-back-to="choose">{ic("arrow-left")}Back</button>
      <div class="details-card match-box">
        <h2>What would you like help with?</h2>
        <p class="summary">Choose your main concern, and we'll suggest experts who work with it.</p>
        <form class="match-form" data-match-form novalidate>
          <div class="match-fields">
            <div class="field"><label for="m-main">Main concern</label>
              <select id="m-main" name="main" required><option value="" selected disabled>Select a concern</option>{concern_opts}</select></div>
            <div class="field"><label for="m-also">Anything else? <span class="opt">(optional)</span></label>
              <select id="m-also" name="also"><option value="">Nothing else</option>{concern_opts}</select></div>
            <div class="field"><label for="m-lang">Preferred language <span class="opt">(optional)</span></label>
              <select id="m-lang" name="lang"><option value="">Any language</option>{lang_opts}</select></div>
          </div>
          <p class="field-error" data-error role="alert"></p>
          <div class="match-submit"><button class="btn btn-teal" type="submit">Show matching experts {ic("arrow-right")}</button></div>
        </form>
      </div>
      <div class="match-results" data-match-results hidden>
        <h3 class="match-title" data-results-title tabindex="-1"></h3>
        <p class="match-note" data-results-note hidden></p>
        <ul class="match-list" data-match-list></ul>
        <button class="link-btn match-more" type="button" data-more hidden></button>
      </div>
      <p class="match-fallback">Not sure? <button class="link-btn" type="button" data-auto>Let us assign the best available expert</button></p>
    </div>
    <div class="book-step" data-step="mode" hidden>
      <button class="back-btn" type="button" data-back-to="auto">{ic("arrow-left")}Back</button>
      <div class="chosen-expert" data-chosen hidden></div>
      <h2 class="step-title caps">Choose your mode of contact</h2>
      <p class="price-note" data-price-note hidden>{ic("indian-rupee")}<span>Fees depend on the expert we assign, so a range is shown for each session type. We'll confirm the exact fee with your session time. <a href="/pricing" target="_blank" rel="noopener">See all fees</a></span></p>
      <ul class="modes">{mode_html}</ul>
      <div class="step-actions"><button class="btn btn-teal" type="button" data-continue disabled>Continue</button></div>
    </div>
{steps}
  </div>
</section>"""
    head = (f"\n<script>window.VF_EXPERTS = {json.dumps(data)};window.VF_AREAS = {json.dumps(dict(areas))};"
            f"window.VF_HELP_PHONE = {json.dumps(SITE['phones'][0][0])};</script>")
    # db=True: the dates and times come from the experts' open slots in the database (both modes).
    page("book/index.html", "Book a Session — Vishakha Foundation", body, scripts=["/assets/js/book-live.js" if live else "/assets/js/book.js"],
         extra_head=head, gate="auth", noindex=True, db=True)


def tags_for(e):
    """Expertise-filter keys for an expert, from their expertise lines and role (see EXPERTISE_AREAS)."""
    text = " ".join(e.get("expertise", []) + [e["role"]]).lower()
    return [k for k, _, words in EXPERTISE_AREAS if any(w in text for w in words)]


def expert_facts(e):
    """The facts shown for every expert: session fee, experience, languages, earliest available time."""
    tba = '<span class="tba">To be added</span>'
    langs = ", ".join(e["languages"]) if e.get("languages") else None
    return [("indian-rupee", "Session fee", fee_text(e)), ("briefcase", "Experience", e.get("years")),
            ("languages", "Languages", langs), ("calendar-check", "Earliest available", e.get("next_available"))], tba


def next_hook(e, label, value):
    """Wrap the "Earliest available" value so main.js can replace it with the expert's next open time."""
    return f'<span data-next="{e["slug"]}">{value}</span>' if label == "Earliest available" else value


def expert_card(e, order):
    facts, tba = expert_facts(e)
    lis = "".join(f'<li>{ic(i)}<span><b>{k}</b>{next_hook(e, k, v or tba)}</span></li>' for i, k, v in facts)
    summary = " · ".join(e["expertise"][:3]) if e.get("expertise") else PLACEHOLDER_SUMMARY
    search = " ".join([e["name"], e["role"]] + e.get("expertise", [])).lower()
    return f"""
      <li class="expert-card" data-name="{esc(e['name'])}" data-search="{esc(search)}" data-tags="{' '.join(tags_for(e))}" data-order="{order}"><article style="display:contents">
        <div class="expert-main"><div class="expert-top">{avatar(e)}<div><h3>{e['name']}</h3><p class="role">{e['role']}</p></div></div>
          <p class="expert-sum">{esc(summary)}</p><ul class="expert-facts">{lis}</ul></div>
        <div class="expert-actions"><a href="/team/{e['slug']}">View Profile</a><a href="/book?expert={e['slug']}">Book a Session</a></div>
      </article></li>"""


def build_team():
    cards = "".join(expert_card(e, i) for i, e in enumerate(EXPERTS))
    counts = {k: sum(k in tags_for(e) for e in EXPERTS) for k, _, _ in EXPERTISE_AREAS}
    options = "".join(f'<option value="{k}">{label} ({counts[k]})</option>' for k, label, _ in EXPERTISE_AREAS if counts[k])
    body = f"""{page_hero("Our Experts", TEAM_INTRO, eyebrow=None, cls="tight")}
<section class="section section-page">
  <div class="container">
    <div class="toolbar">
      <label class="search"><span class="sr-only">Search by name or expertise</span>{ic("search")}
        <input type="search" placeholder="Search by name or expertise" data-expert-search></label>
      <div class="sort">
        <label class="expertise-pick">{ic("sparkles")}<span class="sr-only">Filter by expertise</span>
          <select data-expertise><option value="">Expertise: all areas</option>{options}</select>{ic("chevron-down", "icon caret")}</label>
        <button type="button" data-sort="name" aria-pressed="false">Name A–Z</button>
      </div>
    </div>
    <ul class="experts" data-experts>
      <li class="expert-card match-card"><div class="expert-main"><span class="circle">{ic("heart-handshake")}</span><h3>Don't worry!</h3>
        <p>Not sure who to pick? We'll connect you to the best person available now.</p></div>
        <div class="expert-actions"><a href="/book?match=auto">Book a Session</a></div></li>{cards}
    </ul>
    <p class="empty-state">No experts match your search. Try another area, or <a href="/book?match=auto">let us match you</a>.</p>
  </div>
</section>
{cta_band()}"""
    page("team/index.html", "Our Experts — Vishakha Foundation", body, db=True)


def build_profiles():
    for e in EXPERTS:
        facts, tba = expert_facts(e)
        dl = "".join(f"<div>{ic(i)}<div><dt>{k}</dt><dd>{next_hook(e, k, v or tba)}</dd></div></div>" for i, k, v in facts)
        about = "".join(f"<p>{p}</p>" for p in e.get("about", PLACEHOLDER_ABOUT))
        mine = set(tags_for(e))
        others = [x for x in EXPERTS if x["slug"] != e["slug"]]
        similar = sorted(others, key=lambda x: -len(mine & set(tags_for(x))))[:3]  # stable: ties keep the page order
        sim = "".join(f'<li><a href="/team/{x["slug"]}">{avatar(x)}<span><strong>{x["name"]}</strong><small>{x["role"]}</small></span></a></li>' for x in similar)
        first = e["name"].replace("Dr. ", "").split()[0]
        expertise = ('<ul class="skill-list">' + "".join(f"<li>{esc(x)}</li>" for x in e["expertise"]) + "</ul>"
                     if e.get("expertise") else '<ul class="skill-list"><li class="tba">To be added</li></ul>')
        education = ('<ul class="dot-list">' + "".join(f"<li>{esc(x)}</li>" for x in e["education"]) + "</ul>"
                     if e.get("education") else '<ul class="dot-list"><li class="tba">To be added</li></ul>')
        approaches = ('<ul class="skill-list">' + "".join(f"<li>{esc(x)}</li>" for x in e["approaches"]) + "</ul>") if e.get("approaches") else ""
        f = fees(e)
        fee_panel = ""
        if f:
            fee_rows = "".join(f'<li><span class="fee-mode">{ic(i)}<span><strong>{t}</strong><small>{SESSION_LENGTH}</small></span></span>'
                               f'<span class="fee-amt">{inr(v)}</span></li>' for i, t, v in (("video", "Video call", f[0]), ("phone-call", "Voice call", f[1])) if v)
            fee_panel = (f'<ul class="fee-list">{fee_rows}</ul><p class="fee-note">Per session. '
                         f'<a href="/pricing">All fees</a> · <a href="/cancellation-refund">Cancellation &amp; Refund Policy</a></p>')

        def panel(icon, title, inner):
            return f'<section class="panel reveal"><h2><span class="tile">{ic(icon)}</span>{title}</h2>{inner}</section>'
        summary = " · ".join(e["expertise"][:3]) if e.get("expertise") else PLACEHOLDER_SUMMARY
        body = f"""
<section class="profile-hero teal-surface"><span class="glow"></span>
  <div class="container"><a class="back-link" href="/team">{ic("arrow-left")}View All Experts</a></div>
</section>
<div class="container profile-wrap">
  <div class="profile-card">
    {avatar(e)}
    <div><h1>{e['name']}</h1><p class="role">{e['role']}</p>
      <p class="summary">{esc(summary)}</p>
      <div class="profile-actions"><a class="btn btn-teal" href="/book?expert={e['slug']}">{ic("calendar")}Book a Session</a></div></div>
    <dl class="facts">{dl}</dl>
  </div>
  <div class="profile-body">
    <div>
      {panel("sparkles", "Areas of Expertise", expertise)}
      {panel("indian-rupee", "Session Fees", fee_panel) if fee_panel else ""}
      {panel("award", "About " + first, about)}
      {panel("heart-handshake", "Therapies &amp; Approaches", approaches) if approaches else ""}
      {panel("graduation-cap", "Education &amp; Training", education)}
    </div>
    <aside class="panel similar"><h2>Similar Experts</h2><ul>{sim}</ul></aside>
  </div>
</div>"""
        page(f"team/{e['slug']}/index.html", f"{e['name']} — Vishakha Foundation", body, db=True)


def build_404():
    body = f"""{page_hero("Page not found", "The page you're looking for doesn't exist or has moved.")}
<section class="section"><div class="container" style="text-align:center"><a class="btn btn-teal btn-lg" href="/">Back to home</a></div></section>"""
    page("404.html", "Page not found — Vishakha Foundation", body)


def build_admin():
    """The admin page, in a folder of its own. Sources: tools/admin/ and tools/shared/. Nothing else on the site mentions it."""
    base = SITE["admin_path"]
    dest = OUT / base
    shutil.rmtree(dest, ignore_errors=True)
    dest.mkdir(parents=True)

    def put(src):
        data = src.read_bytes()
        (dest / src.name).write_bytes(data)
        return f"/{base}/{src.name}?v={hashlib.md5(data).hexdigest()[:8]}"

    def asset(url):
        return re.search('"(.*)"', version_assets(f'src="{url}"')).group(1)
    tools = pathlib.Path(__file__).parent
    css, boot = put(tools / "admin" / "app.css"), put(tools / "admin" / "boot.js")
    scripts = [asset("/assets/js/vf-db.js")] + [put(tools / f) for f in ("shared/clean-html.js", "shared/blog-render.js", "admin/word-file.js", "admin/app.js", "admin/editor.js")]
    sb = SITE["supabase"]
    data = {
        "db": {"url": sb["url"], "key": sb["key"], "tz": SITE["timezone"][0], "tzOffset": SITE["timezone"][2], "store": "vf_admin_session", "tab": True},
        "logo": asset("/assets/images/brand/logo-wings.webp"),
        "css": [asset("/assets/css/styles.css"), asset("/assets/css/dark.css")],
        "blog": blog_data(),
        # What each expert's page on the website says, and what is still missing from it
        "experts": {e["slug"]: {
            "name": e["name"], "role": e["role"], "photo": asset(photo(e)) if photo(e) else None, "fee": bool(e.get("fee")),
            "languages": ", ".join(e.get("languages") or []), "years": e.get("years"), "about": bool(e.get("about")),
            "expertise": len(e.get("expertise") or []), "education": len(e.get("education") or [])} for e in EXPERTS},
    }
    sprite = SPRITE.replace('style="display:none"', 'id="sprite" hidden').replace("</svg>", (tools / "admin" / "icons.svg").read_text().strip() + "</svg>")
    (dest / "index.html").write_text(f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#033a3c">
<title>Log in</title>
<link rel="icon" type="image/png" sizes="48x48" href="/assets/images/brand/icon-48.png">
<link rel="stylesheet" href="{css}">
<script type="application/json" id="data">{json.dumps(data, ensure_ascii=False).replace("<", chr(92) + "u003c")}</script>
<script src="{boot}"></script>
{"".join(f'<script src="{s}" defer></script>' for s in scripts)}
</head>
<body>
{sprite}
<div id="app"></div>
<noscript>This page needs JavaScript.</noscript>
</body>
</html>
""")


def write_starters_sql():
    """supabase/blog-starters.sql: the articles in tools/blog/ for the database, so they can be edited on the admin page."""
    q = lambda s: "'" + s.replace("'", "''") + "'"
    rows = ",\n".join(f"  ({q(x['slug'])}, {q(x['title'])}, {q(x['summary'])}, {q(x['category'])}, {q(x.get('author', 'team'))}, {q(x['icon']) if x.get('icon') else 'null'},\n   'published', '{x['date']}T10:00:00+05:30', {q(x['html'])})"
                      for x in reversed(read_posts()))
    (ROOT / "supabase" / "blog-starters.sql").write_text(f"""-- =============================================================================
--  The starter articles (generated from tools/blog/: run python3 tools/build_site.py)
--
--  Run after admin.sql. They are added once: if there is, or ever was, an
--  article in the database, this does nothing, so deleted ones stay deleted.
-- =============================================================================

do $starters$
begin
  if exists (select 1 from public.posts) or exists (select 1 from private.activity where kind like 'post.%') then return; end if;
  insert into public.posts (slug, title, summary, category, author, icon, status, published_at, body) values
{rows};
  update private.activity a set at = p.published_at, detail = a.detail - 'by' from public.posts p where p.id = a.post_id;
end $starters$;
""")


def write_fees_sql():
    """supabase/fees.sql: the experts' fees and session types for the database, so prices charged match the prices shown."""
    def row(e):
        voice = e.get("voice_fee") if "phone" in modes_of(e) else None
        modes = ", ".join(f"'{m}'" for m in modes_of(e))
        return f"  ('{e['slug']}', {e['fee']}::integer, {voice if voice else 'null'}::integer, array[{modes}]::text[])"
    rows = ",\n".join(row(e) for e in EXPERTS if e.get("fee"))
    (ROOT / "supabase" / "fees.sql").write_text(f"""-- =============================================================================
--  Session fees (generated from tools/content.py: run python3 tools/build_site.py)
--
--  Run in Supabase → SQL Editor after changing a fee. Sets each expert's fee in
--  rupees for a video call (fee) and a voice call (voice_fee), and the session
--  types they offer. No voice_fee = video calls only. Experts not yet in the
--  experts table are skipped.
-- =============================================================================

update public.experts e set fee = v.fee, voice_fee = v.voice_fee, modes = v.modes
from (values
{rows}
) as v(slug, fee, voice_fee, modes)
where e.slug = v.slug;

select slug, fee, voice_fee, modes from public.experts order by slug;
""")


if __name__ == "__main__":
    import dark_theme
    dark_theme.generate()  # first, so pages link the current dark.css version
    write_fees_sql()
    write_starters_sql()
    for fn in (build_home, build_about, build_services, build_pricing, build_org_pages, build_contact, build_book, build_login, build_account,
               build_team, build_profiles, build_blog, build_policies, build_expert_login, build_expert_portal, build_session, build_404, build_admin):
        fn()
    (OUT / "netlify.toml").write_text('[build]\n  publish = "."\n\n[[headers]]\n  for = "/assets/*"\n  [headers.values]\n    Cache-Control = "public, max-age=604800"\n')
    print("Built", sum(1 for _ in OUT.rglob("*.html")), "pages into", OUT)
