"""Dark theme for the Vishakha Foundation site.

Reads site/assets/css/styles.css and writes site/assets/css/dark.css: for every rule that uses a light
colour, an override scoped to html[data-theme="dark"] with a matching dark colour, chosen by the colour's
job. Light backgrounds become deep teal surfaces, dark text becomes soft light text, teal text becomes a
brighter teal, light borders become teal-grey lines, and teal shadows become darker shadows. Lime accents,
teal sections and white text on them stay as they are. Hand-tuned rules from tools/dark_extra.css are
added at the end. Run by build_site.py, so a new rule in styles.css gets its dark version automatically.
"""
import colorsys, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "site" / "assets" / "css" / "styles.css"
OUT = ROOT / "site" / "assets" / "css" / "dark.css"
EXTRA = pathlib.Path(__file__).parent / "dark_extra.css"
DARK = 'html[data-theme="dark"]'

# Dark palette (deep teal, so the brand still reads in the dark).
PAGE, SOFT, SURF, SURF_2, LINE = "#071c1d", "#0a2526", "#0e2d2e", "#133637", "#22494a"

BG_MAP = {  # light background -> dark background
    "#ffffff": SURF, "#f9fbfa": PAGE, "#f2f6f5": SOFT, "#e3ecea": SURF_2, "#eef6ea": "#13321f",
    "#eaf6df": "#163522", "#cfe7b6": "#22452a", "#fff8e6": "#2b2713", "#f6e5e4": "#3a1f1d", "#f1d98a": "#4a3f17",
}
FG_MAP = {  # dark text -> light text
    "#0c2c2e": "#ecf5f2", "#4a6260": "#b9ccc8", "#6b7f7d": "#94aaa6", "#3f6e1f": "#aee672", "#4f6664": "#a9beba",
    "#3d5654": "#c4d6d2", "#3d5152": "#c4d6d2", "#466661": "#adc2be", "#4d6361": "#a9beba", "#2c4746": "#cfe0dc",
    "#064b4a": "#8fe0d6", "#2f6b12": "#b4ea7e", "#7d9693": "#8fa7a3", "#8aa3a0": "#86a09c", "#065b5e": "#74d6ca",
    "#054e51": "#74d6ca", "#033a3c": "#dff1ec", "#8a2c25": "#ff9e93", "#7d2a22": "#ff9e93", "#5c4a12": "#f0d78a",
    "#000000": "#ecf5f2",
}
LINE_MAP = {  # light border -> dark border
    "#d8e4e4": LINE, "#d3e2e0": LINE, "#cfdcdb": LINE, "#e3ecea": "#1c4243", "#f1d98a": "#6a5a20",
    "#cfe7b6": "#2f5a2a", "#ffffff": LINE, "#eaf6df": "#2a4d2c", "#f6e5e4": "#5a2a26",
}
# Backgrounds that must stay light in the dark theme (partner logos are drawn for white).
KEEP_BG = ("logo-card", "logo-grid")

BG_PROPS = {"background", "background-color", "background-image"}
FG_PROPS = {"color", "fill", "stroke", "caret-color", "-webkit-text-fill-color", "text-decoration-color", "accent-color"}
SHADOW_PROPS = {"box-shadow", "text-shadow", "filter"}

COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)")


