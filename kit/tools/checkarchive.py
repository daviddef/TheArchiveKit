#!/usr/bin/env python3
"""The end-to-end test all the family archives share.

Every check here exists because the thing it tests actually broke on a LIVE
site at least once. None of them reads the source: they read site/dist, which
is the only thing a visitor ever sees, and which is where all three of the
worst failures were invisible from the source.

  links        a hand-written href rotted when a slug changed          (73 dead on Defranceski)
  anchors      a #fragment pointed at a section that had been renamed
  ambiguous    two sections on one page carried the SAME id, so every link to
               that fragment silently landed on whichever came first. The
               anchor check could not see it: it asked "does this id exist"
               of a SET, and a duplicate answers yes. Booyzen shipped two
               <h2 id="pow-1901"> and 14 links meaning the second one
  contents     a page promising a contents list quietly grew a section it did not list
  searchindex  search shipped broken on THREE archives at once: the index
               lived in src/data and the shared component fetches
               /searchindex.json, so the page loaded and found nothing
  ring         an archive linked to itself, or dropped a sibling
  evidence     the five confidence words drifted to nine across the seven sites
  counter      the visit counter rendered "0times read" — Astro strips the
               whitespace between two adjacent spans
  titles       a page shipped with no <title> and was unfindable
  images       an <img src> pointed at nothing
  nogithub     the Kit's What's new wrote a hidden raw.githubusercontent.com address into
               every /whats-new/ page (data-main, read by an inline script), so a page of
               a site that shows no link to GitHub still reached github.com

Usage:  python3 checkarchive.py [--dist site/dist] [--base /TheX] [--strict]
Exit 1 on any failure, so it can gate a deploy.
"""
import os, re, sys, json, html, argparse, collections
from urllib.parse import unquote
import os.path as _p, sys as _sys
_sys.path.insert(0, _p.dirname(_p.abspath(__file__)))
import outdir as _outdir  # ARCHIVE_OUT beats --dist; see kit/tools/outdir.py
import wnolder as _wnolder  # the older days of /whats-new/ are in files, and a link to one is not broken (kit/tools/wnolder.py)


CANON = {"documented", "probable", "inferred", "family", "disputed"}
ASSET = (".css", ".js", ".mjs", ".png", ".jpg", ".jpeg", ".svg", ".xml", ".ico",
         ".webp", ".json", ".pdf", ".txt", ".gif", ".avif", ".woff", ".woff2", ".mp4")


def fingerprint(dist):
    """Cheap signature of the whole tree: name and size of every file.

    These repositories are worked on by several sessions at once, and
    `astro build` empties dist/ before it refills it. A check that reads a
    half-written dist reports hundreds of missing images that are simply not
    copied yet — which is how this harness first lied to its author. So the
    tree is fingerprinted before and after, and a run that straddles a build
    is thrown away rather than reported.
    """
    out = []
    for root, _, files in os.walk(dist):
        for f in files:
            try:
                out.append((os.path.join(root, f), os.path.getsize(os.path.join(root, f))))
            except OSError:
                out.append((os.path.join(root, f), -1))
    return sorted(out)


def load(dist):
    """Every built page, as (url-path, raw html)."""
    out = {}
    for root, _, files in os.walk(dist):
        for f in files:
            if not f.endswith(".html"):
                continue
            p = os.path.join(root, f)
            rel = os.path.relpath(p, dist).replace(os.sep, "/")
            url = "/" + rel[:-len("index.html")] if rel.endswith("index.html") else "/" + rel
            out[url.rstrip("/") or "/"] = open(p, encoding="utf-8", errors="replace").read()
    return out


# THE KIT WRITES NO ADDRESS ON GITHUB INTO A PAGE (David, 23 November 2026: no links to GitHub on public pages; a hidden one in the HTML still
# reaches github.com from the reader's browser). Two rules, both about what the KIT's components emit, not about an archive's own prose
# (an archive's notes may still cite its repository; that is the archive's page list, not this gate):
#   1. raw.githubusercontent.com appears on no built page at all (the Kit's What's new was the only writer; nothing else has a reason to);
#   2. github.com appears in none of the Kit's own markup: the What's new status line (#wn-asof, with its data-* addresses) and the inline
#      script of the Atlas refresh (it defines wnReceipts), where the old data-main and the script's fetch lived.
KIT_FRAGMENTS = (
    re.compile(r"<p\b[^>]*\bid=\"wn-asof\"[^>]*>", re.I),
    re.compile(r"<script\b[^>]*>(?:(?!</script>).)*?\bwnReceipts\b.*?</script>", re.S | re.I),
)
GITHUB = re.compile(r"github\.com|githubusercontent\.com", re.I)


