#!/usr/bin/env python3
"""Does the new What's new draw the same rows, filters and receipts hooks as the old one? (28 December 2026, version 3)

Version 3 adds nine things to /whats-new/. Each is either optional (the archive adds a file or a prop) or additive (a new element). The promise to an archive that
adds nothing, or only the optional pieces: its ROWS, its FILTERS and its RECEIPTS HOOKS are what they were. This compares two builds of the same archive, one at
the old Kit and one at the new, and fails on any difference in:

  rows     every `.wn-row` (its classes, its data-q / data-o, its words, its links, everything inside it), in order. The one additive attribute, `data-t` (the row's
           tags, read by the Source / Place / Tag filter), is ignored; so are the `wn-nw` marks the script adds in a browser (they are not in built HTML anyway)
  filters  the period buttons (`.wn-per`: data-days, words; aria-pressed only with --strict-pressed), the chips (`.wn-chip`: data-k, classes, words) and the word box (`#wn-q`)
  hooks    every `data-key` and `data-state`, the number of `.wn-ax` boxes and whether each is `hidden`, the `data-k` and `data-days` values

    python3 wn_compat.py --before dist-old --after dist-new [--with-older] [--strict-pressed]
    python3 wn_compat.py --selftest

Which period button is PRESSED (`aria-pressed` on a `.wn-per`) is ignored by default. Kit #68 draws the pressed button in the HTML to be the period the page opens on at
build time (the pressed one is bold and so wider), where the old page always drew "Everything" pressed; so an old page and a new one differ in that one attribute, on
purpose, on every archive. Which buttons there are, their data-days and their words are still compared. `--strict-pressed` compares the attribute too (to compare two
builds of the same Kit version).

--with-older: the new build keeps older days in files (the `older` prop and route); the rows of those files are appended to the page's own rows, and the whole must equal
the old page's rows: the files are drawn by the same component, so a row is the same wherever it is drawn. (The page's order is the page's, then each file in the
order the page lists them: newest first, as the old page drew them.)
"""
import argparse
import json
import os
import re
import sys
from html.parser import HTMLParser

IGNORE_ATTRS = {"data-t"}
VOID = {"br", "img", "input", "meta", "link", "hr", "source", "area", "base", "col", "embed", "param", "track", "wbr"}


class Node:
    def __init__(self, tag, attrs, parent):
        self.tag, self.attrs, self.parent, self.kids = tag, attrs, parent, []

    def classes(self):
        return (self.attrs.get("class") or "").split()


class Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", {}, None)
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, {k: (v if v is not None else "") for k, v in attrs}, self.cur)
        self.cur.kids.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.kids.append(Node(tag, {k: (v if v is not None else "") for k, v in attrs}, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.kids.append(data)


def parse(html):
    t = Tree()
    t.feed(html)
    return t.root


def walk(n):
    if isinstance(n, str):
        return
    yield n
    for k in n.kids:
        yield from walk(k)


def norm(n, strict_pressed=False):
    if isinstance(n, str):
        return re.sub(r"\s+", " ", n)
    skip = IGNORE_ATTRS if (strict_pressed or "wn-per" not in n.classes()) else IGNORE_ATTRS | {"aria-pressed"}
    a = " ".join('%s="%s"' % (k, v) for k, v in sorted(n.attrs.items()) if k not in skip)
    return "<%s %s>%s</%s>" % (n.tag, a, "".join(norm(k, strict_pressed) for k in n.kids), n.tag)


def find(root, cls=None, id_=None, attr=None):
    for n in walk(root):
        if cls and cls in n.classes():
            yield n
        elif id_ and n.attrs.get("id") == id_:
            yield n
        elif attr and attr in n.attrs:
            yield n


def facts(root, extra_roots=(), strict_pressed=False):
    rows = [norm(n, strict_pressed) for r in (root, *extra_roots) for n in find(r, cls="wn-row")]
    per = [(n.attrs.get("data-days"), n.attrs.get("aria-pressed") if strict_pressed else None, norm(n, strict_pressed)) for n in find(root, cls="wn-per")]
    chips = [(n.attrs.get("data-k"), tuple(n.classes()), norm(n)) for n in find(root, cls="wn-chip")]
    q = [(n.attrs.get("placeholder"), n.attrs.get("type")) for n in find(root, id_="wn-q")]
    allroots = (root, *extra_roots)
    keys = [n.attrs.get("data-key") for r in allroots for n in find(r, attr="data-key")]
    states = [n.attrs.get("data-state") for r in allroots for n in find(r, attr="data-state")]
    ax = [("hidden" in n.attrs) for r in allroots for n in find(r, cls="wn-ax")]
    return {"rows": rows, "periods": per, "chips": chips, "box": q, "data-key": keys, "data-state": states, "ax": ax}


def older_roots(dist, root):
    """the page's older-days files, parsed, in the order the page lists them"""
    for n in find(root, id_="wn-data"):
        txt = "".join(k for k in n.kids if isinstance(k, str))
        try:
            d = json.loads(txt)
        except ValueError:
            return []
        out = []
        for key, *_ in d.get("c", []):
            p = os.path.join(dist, (d.get("b") or "").strip("/"), key + ".json")
            if os.path.exists(p):
                out.append(parse(json.load(open(p, encoding="utf-8")).get("html", "")))
        return out
    return []


def compare(before, after, with_older=False, strict_pressed=False):
    """-> list of differences (empty = the same)"""
    b = facts(before, (), strict_pressed)
    extra = older_roots(after[1], after[0]) if with_older else []
    a = facts(after[0], extra, strict_pressed)
    diffs = []
    for k in b:
        if b[k] != a[k]:
            if k == "rows":
                nb, na = len(b[k]), len(a[k])
                first = next((i for i in range(min(nb, na)) if b[k][i] != a[k][i]), None)
                diffs.append("rows differ: %d before, %d after%s" % (nb, na, "" if first is None else "; the first difference is row %d: %r vs %r" % (first, b[k][first][:160], a[k][first][:160])))
            else:
                diffs.append("%s differ: %d before, %d after" % (k, len(b[k]), len(a[k])))
    return diffs


def load(dist):
    p = os.path.join(dist, "whats-new", "index.html")
    return parse(open(p, encoding="utf-8", errors="replace").read())


def selftest():
    bad = 0

    def ok(label, cond):
        nonlocal bad
        print(("  ok    " if cond else "  FAIL  ") + label)
        bad += 0 if cond else 1

    row = '<div class="wn-row" data-q="a b" data-o="found"%s><a class="wn-ta" href="/x/">A</a><div class="wn-ax" data-key="k1" data-state="in-atlas"></div></div>'
    page = lambda rows, extra="": '<html><body><div class="wn-tally"><button class="wn-per" data-days="7" aria-pressed="false">7</button><button class="wn-chip on" data-k="all">All</button><input id="wn-q" type="search" placeholder="f"></div>' + extra + rows + "</body></html>"
    A = parse(page(row % "" + row % ""))
    ok("the same page is the same", compare(A, (parse(page(row % "" + row % "")), "/nowhere")) == [])
    ok("the additive attribute data-t is ignored", compare(A, (parse(page(row % ' data-t="a|b"' + row % "")), "/nowhere")) == [])
    ok("new elements around the rows are not a difference", compare(A, (parse(page(row % "" + row % "", '<details class="wn-ppl">People</details><details class="wn-calbox"></details>')), "/nowhere")) == [])
    ok("a changed word in a row is caught", compare(A, (parse(page((row % "").replace(">A<", ">B<") + row % "")), "/nowhere")) != [])
    ok("a changed receipts hook is caught", compare(A, (parse(page((row % "").replace('data-state="in-atlas"', 'data-state="not-sent"') + row % "")), "/nowhere")) != [])
    ok("a lost row is caught", compare(A, (parse(page(row % "")), "/nowhere")) != [])
    ok("a changed chip hook is caught", compare(A, (parse(page(row % "" + row % "").replace('data-k="all"', 'data-k="everything"')), "/nowhere")) != [])
    ok("a changed period button is caught", compare(A, (parse(page(row % "" + row % "").replace('data-days="7"', 'data-days="8"')), "/nowhere")) != [])
    pressed = parse(page(row % "" + row % "").replace('aria-pressed="false"', 'aria-pressed="true"'))
    ok("pages that differ only in which period button is pressed are the same (Kit #68 draws the build-time period pressed)", compare(A, (pressed, "/nowhere")) == [])
    ok("...unless --strict-pressed is given", compare(A, (pressed, "/nowhere"), strict_pressed=True) != [])
    ok("the pressed attribute is ignored on the period buttons only: a changed aria-pressed inside a row is still caught", compare(A, (parse(page((row % "").replace('class="wn-ta"', 'class="wn-ta" aria-pressed="true"') + row % "")), "/nowhere")) != [])
    ok("a real difference beside a changed pressed button still fails", compare(A, (parse(page(row % "" + row % "").replace('aria-pressed="false"', 'aria-pressed="true"').replace('data-days="7"', 'data-days="8"')), "/nowhere")) != [])
    import tempfile
    d = tempfile.mkdtemp()
    os.makedirs(os.path.join(d, "whats-new"))
    os.makedirs(os.path.join(d, "whats-new-older"))
    data = '<script type="application/json" id="wn-data">' + json.dumps({"c": [["2026-10-01", 5, 3, 1]], "b": "/whats-new-older/"}) + "</script>"
    open(os.path.join(d, "whats-new", "index.html"), "w").write(page(row % "", data))
    json.dump({"v": 1, "html": row % ""}, open(os.path.join(d, "whats-new-older", "2026-10-01.json"), "w"))
    ok("with --with-older, a page plus its files equals the old page", compare(A, (load(d), d), True) == [])
    ok("without --with-older the same pair differs (a row is in a file)", compare(A, (load(d), d), False) != [])
    print("wn_compat selftest: " + ("all ok" if not bad else "%d FAILED" % bad))
    return 1 if bad else 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--before")
    ap.add_argument("--after")
    ap.add_argument("--with-older", action="store_true")
    ap.add_argument("--strict-pressed", action="store_true", help="also compare which period button is aria-pressed (ignored by default)")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        sys.exit(selftest())
    if not (a.before and a.after):
        ap.error("--before and --after are required")
    d = compare(load(a.before), (load(a.after), a.after), a.with_older, a.strict_pressed)
    for x in d:
        print("  FAIL  " + x)
    if not d:
        b = facts(load(a.before), (), a.strict_pressed)
        print("  ok    wn_compat: %d rows, %d period buttons, %d chips, %d receipts keys: the same" % (len(b["rows"]), len(b["periods"]), len(b["chips"]), len(b["data-key"])))
    sys.exit(1 if d else 0)
