#!/usr/bin/env python3
"""sourcelink.py on invented pages: what it must link, and what it must leave alone. Exit 1 on any failure."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sourcelink as S  # noqa: E402

RECORDS = [
    {"id": "r1", "kind": "catalogue-entry", "label": "A will", "url": "https://example.org/details/D1", "key": ["PROB 11/1/2"]},
    {"id": "r2", "kind": "catalogue-search", "label": "A census piece", "url": "https://example.org/results?_q=HO", "key": ["HO 107/9"]},
    {"id": "r3", "label": "Withheld", "url": "https://example.org/items/ITM9999999", "key": ["ITM9999999"], "living": True},
    {"id": "r4", "label": "Too plain", "url": "https://example.org/x", "key": ["Smith"]},
]
OWN = {
    "tables": {"act": {"Alpha|Births|1861|8": "https://example.org/act8"}, "vol": {"Alpha|Births|1862": ["u1"], "Alpha|Births|1863": ["u2", "u3"]}},
    "patterns": [{"re": r"(?:(?P<c>Alpha|Beta),\s+)?(?P<k>Births)\s+(?P<y>\d{4})(?:,?\s+act\s+(?P<a>\d+))?",
                  "carry": {"c": r"\b(Alpha|Beta)\b"},
                  "lookup": [{"table": "act", "key": "{c}|{k}|{y}|{a}", "grade": "record"},
                             {"table": "vol", "key": "{c}|{k}|{y}", "url": "https://example.org/vol/{0}", "grade": "register"}]}],
    "names": [{"name": "Morning Herald", "url": "https://example.org/search-newspapers", "grade": "search"},
              {"name": "Lady's Newspaper", "url": "https://example.org/search-newspapers", "grade": "search"},
              {"name": "Town Magazine", "url": ""}],
}
RULES = S.Rules(RECORDS, OWN)
fails = []


def run(body):
    return S.link_page("<html><head></head><body><main>%s</main></body></html>" % body, RULES)


def check(what, body, links, lost=()):
    out, done, missing = run(body)
    got = [(g, w) for g, w, _u in done]
    if got != list(links) or sorted(missing) != sorted(lost):
        fails.append("%s: linked %r, no address %r" % (what, got, missing))
    again = S.link_page(out, RULES)
    if again[0] != out:
        fails.append("%s: a second run changed the page" % what)
    return out


check("a record key, in a heading div", '<div class="lab">PROB 11/1/2 · proved</div>', [("record", "PROB 11/1/2")])
check("a search row says search", "<p>HO 107/9</p>", [("search", "HO 107/9")])
check("once in a passage", "<p>PROB 11/1/2 and again PROB 11/1/2</p><p>PROB 11/1/2</p>", [("record", "PROB 11/1/2")] * 2)
check("an expired session address stays text", "<p>http://www.national.archsrch.gov.za/sm300cv/smws/sm30ddf0?2025&amp;DN=1</p>", [])
check("a withheld row, by key and by identifier", "<p>ITM9999999</p>", [])
check("a plain word is no key", "<p>Smith</p>", [])
check("inside a link, h1, code, or exempt", '<h1>HO 107/9</h1><p><a href="/x">PROB 11/1/2</a> <code>HO 107/9</code></p><div data-no-sourcelink><p>HO 107/9</p></div>', [])
check("outside main nothing", "</main><footer>HO 107/9</footer><main>", [])
check("an act, then the volume, the place carried", "<p>Alpha, Births 1861 act 8; Births 1862 act 3</p>",
      [("record", "Alpha, Births 1861 act 8"), ("register", "Births 1862 act 3")])
check("the place carried from a linked name", '<p><a href="/p/">Alpha</a>, Births 1861 act 8</p>', [("record", "Births 1861 act 8")])
check("a place is never borrowed from another passage", "<p>Alpha, Births 1861 act 8</p><p>Births 1862</p>", [("record", "Alpha, Births 1861 act 8")], ["Births 1862"])
check("no place, no guess", "<p>Births 1861 act 8</p>", [], ["Births 1861 act 8"])
check("two volumes, no choice", "<p>Alpha, Births 1863</p>", [], ["Alpha, Births 1863"])
check("a title, with either apostrophe", "<p>In Lady’s Newspaper and the Morning Herald.</p>", [("search", "Lady’s Newspaper")])
check("another paper with the same ending", "<p>The Sydney Morning Herald said so.</p>", [])
check("a title with no address", "<p>Town Magazine, May</p>", [], ["Town Magazine"])
check("identifiers", "<p>ark 3:1:3QS7-L99C-G3FD, film 004098791, nla.news-article123</p>",
      [("record", "3:1:3QS7-L99C-G3FD"), ("register", "film 004098791"), ("record", "nla.news-article123")])
check("a printed address, not its full stop", "<p>See https://example.org/a/b.</p>", [("link", "https://example.org/a/b")])
check("a bracket inside an address is part of it", "<p>https://example.org/Name_(1582-1670) and so on</p>", [("link", "https://example.org/Name_(1582-1670)")])
check("a bracket around an address is not", "<p>(see https://example.org/Name_(a)) (https://example.org/c)</p>",
      [("link", "https://example.org/Name_(a)"), ("link", "https://example.org/c")])
check("an address with a bracket never closed is only part of one", "<p>https://example.org/Name_(1582</p>", [])
check("a signed download address stays text", "<p>https://example.org/f.pdf?Expires=1&amp;Signature=abc https://example.org/g.pdf?%s__</p>" % ("x" * 60), [])
out = check("entities keep their place", "<p>Lady&#39;s Newspaper &amp; PROB&nbsp;11/1/2</p>", [("search", "Lady's Newspaper"), ("record", "PROB 11/1/2")])
if "Lady&#39;s Newspaper</a> &amp; <a" not in out or "PROB&nbsp;11/1/2</a>" not in out:
    fails.append("entities: the page's own text was rewritten")
out, _d, _l = run("<script>var a = 'HO 107/9';</script><style>/* HO 107/9 */</style><p>x</p>")
if "src-link" in out:
    fails.append("script or style was linked")
out, _d, _l = run("<p>HO 107/9</p>")
if out.count("<style data-sourcelink>") != 1 or "data-cite" in out:
    fails.append("the style is added once, and a search link does not count as a citation of the record")

import json  # noqa: E402
import tempfile  # noqa: E402

with tempfile.TemporaryDirectory() as root:
    os.makedirs(os.path.join(root, "site", "src", "data"))
    with open(os.path.join(root, "site", "src", "data", "records.json"), "w") as fh:
        json.dump({"vol": {"Alpha|Births|1862": ["u1"]}}, fh)
    with open(os.path.join(root, "site", "src", "data", "source-links.json"), "w") as fh:
        json.dump({"tables": {"vol": {"file": "site/src/data/records.json", "at": "vol"}}, "patterns": [
            {"re": r"Births (?P<y>\d{4})", "carry": {"c": r"\b(Alpha)\b"},
             "lookup": [{"table": "vol", "key": "{c}|Births|{y}", "url": "https://example.org/vol/{0}", "grade": "register", "title": "{c} {y}"}]},
            {"re": r"item (?P<id>\d{4,})", "carry": {"n": r"\b(NAA)\b"}, "need": ["n"], "url": "https://example.org/item/{id}", "grade": "record"}]}, fh)
    RULES = S.load_rules(root)
    out = check("a table the archive builds, with a filled tooltip", "<p>Alpha, Births 1862</p>", [("register", "Births 1862")])
    if 'title="Alpha 1862. ' not in out:
        fails.append("the tooltip was not filled: %s" % out)
    with open(os.path.join(root, "v.tsv"), "w") as fh:
        fh.write("kind\tyear\tark\nDeaths\t1870\tu9\nDeaths\t1871\t\nDeaths\t1872\ta\nDeaths\t1872\tb\n")
    own = {"tables": {"t": {"file": "v.tsv", "key": "Gamma|{kind}|{year}", "value": "https://example.org/{ark}"}}, "patterns": [
        {"re": r"Deaths (?P<y>\d{4})", "carry": {"c": {"re": r"\b(Gamma)\b", "stop": r"\b(?:Gamma|Delta)\b"}}, "lookup": [{"table": "t", "key": "{c}|Deaths|{y}"}]}]}
    R2 = S.Rules([], own, root=root)
    got = [w for _g, w, _u in S.link_page("<main><p>Gamma, Deaths 1870; Deaths 1872</p><p>Gamma, then Delta, Deaths 1870</p></main>", R2)[1]]
    if got != ["Deaths 1870"]:
        fails.append("a table read from a tab-separated file, and a place named in between stops the carry: %r" % got)
    held = "https://www.familysearch.org/ark:/61903/3:1:3QS7-AAAA-BBBB?cc=1&wc=9ZZZ-A11%3A2"
    two = "https://www.familysearch.org/ark:/61903/3:1:3QS7-CCCC-DDDD?cc=1&wc="
    with open(os.path.join(root, "log.json"), "w") as fh:
        json.dump([{"url": held}, {"url": two + "9ZZZ-C33"}, {"url": two + "9ZZZ-D44"},
                   {"url": "https://www.familysearch.org/ark:/61903/3:1:9ZZZ-E55?wc=9ZZZ-E55"}], fh)
    R3 = S.Rules([], {"waypoints": ["log.json"]}, root=root)
    got = [(g, w, u) for g, w, u in S.link_page("<main><p>waypoint 9ZZZ-A11, and 9ZZZ-B22, 9ZZZ-C33, 9ZZZ-D44, 9ZZZ-E55</p><p>9ZZZ-A11-X</p></main>", R3)[1]]
    if got != [("register", "9ZZZ-A11", held)]:
        fails.append("a volume id is linked only to an address the archive holds: %r" % got)
    check("an item number needs its archive named", "<p>item 12345</p>", [], ["item 12345"])
    check("and is linked when it is", "<p>NAA: A1, item 12345</p>", [("record", "item 12345")])

for f in fails:
    print("FAIL", f)
print("sourcelink selftest: %s" % ("%d failure(s)" % len(fails) if fails else "ok"))
sys.exit(1 if fails else 0)