def parse_color(tok):
    if tok.startswith("#"):
        h = tok[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
        a = int(h[6:8], 16) / 255 if len(h) == 8 else 1.0
        return r, g, b, a
    nums = [x.strip() for x in tok[tok.index("(") + 1:-1].replace("/", ",").split(",")]
    r, g, b = (float(x) for x in nums[:3])
    a = float(nums[3]) if len(nums) > 3 else 1.0
    return r, g, b, a


def hexof(r, g, b):
    return "#%02x%02x%02x" % (round(r), round(g), round(b))


def fmt(r, g, b, a):
    return hexof(r, g, b) if a >= 0.999 else f"rgba({round(r)}, {round(g)}, {round(b)}, {round(a, 3):g})"


def lum(r, g, b):
    def ch(c):
        c /= 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def is_lime(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    return 0.2 < h < 0.33 and s > 0.35 and 0.45 < l < 0.8  # real lime accents, not pale lime tints


def shift(r, g, b, lightness, max_sat):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    nr, ng, nb = colorsys.hls_to_rgb(h, lightness, min(s, max_sat))
    return nr * 255, ng * 255, nb * 255


def map_color(tok, kind):
    r, g, b, a = parse_color(tok)
    key = hexof(r, g, b)
    # See-through white is a highlight on teal or photos: it stays.
    if kind in ("bg", "line") and a < 0.999 and lum(r, g, b) > 0.85:
        return tok
    # A faint teal tint on a light card becomes a faint light-teal tint on a dark one.
    if kind == "bg" and a < 0.3 and key in ("#065b5e", "#054e51", "#033a3c", "#0c2c2e"):
        return f"rgba(116, 214, 202, {round(min(a * 1.4, 0.3), 3):g})"
    if kind == "bg":
        if is_lime(r, g, b):
            return tok
        if key in BG_MAP:
            return fmt(*parse_color(BG_MAP[key])[:3], a)
        if lum(r, g, b) > 0.55:
            return fmt(*shift(r, g, b, 0.14, 0.45), a)
        return tok
    if kind == "fg":
        if key in FG_MAP:
            return fmt(*parse_color(FG_MAP[key])[:3], a)
        if lum(r, g, b) < 0.2:
            return fmt(*shift(r, g, b, 0.82, 0.4), a)
        return tok
    if kind == "line":
        if key in LINE_MAP:
            return fmt(*parse_color(LINE_MAP[key])[:3], a)
        if lum(r, g, b) > 0.5 and not is_lime(r, g, b):
            return fmt(*shift(r, g, b, 0.24, 0.3), a)
        return tok
    if kind == "shadow":
        if key in ("#065b5e", "#0c2c2e", "#033a3c", "#03282a"):
            return f"rgba(0, 0, 0, {round(min(a * 3.2, 0.55), 3):g})"
        return tok
    return tok


def split_top(s, sep):
    out, depth, quote, cur = [], 0, None, ""
    for ch in s:
        if quote:
            cur += ch
            if ch == quote:
                quote = None
            continue
        if ch in "\"'":
            quote = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == sep and depth == 0:
            out.append(cur)
            cur = ""
        else:
            cur += ch
    if cur.strip():
        out.append(cur)
    return out


def blocks(css):
    """Yield (prelude, body) for each top-level block."""
    i, n = 0, len(css)
    while i < n:
        j = css.find("{", i)
        if j < 0:
            return
        prelude = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == "{":
                depth += 1
            elif css[k] == "}":
                depth -= 1
            k += 1
        yield prelude, css[j + 1:k - 1]
        i = k


def prefix(sel):
    sel = sel.strip()
    if sel.startswith(":root"):
        return DARK + sel[5:]
    if re.match(r"html\b", sel):
        return DARK + sel[4:]
    return f"{DARK} {sel}"


def resolve(value, vars_):
    for _ in range(4):
        new = re.sub(r"var\((--[\w-]+)(?:\s*,\s*([^()]*))?\)", lambda m: vars_.get(m.group(1), m.group(2) or m.group(0)), value)
        if new == value:
            break
        value = new
    return value


def kind_of(prop):
    if prop in BG_PROPS:
        return "bg"
    if prop in FG_PROPS:
        return "fg"
    if prop.startswith("border") or prop.startswith("outline") or prop == "column-rule":
        return "line"
    if prop in SHADOW_PROPS:
        return "shadow"
    return None


def rule_overrides(selectors, body, vars_):
    decls = []
    for d in split_top(body, ";"):
        if ":" not in d:
            continue
        prop, val = d.split(":", 1)
        decls.append((prop.strip().lower(), val.strip()))
    # Text on a lime (or other kept) background keeps its colour.
    keep_fg = any(kind_of(p) == "bg" and any(is_lime(*parse_color(t)[:3]) for t in COLOR_RE.findall(resolve(v, vars_)))
                  for p, v in decls)
    keep_bg = any(k in selectors for k in KEEP_BG)
    out = []
    for prop, val in decls:
        kind = kind_of(prop)
        if not kind or prop.startswith("--") or (kind == "fg" and keep_fg) or (kind == "bg" and keep_bg):
            continue
        res = resolve(val, vars_)
        new = COLOR_RE.sub(lambda m: map_color(m.group(0), kind), res)
        if new != res:
            out.append(f"{prop}: {new}")
    if not out:
        return ""
    sels = ", ".join(prefix(s) for s in split_top(selectors, ","))
    return f"{sels} {{ {'; '.join(out)}; }}\n"


def generate():
    css = re.sub(r"/\*.*?\*/", "", SRC.read_text(), flags=re.S)
    vars_ = {}
    for prelude, body in blocks(css):
        if prelude == ":root":
            for d in split_top(body, ";"):
                if ":" in d:
                    k, v = d.split(":", 1)
                    vars_[k.strip()] = v.strip()
    parts = []
    for prelude, body in blocks(css):
        if prelude.startswith(("@keyframes", "@-webkit-keyframes", "@font-face")):
            continue
        if prelude.startswith(("@media", "@supports")):
            inner = "".join(rule_overrides(p, b, vars_) for p, b in blocks(body) if not p.startswith("@"))
            if inner:
                parts.append(f"{prelude} {{\n{inner}}}\n")
            continue
        parts.append(rule_overrides(prelude, body, vars_))
    head = ("/* Dark theme. Generated by tools/dark_theme.py from styles.css (do not edit by hand);\n"
            "   hand-tuned rules are in tools/dark_extra.css and come last. */\n")
    OUT.write_text(head + "".join(parts) + "\n/* ---- hand-tuned ---- */\n" + EXTRA.read_text())
    return OUT


if __name__ == "__main__":
    print(generate())
