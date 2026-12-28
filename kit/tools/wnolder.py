#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""The older days of /whats-new/ that live in files, for every tool that reads built pages (What's new v3, follow-up of 28 December 2026).

/whats-new/ draws only the newest period; its older days are `<folder><key>.json` (`{"v":1,"key":..,"html":"<li class=wn-day id=d2026-10-01>.."}`), drawn by the same
component and put into the page in a browser. The page lists them in its own `<script type="application/json" id="wn-data">` block: `b` the folder, `c` the files
(`[key, newestDay, oldestDay, rows]`). So a tool that asks «is there an element with id="d2026-10-01" on /whats-new/?» of the page's HTML alone answers NO for every day
in a file, although a reader (and the calendar's squares, and the header ribbon, and the Atom feed) can reach it.

This module is the one place that knows. Use it instead of a copy:

    sys.path.insert(0, "node_modules/@daviddef/archive-kit/kit/tools")      # a tool in the archive's tools/ folder: the path to the pinned Kit
    import wnolder
    ids = set(re.findall(r'\bid="([^"]+)"', html)) | wnolder.older_ids(dist, html)      # `html` = the built page; a page with no #wn-data adds nothing

    older_files(dist, html, base="")   -> [absolute path of each older-days file the page lists and that is built]
    older_ids(dist, html, base="")     -> {every id="..." in those files' html}            (a day, a row, a card: whatever the page would have drawn)
    older_html(dist, html, base="")    -> the files' html joined (for a tool that reads more than ids)

`dist` is the built folder; `base` the path the site is served under (astro.config.mjs `base`; "" for every archive today): the page's `b` carries it, the folder
under `dist` does not. Nothing here writes. A file that is missing or is not JSON is skipped, not an error: kit/tools/checkpulse.py is the one that fails a build for it.

    python3 wnolder.py --dist dist [--base /X]       # prints how many files and ids the built /whats-new/ page has (exit 1 if a listed file is missing)
    python3 wnolder.py --selftest
"""
import argparse
import json
import os
import re
import sys
import tempfile

WN_DATA = re.compile(r'<script[^>]*\sid="wn-data"[^>]*>(.*?)</script>', re.S)
ID = re.compile(r'\sid="([^"]+)"')


def data_of(html):
    """The page's #wn-data block as a dict ({} when there is none or it is not JSON)."""
    m = WN_DATA.search(html or "")
    if not m:
        return {}
    try:
        d = json.loads(m.group(1))
    except ValueError:
        return {}
    return d if isinstance(d, dict) else {}


def folder_of(dist, d, base=""):
    b = (d.get("b") or "")
    base = "/" + base.strip("/") if base and base.strip("/") else ""
    if base and (b == base or b.startswith(base + "/")):
        b = b[len(base):]
    return os.path.join(dist, b.strip("/"))


def older_files(dist, html, base="", missing=None):
    """The built older-days files the page lists, newest first. `missing`, a list, is given the paths that are listed and not built."""
    d = data_of(html)
    out, folder = [], folder_of(dist, d, base)
    for c in d.get("c") or []:
        if isinstance(c, (list, tuple)) and c and isinstance(c[0], str):
            p = os.path.join(folder, c[0] + ".json")
            if os.path.isfile(p):
                out.append(p)
            elif missing is not None:
                missing.append(p)
    return out


def _html_of(path):
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            j = json.load(fh)
    except (OSError, ValueError):
        return ""
    return j.get("html", "") if isinstance(j, dict) and isinstance(j.get("html"), str) else ""


def older_html(dist, html, base=""):
    return "\n".join(_html_of(p) for p in older_files(dist, html, base))


def older_ids(dist, html, base=""):
    return set(ID.findall(older_html(dist, html, base)))


def selftest():
    bad = 0

    def ok(label, cond):
        nonlocal bad
        print(("  ok    " if cond else "  FAIL  ") + label)
        bad += 0 if cond else 1

    with tempfile.TemporaryDirectory() as dist:
        os.makedirs(os.path.join(dist, "whats-new-older"))
        with open(os.path.join(dist, "whats-new-older", "2026-10-01.json"), "w", encoding="utf-8") as fh:
            json.dump({"v": 1, "html": '<li class="wn-day" id="d2026-10-01"><div id="d2026-09-30"></div></li>'}, fh)
        with open(os.path.join(dist, "whats-new-older", "2026-05-01.json"), "w", encoding="utf-8") as fh:
            fh.write("not json")
        mk = lambda b, keys: '<p id="top"></p><script type="application/json" id="wn-data">%s</script>' % json.dumps({"b": b, "c": [[k, "", "", 1] for k in keys]})
        page = mk("/whats-new-older/", ["2026-10-01", "2026-05-01", "2026-04-01"])
        ok("the ids of a listed file are found", older_ids(dist, page) == {"d2026-10-01", "d2026-09-30"})
        miss = []
        ok("a file that is not JSON is skipped, a file not built is reported", len(older_files(dist, page, missing=miss)) == 2 and len(miss) == 1)
        ok("a page with no #wn-data adds nothing", older_ids(dist, '<p id="x"></p>') == set() and older_ids(dist, "") == set())
        ok("the site's base is read off the folder", older_ids(dist, mk("/TheX/whats-new-older/", ["2026-10-01"]), "/TheX") == {"d2026-10-01", "d2026-09-30"})
        ok("a base given without a slash, and a page that has none", older_ids(dist, mk("/whats-new-older/", ["2026-10-01"]), "TheX/") == {"d2026-10-01", "d2026-09-30"})
        ok("a block that is not JSON adds nothing", older_ids(dist, '<script type="application/json" id="wn-data">{</script>') == set())
    print("wnolder selftest: " + ("all ok" if not bad else "%d FAILED" % bad))
    return 1 if bad else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", default="dist")
    ap.add_argument("--base", default="")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        sys.exit(selftest())
    page = os.path.join(a.dist, "whats-new", "index.html")
    if not os.path.exists(page):
        print("wnolder: no built /whats-new/ page under %s" % a.dist)
        sys.exit(1)
    html = open(page, encoding="utf-8", errors="replace").read()
    miss = []
    files = older_files(a.dist, html, a.base, miss)
    print("wnolder: %d older-days files, %d ids in them%s" % (len(files), len(older_ids(a.dist, html, a.base)), "; NOT BUILT: " + ", ".join(miss) if miss else ""))
    sys.exit(1 if miss else 0)
