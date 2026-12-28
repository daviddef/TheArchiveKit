#!/usr/bin/env python3
"""The ribbon, the search box and /whats-new/ say what they count (kit/docs/whats-new.md).

    python3 checkpulse.py --dist dist            (run from the site directory, after the build)
    python3 checkpulse.py --selftest             (plants each fault in a tiny site and shows it is refused)

WHAT IT REFUSES
  page     no built /whats-new/ page, or one with no timeline at all (a gate that examined nothing has not passed)
  badge    the «N searches» badge is not the number of rows the page draws, or the «N corrected» badge is not the number of correction cards
  ribbon   a built page (home, /whats-new/) without exactly one .pulse ribbon, without its link to /whats-new/, or without a data-search-open button
  popup    a page without exactly one search box (#sdlg), or the old header «Search» pill (class findbtn) still beside the magnifier
  card     a timeline card with no link to a page that exists in the build
  older    (version 3, only where the page keeps older days in files) a file the page lists is not built, is not JSON, is not version 1, says it was drawn «wired» when the page
           was not (or the other way), or holds a different number of rows than the page says; or the rows drawn in the page plus those in the files are not the badge's number
  feed     (version 3, only where the page links a feed) the feed is not built, is not well-formed Atom, has more than 50 entries, or has an entry with no absolute link
Prints counts, never a person's name.
"""
import os
import re
import sys
import json
import argparse
import tempfile
import xml.dom.minidom

LINK = re.compile(r'<a\b[^>]*\bhref="([^"]+)"')


def read(p):
    with open(p, encoding="utf-8", errors="replace") as f:
        return f.read()


def built(dist, href):
    h = href.split("#")[0].split("?")[0]
    if not h.startswith("/"):
        return True
    t = os.path.join(dist, h.lstrip("/"))
    return os.path.exists(t) or os.path.exists(os.path.join(t, "index.html")) or os.path.exists(t + ".html")