def kit_github(src):
    """The addresses on GitHub that the Kit's own markup carries on this page (empty = clean)."""
    hits = [m.group(0) for m in re.finditer(r"raw\.githubusercontent\.com[^\"'<>\s]{0,80}", src, re.I)]
    for rx in KIT_FRAGMENTS:
        for m in rx.finditer(src):
            hits += [h.group(0) for h in re.finditer(r"[^\s\"'<>(]{0,30}(?:github\.com|githubusercontent\.com)[^\s\"'<>)]{0,60}", m.group(0), re.I)]
    return sorted(set(hits))


def text_of(src):
    src = re.sub(r"<script.*?</script>|<style.*?</style>", " ", src, flags=re.S | re.I)
    return html.unescape(re.sub(r"<[^>]+>", " ", src))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", default="site/dist")
    ap.add_argument("--base", default=None)
    ap.add_argument("--min-pages", type=int, default=15,
                    help="refuse a build with fewer pages than this (it was a fixed 5, so a dist of\n                         "
                         "7 stub pages passed)")
    ap.add_argument("--strict", action="store_true",
                    help="treat advisory checks as failures too")
    a = ap.parse_args()

    a.dist = _outdir.resolve(a.dist)
    if not os.path.isdir(a.dist):
        print(f"checkarchive: no {a.dist} — build first")
        return 1

    base = a.base
    if base is None:
        cfg = os.path.join(os.path.dirname(os.path.abspath(a.dist.rstrip("/"))),
                           "astro.config.mjs")
        m = re.search(r"base:\s*['\"]([^'\"]+)", open(cfg, encoding="utf-8").read()) \
            if os.path.exists(cfg) else None
        base = m.group(1) if m else ""
    base = "/" + base.strip("/") if base.strip("/") else ""

    before = fingerprint(a.dist)
    pages = load(a.dist)
    # A test that passes on an empty directory is worse than no test.
    if len(pages) < a.min_pages:
        print(f"checkarchive: only {len(pages)} page(s) under {a.dist} — "
              f"the build is either unfinished or in progress. Refusing to pass.")
        return 1

    fail, warn = [], []
    F = lambda c, w, d: fail.append((c, w, d))
    W = lambda c, w, d: warn.append((c, w, d))

    # every id on every page, for anchor resolution
    # (a page that lists older-days files, /whats-new/, also has the ids inside them: a card's, a day's, a calendar square's target)
    ids = {u: set(re.findall(r'\bid="([^"]+)"', s)) | (_wnolder.older_ids(a.dist, s, base) if 'id="wn-data"' in s else set()) for u, s in pages.items()}

    # ...and how many times each one occurs, which the set above throws away.
    # Scripts are stripped here and not above: a template inside <script> can
    # legitimately repeat an id, and this count must not cry wolf over it.
    idn = {u: collections.Counter(
               re.findall(r'\bid="([^"]+)"',
                          re.sub(r"<script.*?</script>", " ", s, flags=re.S | re.I)))
           for u, s in pages.items()}

    def exists(path):
        path = unquote(path)    # Astro writes an accent in a slug percent-encoded; the folder in dist carries the accent itself
        p = path.rstrip("/") or "/"
        if p in pages:
            return True
        fs = os.path.join(a.dist, path.lstrip("/"))
        return os.path.exists(fs) or os.path.exists(fs.rstrip("/") + "/index.html")

    # ---- reachability -----------------------------------------------------
    # Every link resolving is not the same as every page being findable. A page
    # can be built, valid, indexed, and linked from nowhere at all — which is
    # exactly how the blood-relatives chart shipped green with no menu entry and
    # had to be reported by a reader. So walk out from the home page the way a
    # reader does, and say what is never arrived at.
    #
    # This is a crawl, not a menu check: a person page reached only from an
    # index is properly reachable, and counting menu entries would call all
    # 1,058 of them orphans.
    # page keys are relative to dist and carry no base; hrefs carry it
    seen, queue = set(), ["/"]
    while queue:
        u = queue.pop()
        if u in seen or u not in pages:
            continue
        seen.add(u)
        body = re.sub(r"<script.*?</script>", " ", pages[u], flags=re.S | re.I)
        # ATTRIBUTE-SHAPED TEXT IS NOT AN ATTRIBUTE — 21 September 2026.
        # This matched href=" anywhere in the body, so prose QUOTING markup was
        # read as a link. Booyzen's /searched/ described a parked domain by
        # reproducing its redirect, window.location.href="/lander", and the
        # build died on a dead link to a page nobody had claimed existed.
        # Lerena carries 207 of the same shape on /register/ alone — escaped
        # tags inside transcript notes, &lt;a class="ark" href="https://...".
        # Those are external so nothing failed there, but an internal path in
        # that position fails a build over a sentence.
        #
        # Requiring the href to sit in a real tag was MEASURED before it was
        # taken, across five built archives: Falco 704,991 internal hrefs,
        # Blazevic 406,699, D'Arcy 156,811, Mazza 116,232, Lerena 68,209 —
        # 1.45 million, and the tagged form misses NONE of them. It drops only
        # the quoted ones. That mattered: a false positive here is loud and
        # costs one edit, while a link that quietly stops being checked ships
        # a dead link, so this was not a change to make on reasoning alone.
        for href in re.findall(r'<[a-zA-Z][^>]*?\shref="([^"]*)"', body):
            if not href or href[0] in "#?" or not href.startswith("/"):
                continue
            p = unquote(href.partition("#")[0].partition("?")[0])
            if base:
                if not (p == base or p.startswith(base + "/")):
                    continue
                p = p[len(base):] or "/"
            p = (p.rstrip("/") or "/")
            if p in pages:
                queue.append(p)
    orphans = sorted(set(pages) - seen)
    # 404 is reached by a wrong URL, never by a link, and that is correct
    orphans = [o for o in orphans
               if o.rstrip("/").rsplit("/", 1)[-1] not in ("404", "404.html")]
    # A redirect is SUPPOSED to be unreachable by link. It exists for an old
    # bookmark somebody saved years ago, it carries noindex, and nothing should
    # point at it — Falco keeps 4,757 of them so that no URL it ever published
    # goes dead. Counting those as orphans buried the real finding under them.
    orphans = [o for o in orphans
               if not re.search(r'http-equiv="refresh"', pages[o], re.I)]
    # Report the root of an orphaned tree, not every leaf of it. When Falco's
    # /names index lost its last inbound link it took 4,785 name pages with it,
    # and printing all 4,786 tells you far less than printing one.
    groups = collections.defaultdict(list)
    for o in orphans:
        groups["/" + o.strip("/").split("/")[0]].append(o)
    for top, members in sorted(groups.items()):
        if len(members) == 1:
            W("reach", members[0], "built, but nothing links to it")
        elif top in orphans:
            # the index itself is unreachable and took its children with it
            W("reach", top,
              f"built, but nothing links to it — and {len(members) - 1} page(s) "
              f"under it are reachable only through it")
        else:
            # the index is reachable and simply does not link to its own pages,
            # which is the more common and much easier mistake
            W("reach", top + "/*",
              f"{len(members)} page(s) built under {top}, and {top} does not "
              f"link to any of them")

    # ---- links, anchors, images -------------------------------------------
    for url, src in pages.items():
        body = re.sub(r"<script.*?</script>", " ", src, flags=re.S | re.I)
        # ATTRIBUTE-SHAPED TEXT IS NOT AN ATTRIBUTE — 21 September 2026.
        # This matched href=" anywhere in the body, so prose QUOTING markup was
        # read as a link. Booyzen's /searched/ described a parked domain by
        # reproducing its redirect, window.location.href="/lander", and the
        # build died on a dead link to a page nobody had claimed existed.
        # Lerena carries 207 of the same shape on /register/ alone — escaped
        # tags inside transcript notes, &lt;a class="ark" href="https://...".
        # Those are external so nothing failed there, but an internal path in
        # that position fails a build over a sentence.
        #
        # Requiring the href to sit in a real tag was MEASURED before it was
        # taken, across five built archives: Falco 704,991 internal hrefs,
        # Blazevic 406,699, D'Arcy 156,811, Mazza 116,232, Lerena 68,209 —
        # 1.45 million, and the tagged form misses NONE of them. It drops only
        # the quoted ones. That mattered: a false positive here is loud and
        # costs one edit, while a link that quietly stops being checked ships
        # a dead link, so this was not a change to make on reasoning alone.
        for href in re.findall(r'<[a-zA-Z][^>]*?\shref="([^"]*)"', body):
            if not href or href[0] in "#?" or "${" in href or "'" in href:
                continue
            if re.match(r"^(https?:|mailto:|tel:|data:|//)", href):
                continue
            if not href.startswith("/"):
                continue
            path, _, frag = href.partition("#")
            if "=" in frag:
                frag = ""      # «#hourglass&p=<id>»: a view and a person for the Roots & Routes page to open, state and not a section id
            path = unquote(path.partition("?")[0])   # /register/?q=X is a real page; an encoded accent names the folder that carries it
            if not path:
                continue
            if base and not path.startswith(base + "/") and path.rstrip("/") != base:
                F("links", url, f"{href} — outside the base {base}")
                continue
            rel = path[len(base):] or "/"
            if rel.lower().rstrip("/").endswith(ASSET):
                if not os.path.exists(os.path.join(a.dist, rel.strip("/"))):
                    F("links", url, f"{href} — asset not built")
                continue
            if not exists(rel):
                F("links", url, f"{href} — no such page")
            elif frag:
                tgt = (rel.rstrip("/") or "/")
                if tgt in ids and frag not in ids[tgt]:
                    F("anchors", url, f"{href} — #{frag} not on that page")
                elif tgt in idn and idn[tgt][frag] > 1:
                    # Only a duplicate SOMETHING LINKS TO is reported. An
                    # unreferenced repeat is invalid HTML that harms no reader,
                    # and failing on those would fail one archive on 36 findings
                    # of which exactly one mattered.
                    F("ambiguous", url,
                      f"{href} — #{frag} is on that page {idn[tgt][frag]} times; "
                      f"this link can only ever reach the first")
        for s in re.findall(r'<img[^>]+src="([^"]+)"', body):
            if s.startswith("data:") or re.match(r"^(https?:)?//", s) or not s.startswith("/"):
                continue
            q = s.partition("?")[0][len(base):].strip("/")
            if not os.path.exists(os.path.join(a.dist, q)):
                F("images", url, f"{s} — not built")

    # ---- contents-list guard ----------------------------------------------
    for url, src in pages.items():
        if 'id="contents"' not in src:
            continue
        listed = set(re.findall(r'href="#([^"]+)"', src))
        for h in re.findall(r'<h2[^>]*\bid="([^"]+)"', src):
            if h != "contents" and h not in listed:
                F("contents", url, f'section #{h} is not in the contents list')

    # ---- the search index --------------------------------------------------
    sidx = os.path.join(a.dist, "searchindex.json")
    uses_search = any("searchindex.json" in s for s in pages.values())
    if uses_search:
        if not os.path.exists(sidx):
            F("searchindex", "/search/", "the page fetches /searchindex.json and it was not published")
        else:
            try:
                rows = json.load(open(sidx, encoding="utf-8"))
                rows = rows if isinstance(rows, list) else rows.get("rows", [])
                if not rows:
                    F("searchindex", "/searchindex.json", "published but empty")
                else:
                    bad, sample = 0, None
                    for r in rows:
                        h = (r.get("h") or r.get("href") or "") if isinstance(r, dict) else ""
                        # /register/?q=Aaron+Wakefield is the register page with a
                        # filter, not a page of its own. Strip the query first.
                        h = h.partition("#")[0].partition("?")[0]
                        if not h.startswith("/"):
                            continue
                        if not exists(h[len(base):] if h.startswith(base) else h):
                            bad += 1
                            sample = sample or (r.get("h") or h)
                    if bad:
                        F("searchindex", "/searchindex.json",
                          f"{bad} of {len(rows)} rows point at pages that were not built, "
                          f"e.g. {sample}")
            except Exception as e:
                F("searchindex", "/searchindex.json", f"not valid JSON — {e}")

    # ---- the sibling ring --------------------------------------------------
    # The row at the foot of every page (SiblingArchives.astro) is drawn from
    # kit/data/archives.json, so that file is the list: every archive in it except
    # this one, then the children's site and each of its `links`. This used to look
    # for github.io project addresses (TheFalco ...), which no archive has had since
    # they moved to their own domains, and it only ran when the base was one of
    # those names, so it passed on everything and read nothing. Only <a href> inside
    # <section class="ring"> counts: a canonical tag, an og:url and the sitemap all
    # name the site's own address quite properly. An archive that draws no ring at
    # all (Luwinski stays outside it) has nothing to check.
    try:
        ringdata = json.load(open(os.path.join(os.path.dirname(os.path.dirname(
            os.path.abspath(__file__))), "data", "archives.json"), encoding="utf-8"))
    except (OSError, ValueError):
        ringdata = None
    origin = lambda u: (re.match(r"https?://[^/]+", u or "") or [""])[0].lower()
    ring_hrefs = {}
    for u, src in pages.items():
        for sec in re.findall(r'<section class="ring[ "].*?</section>', src, flags=re.S):
            ring_hrefs[u] = [origin(h) for h in re.findall(r'<a\b[^>]*\bhref="([^"]+)"', sec)]
    if ringdata and ring_hrefs:
        cfg = os.path.join(os.path.dirname(os.path.abspath(a.dist.rstrip("/"))), "astro.config.mjs")
        ms = re.search(r"\bsite:\s*['\"]([^'\"]+)", open(cfg, encoding="utf-8").read()) \
            if os.path.exists(cfg) else None
        me = origin(ms.group(1)) if ms else ""
        want = [origin(x["url"]) for x in ringdata["archives"] if origin(x["url"]) != me]
        want += [origin(x["url"]) for x in [ringdata.get("children")] + list(ringdata.get("links", [])) if x]
        have = set(ring_hrefs.get("/", []))
        missing = [w for w in want if w not in have]
        if missing:
            W("ring", "/", "the ring never links to " + ", ".join(m.replace("https://", "") for m in missing))
        if me:
            selfs = sorted(u for u, hs in ring_hrefs.items() if me in hs)
            if selfs:
                W("ring", selfs[0], f"the ring links to itself ({me.replace('https://', '')}) on {len(selfs)} page(s)")
        if "/" not in ring_hrefs:
            W("ring", "/", "the home page draws no ring while other pages do")

    # ---- the confidence vocabulary ----------------------------------------
    words = collections.Counter()
    for src in pages.values():
        for m in re.findall(r'class="[^"]*\bev\b[^"]*"[^>]*>\s*([A-Za-z ]{3,20}?)\s*<', src):
            words[m.strip().lower()] += 1
        for m in re.findall(r'data-(?:ev|level)="([^"]+)"', src):
            words[m.strip().lower()] += 1
    off = {w: n for w, n in words.items() if w and w not in CANON}
    if off:
        W("evidence", "(site)", "non-canonical confidence words: " +
          ", ".join(f"{w}×{n}" for w, n in sorted(off.items(), key=lambda x: -x[1])[:8]))

    # ---- the visit counter -------------------------------------------------
    # This check was wrong the first time and could never have fired: it looked
    # for a NUMBER welded to its label, and at build time the number is still a
    # placeholder — the real one arrives over fetch. So it passed on all seven
    # while every one of them shipped "—times read". Check the MARKUP instead:
    # two adjacent spans with no whitespace and no CSS gap between them.
    # Astro inlines a stylesheet only under 4 kB; a larger one is written to a file and linked. The gap rule can be in
    # either place, so read the page's linked stylesheets too (found 18 Oct 2026: the book's head pushed one archive's
    # shared stylesheet over the limit and this check "lost" a gap that was still drawn).
    css_cache = {}
    def linked_css(src):
        out = []
        for h in re.findall(r'<link[^>]+rel=["\']?stylesheet["\']?[^>]*>', src, re.I):
            m = re.search(r'href=["\']?([^"\'\s>]+)', h)
            if not m or re.match(r"^(?:[a-z]+:)?//", m.group(1), re.I):
                continue
            href = m.group(1).split("?")[0]
            if a.base and href.startswith(a.base):
                href = href[len(a.base):]
            f = os.path.join(a.dist, href.lstrip("/"))
            if f not in css_cache:
                css_cache[f] = open(f, encoding="utf-8", errors="replace").read() if os.path.isfile(f) else ""
            out.append(css_cache[f])
        return "\n".join(out)
    for url, src in pages.items():
        for m in re.finditer(r'<span[^>]*\bvc-n\b[^>]*>.*?</span>(\s*)<span[^>]*\bvc-l\b', src):
            if m.group(1) == "":
                has_gap = re.search(r'\.vc-l[^{,]*\{[^}]*(?:margin-left|padding-left|gap)\s*:',
                                    src + "\n" + linked_css(src)) is not None
                if not has_gap:
                    F("counter", url,
                      "the count and its label are adjacent spans with no whitespace and no CSS "
                      "gap — this renders as \"1,234times read\"")
            break

    # ---- titles ------------------------------------------------------------
    for url, src in pages.items():
        m = re.search(r"<title[^>]*>(.*?)</title>", src, re.S | re.I)
        if not m or not m.group(1).strip():
            F("titles", url, "no <title>")

    # ---- nothing on GitHub in the Kit's own markup --------------------------
    for url, src in pages.items():
        hits = kit_github(src)
        if hits:
            F("nogithub", url, "the Kit's markup reaches github.com (" + hits[0] + (f" and {len(hits) - 1} more" if len(hits) > 1 else "") + "): the What's new refresh reads the Atlas's deployed receipts only")

    # ---- sitemap -----------------------------------------------------------
    sm = os.path.join(a.dist, "sitemap.xml")
    rb = os.path.join(a.dist, "robots.txt")
    # robots.txt names a sitemap. If it is not there, every crawler that reads
    # robots first asks for a file that 404s, and nothing else here would
    # notice: the old check simply skipped when the file was absent. It goes
    # absent easily — a bare `astro build` empties dist and does not run the
    # generator, so any build that is not `npm run build` ships without one.
    if os.path.exists(rb) and not os.path.exists(sm):
        if re.search(r"(?im)^\s*Sitemap:", open(rb, encoding="utf-8").read()):
            F("sitemap", "robots.txt",
              "robots.txt points at sitemap.xml and no sitemap.xml was built "
              "(a bare `astro build` skips the generator — run `npm run build`)")
    if os.path.exists(sm):
        urls = re.findall(r"<loc>([^<]+)</loc>", open(sm, encoding="utf-8").read())
        dead = [u for u in urls
                if not exists(re.sub(r"^https?://[^/]+", "", u)[len(base):] or "/")]
        if dead:
            F("sitemap", "sitemap.xml", f"{len(dead)} of {len(urls)} urls are not built, e.g. {dead[0]}")
        noidx = [u for u, s in pages.items() if re.search(r'name="robots"[^>]*noindex', s)]
        leaked = [u for u in noidx
                  if any(x.rstrip("/").endswith(base + u.rstrip("/")) for x in urls)]
        if leaked:
            F("sitemap", "sitemap.xml", f"{len(leaked)} noindex page(s) are listed, e.g. {leaked[0]}")

    # ---- did the build move under us? --------------------------------------
    if fingerprint(a.dist) != before:
        print(f"checkarchive: {a.dist} changed while this ran — another build is in "
              f"flight. Results would be noise, so nothing is reported. Re-run when "
              f"the build is finished.")
        return 1

    # ---- report ------------------------------------------------------------
    if a.strict:
        fail, warn = fail + warn, []
    by = collections.Counter(c for c, _, _ in fail)
    for cat in sorted(by):
        rows = [x for x in fail if x[0] == cat]
        print(f"  FAIL  {cat:<12} {len(rows)}")
        for _, w, d in rows[:6]:
            print(f"          {w}  →  {d}")
        if len(rows) > 6:
            print(f"          … and {len(rows) - 6} more")
    for c, w, d in warn:
        print(f"  warn  {c:<12} {w}  →  {d}")
    if not fail:
        print(f"  ok    {len(pages)} pages, {sum(len(v) for v in ids.values())} ids — "
              f"links, anchors, duplicate anchors, contents, search, titles, sitemap all clean"
              + (f" ({len(warn)} advisory)" if warn else ""))
    return 1 if fail else 0


if __name__ == "__main__":
    sys.exit(main())