def check(dist, base=""):
    out, bad = [], []
    page = os.path.join(dist, "whats-new", "index.html")
    if not os.path.exists(page):
        return [], ["page: no built /whats-new/ page"]
    html = read(page)
    rows = len(re.findall(r'class="wn-row"', html))
    items = len(re.findall(r'class="wn-day"', html))
    ncor = len(re.findall(r'data-type="corrected"', html))
    # VERSION 3: days kept in files count too (the badge counts the whole log, the page draws the newest period)
    md = re.search(r'<script[^>]*\bid="wn-data"[^>]*>(.*?)</script>', html, re.S)
    data = None
    if md:
        try:
            data = json.loads(md.group(1))
        except ValueError:
            bad.append("older: the page's #wn-data block is not JSON")
    if data and data.get("c"):
        folder = os.path.join(dist, (data.get("b") or "").replace(base, "", 1).strip("/")) if base else os.path.join(dist, (data.get("b") or "").strip("/"))
        frows = fcor = fdays = 0
        for key, newest, oldest, claimed in data["c"]:
            f = os.path.join(folder, key + ".json")
            if not os.path.exists(f):
                bad.append("older: the page lists a file that is not built: %s" % os.path.relpath(f, dist))
                continue
            try:
                j = json.loads(read(f))
            except ValueError:
                bad.append("older: %s is not JSON" % key)
                continue
            if j.get("v") != 1:
                bad.append("older: %s is not version 1" % key)
            if j.get("w") != data.get("w"):
                bad.append("older: %s was drawn %swired and the page %swired" % (key, "" if j.get("w") else "un", "" if data.get("w") else "un"))
            h = j.get("html", "")
            r, c = len(re.findall(r'class="wn-row"', h)), len(re.findall(r'data-type="corrected"', h))
            if r + c != claimed:
                bad.append("older: %s holds %d rows and the page says %d" % (key, r + c, claimed))
            frows += r
            fcor += c
            fdays += len(re.findall(r'class="wn-day"', h))
        rows += frows
        ncor += fcor
        items += fdays
        if data.get("t") and sum(x[1] for x in data["t"]) != rows:
            bad.append("older: the day table says %d searches and the page and its files draw %d" % (sum(x[1] for x in data["t"]), rows))
        out.append("pulse: %d older days in %d files, %d rows" % (fdays, len(data["c"]), frows + fcor))
    if not items:
        bad.append("page: /whats-new/ has no timeline days")
    m = re.search(r'<b>[^<]*</b>\s*(?:entries since)', html)
    ms = re.search(r'([\d,]+) searches</button>', html)
    mc = re.search(r'([\d,]+) corrected</button>', html)
    if ms and int(ms.group(1).replace(",", "")) != rows:
        bad.append("badge: «%s searches» but the page draws %d rows" % (ms.group(1), rows))
    if (mc and int(mc.group(1).replace(",", "")) != ncor) or (not mc and ncor):
        bad.append("badge: the corrected badge says %s and the page draws %d correction cards" % (mc.group(1) if mc else "nothing", ncor))
    for h in set(LINK.findall(html)):
        if h.startswith("/") and not built(dist, h.replace(base, "", 1) if base and h.startswith(base) else h):
            bad.append("card: link to a page that is not built: " + h)
    for name, p in (("home", os.path.join(dist, "index.html")), ("whats-new", page)):
        if not os.path.exists(p):
            continue
        t = read(p)
        if t.count('class="pulse"') != 1:
            bad.append("ribbon: %s has %d .pulse ribbons, not 1" % (name, t.count('class="pulse"')))
        if "/whats-new/" not in t:
            bad.append("ribbon: %s has no link to /whats-new/" % name)
        if "data-search-open" not in t:
            bad.append("ribbon: %s has no data-search-open button" % name)
        if t.count('id="sdlg"') != 1:
            bad.append("popup: %s has %d search boxes, not 1" % (name, t.count('id="sdlg"')))
        if 'class="findbtn"' in t:
            bad.append("popup: %s still carries the old Search pill (findbtn)" % name)
    # THE RIBBON'S DAYS (28 December 2026): the header's panel links to the newest days (#d<day> on /whats-new/). They must be drawn in the page itself, not left in an older-days
    # file: planDays (kit/lib/wn.js) keeps them inline however quiet the log; an archive that plans the days itself (its own `plan`) must too.
    home = os.path.join(dist, "index.html")
    if os.path.exists(home):
        own = set(re.findall(r'\sid="([^"]+)"', html))
        for m in re.finditer(r'<ul class="pl">(.*?)</ul>', read(home), re.S):
            for h in re.findall(r'href="[^"#]*/whats-new/#(d[^"]+)"', m.group(1)):
                if h not in own:
                    bad.append("ribbon: the header links to #%s on /whats-new/, which the page itself does not draw (is it in an older-days file? the ribbon's days must be inline: kit/lib/wn.js planDays)" % h)
    mf = re.search(r'<a class="wn-feed" href="([^"]+)"', html)
    if mf:
        fp = os.path.join(dist, mf.group(1).replace(base, "", 1).strip("/")) if base else os.path.join(dist, mf.group(1).strip("/"))
        if not os.path.exists(fp):
            bad.append("feed: the page links %s and it is not built" % mf.group(1))
        else:
            try:
                dom = xml.dom.minidom.parseString(read(fp).encode("utf-8"))
                es = dom.getElementsByTagName("entry")
                if dom.documentElement.tagName != "feed" or dom.documentElement.namespaceURI != "http://www.w3.org/2005/Atom":
                    bad.append("feed: %s is not an Atom feed" % mf.group(1))
                if len(es) > 50:
                    bad.append("feed: %d entries, 50 at most" % len(es))
                for e in es:
                    ls = [l.getAttribute("href") for l in e.getElementsByTagName("link")]
                    if not ls or not all(re.match(r"https://", l) for l in ls):
                        bad.append("feed: an entry has no absolute https link")
                        break
                out.append("pulse: feed %s is well-formed Atom with %d entries" % (mf.group(1), len(es)))
            except Exception as ex:  # noqa: BLE001
                bad.append("feed: %s does not parse as XML (%s)" % (mf.group(1), str(ex)[:60]))
    out.append("pulse: /whats-new/ %d days, %d research rows, %d correction cards; ribbon and search box on home and /whats-new/" % (items, rows, ncor))
    return out, bad


def selftest():
    good_wn = ('<html><body><div class="pulse"><a href="/whats-new/"></a><button data-search-open></button></div><div id="sdlg"></div>'
               '<button>2 searches</button><button>1 corrected</button><li class="wn-day"><div class="wn-row"></div><div class="wn-row"></div>'
               '<li data-type="corrected"></li></li></body></html>')
    good_home = '<html><body><div class="pulse"><a href="/whats-new/"></a><button data-search-open></button></div><div id="sdlg"></div></body></html>'
    plants = {
        "none": (good_wn, good_home, False),
        "badge": (good_wn.replace("2 searches", "3 searches"), good_home, True),
        "no-corr-badge": (good_wn.replace("<button>1 corrected</button>", ""), good_home, True),
        "two-popups": (good_wn, good_home.replace('<div id="sdlg"></div>', '<div id="sdlg"></div><div id="sdlg"></div>'), True),
        "old-pill": (good_wn, good_home + '<a class="findbtn"></a>', True),
        "no-ribbon": (good_wn, good_home.replace('class="pulse"', 'class="x"'), True),
        "no-timeline": (good_wn.replace('class="wn-day"', 'class="z"'), good_home, True),
    }
    ok = True
    # version 3: a page that keeps older days in files, and a feed
    def v3(w=1, rows=1, claimed=1, extra="", feed=None, drop=False, bad_json=False):
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "whats-new"))
        os.makedirs(os.path.join(d, "whats-new-older"))
        data = json.dumps({"v": "x", "w": 1, "t": [[5, 1, 0], [3, 1, 0]], "c": [["2026-10-01", 5, 3, claimed]], "b": "/whats-new-older/"})
        wn = ('<html><body><div class="pulse"><a href="/whats-new/"></a><button data-search-open></button></div><div id="sdlg"></div><button>2 searches</button>'
              '<script type="application/json" id="wn-data">' + data + '</script><li class="wn-day"><div class="wn-row"></div></li>'
              + ('<a class="wn-feed" href="/whats-new.atom">Feed</a>' if feed is not None else "") + '</body></html>')
        open(os.path.join(d, "whats-new", "index.html"), "w").write(wn)
        open(os.path.join(d, "index.html"), "w").write(good_home)
        if not drop:
            open(os.path.join(d, "whats-new-older", "2026-10-01.json"), "w").write("{" if bad_json else json.dumps({"v": 1, "w": w, "key": "2026-10-01", "rows": rows, "html": '<li class="wn-day"><div class="wn-row"></div></li>' * rows}))
        if feed is not None:
            open(os.path.join(d, "whats-new.atom"), "w").write(feed)
        return d
    ATOM = '<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><link rel="alternate" href="https://x.test/a"/></entry></feed>'
    v3plants = {
        "older-good": (v3(feed=ATOM), False),
        "older-file-missing": (v3(drop=True), True),
        "older-not-json": (v3(bad_json=True), True),
        "older-wired-mismatch": (v3(w=0), True),
        "older-row-count": (v3(rows=2, claimed=1), True),
        "older-badge-total": (v3(rows=2, claimed=2), True),
        "feed-missing": (v3(feed=None, extra="") if False else (lambda d: (os.remove(os.path.join(d, "whats-new.atom")), d)[1])(v3(feed=ATOM)), True),
        "feed-not-xml": (v3(feed="<feed"), True),
        "feed-not-atom": (v3(feed='<rss version="2.0"><channel/></rss>'), True),
        "feed-relative-link": (v3(feed=ATOM.replace("https://x.test/a", "/a")), True),
        "feed-too-long": (v3(feed=ATOM.replace("<entry>", "<entry>" * 1).replace("</feed>", "<entry><link href=\"https://x.test/b\"/></entry>" * 50 + "</feed>")), True),
    }
    # the ribbon's #d<day> links: drawn in the page (passes), in no file at all or only in an older-days file (refused)
    def ribbon(day):
        d = v3(feed=ATOM)
        open(os.path.join(d, "index.html"), "w").write(good_home.replace('<div id="sdlg">', '<ul class="pl"><li><a href="/whats-new/#d%s">x</a></li></ul><div id="sdlg">' % day, 1))
        wp = os.path.join(d, "whats-new", "index.html")
        txt = open(wp).read().replace('<li class="wn-day">', '<li class="wn-day" id="d2026-11-20">', 1)
        open(wp, "w").write(txt)
        json.dump({"v": 1, "w": 1, "key": "2026-10-01", "rows": 1, "html": '<li class="wn-day" id="d2026-10-01"><div class="wn-row"></div></li>'}, open(os.path.join(d, "whats-new-older", "2026-10-01.json"), "w"))
        return d
    v3plants.update({
        "ribbon-day-in-page": (ribbon("2026-11-20"), False),
        "ribbon-day-only-in-a-file": (ribbon("2026-10-01"), True),
        "ribbon-day-nowhere": (ribbon("2026-09-09"), True),
    })
    for name, (d, should_fail) in v3plants.items():
        r = check(d)
        failed = bool(r[1])
        if failed != should_fail:
            ok = False
            print("  FAIL  selftest %s: expected %s, got %s %s" % (name, "refusal" if should_fail else "pass", "refusal" if failed else "pass", r[1]))
        else:
            print("  ok    selftest %s: %s" % (name, "refused" if failed else "passes"))
    for name, (wn, home, should_fail) in plants.items():
        d = tempfile.mkdtemp()
        os.makedirs(os.path.join(d, "whats-new"))
        open(os.path.join(d, "whats-new", "index.html"), "w").write(wn)
        open(os.path.join(d, "index.html"), "w").write(home)
        r = check(d)
        failed = bool(r[1])
        if failed != should_fail:
            ok = False
            print("  FAIL  selftest %s: expected %s, got %s %s" % (name, "refusal" if should_fail else "pass", "refusal" if failed else "pass", r[1]))
        else:
            print("  ok    selftest %s: %s" % (name, "refused" if failed else "passes"))
    if check(tempfile.mkdtemp())[1] != ["page: no built /whats-new/ page"]:
        ok = False
        print("  FAIL  selftest empty: an empty build must be refused")
    else:
        print("  ok    selftest empty: an empty build is refused")
    return ok


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", default="dist")
    ap.add_argument("--base", default="")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        sys.exit(0 if selftest() else 1)
    out, bad = check(a.dist, a.base)
    for o in out:
        print("  ok    " + o)
    for b in bad:
        print("  FAIL  " + b)
    sys.exit(1 if bad else 0)
