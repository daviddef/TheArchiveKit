#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Link the sources the built pages name: record numbers, register citations, newspapers, magazines and books.

    python3 sourcelink.py --dist dist --root ..              # rewrite the built pages
    python3 sourcelink.py --dist dist --root .. --check      # change nothing; print what a run would do
    ... --report private/sourcelink-report.json              # also list what was linked and what could not be (never publish it)

It runs after the build (and after autolink.py), on the HTML, so it reaches every place a citation is printed: prose, headings made of
<div>, tables, source lines under a correction, captions. Nobody has to edit a page.

NOTHING IS GUESSED. An address comes from one of four places, and nowhere else:
  1. an identifier that has a public resolver (a FamilySearch or Antenati ark, a FamilySearch film number, a Trove id, a Queensland
     State Archives item, an address already printed as text);
  2. the archive's records table, site/src/data/records.json (the table <Rec> reads), by a row's `key`;
  3. the archive's own rules, site/src/data/source-links.json (see docs/source-links.md), which may also name the data files whose
     FamilySearch addresses open each register volume;
  4. nothing else. A citation with no address stays as plain text and is listed in the report.

EVERY LINK SAYS WHAT IT LEADS TO, so a search page is never passed off as the record:
  record      the record or article itself
  register    the volume or film that holds it, not the page
  collection  the set it belongs to
  search      a search form: the reader still has to look
  own         a page of this archive
  link        an address that was printed on the page

A records row flagged `living` or `hold` is never linked, by its key or by any identifier in its address.
Text already inside a link is left alone, as are <h1>, navigation, code, and anything inside [data-no-sourcelink] or [data-cite-exempt].

OLDER-DAY FILES (What's new v3, 28 December 2026): `/whats-new/` keeps its older days in files (`<base><key>.json`, `{"v":1,"key":..,"html":"<div class=wn-day>..."}`), drawn
by the same component and put into the page in a browser. Their HTML is not a built page, so the pass above never saw it and a source name that is a link on the page
was plain text once its day moved into a file. The same rules now run over the `html` of every file the page's own `#wn-data` lists (its folder `b`, each key in `c`),
and over any `whats-new*older*/*.json` that is not listed; the fragment is read as if all of it were inside <main>. A file is written back only when a link was added,
in the compact form the route wrote it. If a page has links only in its files, the page gets the stylesheet too.
"""
import argparse
import csv
import glob
import html as _html
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import outdir as _outdir  # noqa: E402
from wnolder import older_files  # noqa: E402       # the files a built /whats-new/ lists in its #wn-data (one reader for every tool)

TOKEN = re.compile(r'<!--.*?-->|<!\[CDATA\[.*?\]\]>|<![^>]*>|<\?.*?\?>|</[A-Za-z][^>]*>|<[A-Za-z](?:"[^"]*"|\'[^\']*\'|[^>"\'])*>', re.S)
TAGNAME = re.compile(r"</?([A-Za-z][^\s/>]*)")
HREF = re.compile(r"""\shref\s*=\s*(?:"([^"]*)"|'([^']*)')""")
SKIPATTR = re.compile(r"\sdata-(?:no-sourcelink|cite-exempt)(?=[\s=/>])")
ENT = re.compile(r"&(#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);")
SKIP_TAGS = {"a", "h1", "nav", "script", "style", "code", "pre", "textarea", "title", "svg", "math", "button", "select", "option",
             "summary", "template", "noscript", "label"}
RAW_TEXT = {"script", "style", "textarea", "title"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
BLOCKS = {"p", "li", "dd", "dt", "tr", "blockquote", "figcaption", "caption", "div", "section", "article", "aside", "header",
          "footer", "table", "ul", "ol", "dl", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "main", "details"}
GRADES = ("record", "register", "collection", "search", "own", "link")
CITES = {"record", "register", "own"}          # what the linking standard (checkstandard) may count as a link to the record
TITLES = {"record": "Opens the record", "register": "Opens the register or film that holds it, not the page",
          "collection": "Opens the collection it belongs to", "search": "Opens a search page: the entry still has to be found",
          "own": "This archive's own page", "link": "Opens the address"}
# a capitalised word that may stand before a title without being part of it («In Lady's Newspaper»); any other one makes it a different
# title («Sydney Morning Herald» is not the «Morning Herald»)
LEADS = {"the", "a", "an", "and", "also", "as", "at", "both", "but", "by", "from", "in", "its", "of", "on", "or", "see", "so", "that", "this",
         "then", "to", "his", "her", "their", "same", "when", "where", "with", "while", "no", "not", "one", "only", "read"}
LEAD = re.compile(r"(?<![^\W_])([A-Z\u00c0-\u017d][\w'\-]*) $")
# a printed address that is not worth following: a visitor counter, one that carries a search session, or a signed download address, which
# stops working within hours or days of being copied
NOT_LINKABLE = re.compile(r"goatcounter\.com|googletagmanager|google-analytics|national\.archsrch\.gov\.za/sm300cv/smws/sm30ddf0\?"
                          r"|[?&](?:Signature|Key-Pair-Id|X-Amz-Signature)=|\?[^=&\s]{40,}__$", re.I)
CUT_SHORT = re.compile(r"[^\s<>\"'«»|()]*\(")      # a bracket opened inside an address and never closed: what is printed is only part of it
FRONT = re.compile(r"^https?://[^/]+/?(?:[?#].*)?$|/search(?:-newspapers)?/?(?:[?#].*)?$|/search/results|[?&](?:q|_q|search|query|surname)=", re.I)

WAYPOINT = re.compile(r"(?<![\w:/=-])[0-9A-Z]{4}-[0-9A-Z]{3}(?![\w-])")
HELD = re.compile(r"""https://(?:www\.)?familysearch\.org/ark:/61903/3:1:(?P<image>[0-9A-Z-]+)\?[^\s"'<>\\]*?\bwc=(?P<wp>[0-9A-Z]{4}-[0-9A-Z]{3})(?![0-9A-Z-])[^\s"'<>\\]*""")

# identifiers that resolve by themselves: (pattern, address, grade)
BUILTIN = [
    # a bracket belongs to the address only when it opens inside it: «(see https://…/a)» ends at the a, «…/Name_(1582-1670)» keeps both
    (re.compile(r"https?://(?:\([^\s<>\"'«»|()]*\)|[^\s<>\"'«»|()])*(?:\([^\s<>\"'«»|()]*\)|[^\s<>\"'«»|.,;:!?()\]}…])"), "{0}", "link"),
    (re.compile(r"(?<![\w:/-])(?:ark:/61903/)?(?P<id>[13]:[12]:[0-9A-Z]{3,5}(?:-[0-9A-Z]{1,5}){1,3})(?![\w-])"),
     "https://www.familysearch.org/ark:/61903/{id}", "record"),
    (re.compile(r"(?<![\w/-])(?P<id>an_ua\d{4,})(?![\w-])"), "https://antenati.cultura.gov.it/ark:/12657/{id}", "register"),
    (re.compile(r"(?<![\w/-])(?P<id>nla\.news-(?:article|page)\d+)(?![\w-])"), "https://nla.gov.au/{id}", "record"),
    (re.compile(r"(?<![\w/-])(?P<id>ITM\d{5,})(?![\w-])"), "https://www.archivessearch.qld.gov.au/items/{id}", "record"),
    (re.compile(r"\b(?:film|DGS|microfilm)\s*(?:number\s*|no\.?\s*)?0*(?P<id>[1-9]\d{5,8})\b", re.I),
     "https://www.familysearch.org/search/film/{id9}", "register"),
]

STYLE = ('<style data-sourcelink>'
         'a.src-link{color:var(--accent,inherit);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.18em;overflow-wrap:anywhere}'
         'a.src-link::after{font-size:.7em;letter-spacing:.03em;white-space:nowrap;opacity:.8;margin-left:.22em}'
         'a.src-link[data-grade=record]::after{content:"\\2197"}'
         'a.src-link[data-grade=register]::after{content:"register \\2197"}'
         'a.src-link[data-grade=collection]::after{content:"collection \\2197"}'
         'a.src-link[data-grade=search]{text-decoration-style:dashed}'
         'a.src-link[data-grade=search]::after{content:"search \\2197"}'
         '</style>')


class Refusal(Exception):
    pass


def safe_url(u):
    if not isinstance(u, str):
        return None
    u = u.strip()
    if not u or re.search(r"[\s<>\"\x00-\x1f]", u):
        return None
    if re.match(r"https?://[^/?#]+", u, re.I):
        return u
    if u.startswith("/") and not u.startswith("//") and "\\" not in u:
        return u
    return None


def grade_of(url, kind=None, given=None):
    if given:
        if given not in GRADES:
            raise Refusal("unknown grade %r: one of %s" % (given, ", ".join(GRADES)))
        return given
    if url.startswith("/"):
        return "own"
    k = (kind or "").lower()
    if k == "catalogue-entry":
        return "record"
    if "search" in k or FRONT.search(url):
        return "search"
    if k in ("film", "volume", "register"):
        return "register"
    if k in ("collection", "series", "source"):
        return "collection"
    return "record"


def waypoints(files, root):
    """FamilySearch volume ids -> an address the archive already holds that opens that volume. Files listed first are preferred.
    An image written down under two different volumes is trusted for neither, and an address whose image id is not one is passed over."""
    held, under = [], {}
    for pattern in files:
        hits = sorted(glob.glob(os.path.join(glob.escape(root), pattern)))
        if not hits:
            raise Refusal("source-links.json: waypoints: no file matches %s" % pattern)
        for path in hits:
            with open(path, encoding="utf-8") as fh:
                found = sorted(HELD.finditer(fh.read()), key=lambda m: (len(m.group(0)), m.group(0)))
            for m in found:
                under.setdefault(m.group("image"), set()).add(m.group("wp"))
                held.append(m)
    out = {}
    for m in held:
        if len(under[m.group("image")]) == 1 and m.group("image").count("-") >= 2 and safe_url(m.group(0)):
            out.setdefault(m.group("wp"), m.group(0))
    return out


def fill(title, groups):
    """A tooltip that names what was matched: «Antenati: {c}, {k} {y}»."""
    return title.format(**groups) if title else title


def tsv_table(name, path, key, value):
    """key -> every value the file gives it; a row that leaves a named column empty is passed over."""
    out = {}
    try:
        with open(path, encoding="utf-8") as fh:
            for row in csv.DictReader(fh, delimiter="\t"):
                need = re.findall(r"\{(\w+)\}", key + value)
                if all((row.get(c) or "").strip() for c in need):
                    clean = {c: (row[c] or "").strip() for c in need}
                    hits = out.setdefault(key.format(**clean), [])
                    if value.format(**clean) not in hits:
                        hits.append(value.format(**clean))
    except (OSError, KeyError, TypeError) as e:
        raise Refusal("source-links.json: table %r cannot be read from %s: %r" % (name, path, e))
    if not out:
        raise Refusal("source-links.json: table %r: %s gave no row" % (name, path))
    return out


def truthy(v):
    return v not in (None, False, 0, "", "0") and str(v).lower() != "false"


def read_json(path):
    if not os.path.isfile(path):
        return None
    with open(path, encoding="utf-8") as fh:
        try:
            return json.load(fh)
        except ValueError as e:
            raise Refusal("%s is not JSON: %s" % (path, e))


APOS = str.maketrans({"\u2019": "'", "\u2018": "'", "\u02bc": "'"})   # one character for one, so positions hold


def word_re(words):
    """The words as typed, not inside a longer word; a run of white space matches any run."""
    words = words.translate(APOS)
    body = r"\s+".join(re.escape(w) for w in words.split())
    return (r"(?<![^\W_])" if words[:1].isalnum() else "") + body + (r"(?![^\W_])" if words[-1:].isalnum() else "")


class Rules:
    def __init__(self, records=None, own=None, base="", root=""):
        self.base = base.rstrip("/")
        self.found = []          # patterns and identifiers, tried on every run of text: (compiled, resolver, priority)
        self.index = {}          # keys and titles by their first word, tried only on text that holds that word
        self.blocked = set()     # addresses and keys that must never be linked
        own = own or {}
        tables = {name: self._table(name, t, root) for name, t in (own.get("tables") or {}).items()}
        rows = records if isinstance(records, list) else (records or {}).get("records", []) if isinstance(records, dict) else []
        rows = [r for r in rows if isinstance(r, dict)]
        for r in rows:
            if truthy(r.get("living")) or truthy(r.get("hold")):
                self.blocked.update(str(k).casefold() for k in [r.get("id"), r.get("url")] + self._keys(r) if k)
        for r in rows:
            url = safe_url(r.get("url"))
            if not url or truthy(r.get("living")) or truthy(r.get("hold")):
                continue
            for k in self._keys(r):
                if len(k) < 5 or not (re.search(r"\d", k) or len(k.split()) >= 3):
                    continue          # a short or plain word as a key would link ordinary prose
                self._literal(k, self._fixed(url, grade_of(url, r.get("kind"))), 1)      # a row's label is not copied into the page
        for p in own.get("patterns", []):
            try:
                cre = re.compile(p["re"])
                carry = {g: tuple(re.compile(y) if y else None for y in ((x.get("re"), x.get("stop")) if isinstance(x, dict) else (x, None)))
                         for g, x in (p.get("carry") or {}).items()}
            except (KeyError, TypeError, re.error) as e:
                raise Refusal("source-links.json: a pattern does not compile: %s" % e)
            self.found.append((cre, self._pattern(p, carry, tables), 0))
        volumes = waypoints(own.get("waypoints") or [], root)
        if volumes:
            self.found.append((WAYPOINT, self._volume(volumes), 3))
        for n in own.get("names", []):
            url = safe_url(n.get("url"))
            if not n.get("name") or (n.get("url") and not url):
                raise Refusal("source-links.json: every entry in names needs a name, and a usable url or none at all")
            res = self._title(url, grade_of(url, n.get("kind"), n.get("grade")) if url else None, n.get("title"))
            for words in [n["name"]] + list(n.get("also", [])):
                self._literal(words, res, 2)
        for cre, tpl, grade in BUILTIN:
            self.found.append((cre, self._builtin(tpl, grade), 3))

    @staticmethod
    def _volume(volumes):
        def run(m, before):
            url = volumes.get(m.group(0))
            return (url, "register", None) if url else False       # an id the archive holds no address for is left unremarked
        return run

    def _literal(self, words, resolve, prio):
        entry = (re.compile(word_re(words)), resolve, prio)
        first = re.search(r"\w+", words.translate(APOS))
        if first:                       # an archive may hold thousands of keys: each is tried only where its first word stands
            self.index.setdefault(first.group(0), []).append(entry)
        else:
            self.found.append(entry)

    @staticmethod
    def _table(name, t, root):
        """A table typed into the rules, or one the archive already holds: {"file": "site/src/data/records.json", "at": "vol"}, or a
        tab-separated file read as {"file": "data/x.tsv", "key": "{place}|{year}", "value": "{ark}"}."""
        if "file" not in t:
            return t
        if t["file"].endswith(".tsv"):
            return tsv_table(name, os.path.join(root, t["file"]), t.get("key"), t.get("value"))
        got = read_json(os.path.join(root, t["file"]))
        for part in str(t.get("at") or "").split("."):
            got = got.get(part) if part and isinstance(got, dict) else got
        if not isinstance(got, dict) or not got:
            raise Refusal("source-links.json: table %r: no table at %s %s" % (name, t["file"], t.get("at") or ""))
        return got

    @staticmethod
    def _keys(r):
        k = r.get("key")
        return [str(x) for x in (k if isinstance(k, list) else [k]) if x]

    @staticmethod
    def _fixed(url, grade):
        return lambda m, before: (url, grade, None)

    @staticmethod
    def _title(url, grade, tip):
        """A newspaper, magazine or book by its title. With no url it is only reported as having no address."""
        def run(m, before):
            lead = LEAD.search(m.string[:m.start()])
            if lead and lead.group(1).casefold() not in LEADS:
                return False
            return (url, grade, tip) if url else None
        return run

    @staticmethod
    def _builtin(tpl, grade):
        def run(m, before):
            d = {k: v for k, v in m.groupdict().items() if v}
            if "id" in d:
                d["id9"] = d["id"].zfill(9)
            url = tpl.format(m.group(0), **d)
            if NOT_LINKABLE.search(url) or (grade == "link" and CUT_SHORT.match(m.string, m.end())):
                return False
            return (url, grade_of(url, None, None if grade == "record" else grade), None)
        return run

    def _pattern(self, p, carry, tables):
        def run(m, before):
            g = {k: (v or "") for k, v in m.groupdict().items()}
            for name, (cre, stop) in carry.items():
                if not g.get(name):
                    text, seen = before + m.string[:m.start()], None
                    for seen in cre.finditer(text):
                        pass
                    got = (seen.group(1) if seen and seen.groups() else seen.group(0)) if seen else ""
                    if got and stop and any(x.group(0) not in got for x in stop.finditer(text, seen.end())):
                        got = ""          # something else was named in between: whose it is cannot be told
                    g[name] = got
            for name, table in (p.get("alias") or {}).items():
                g[name] = table.get(g.get(name), g.get(name))
            if not all(g.get(name) for name in p.get("need", [])):
                return None
            for look in p.get("lookup", []):
                try:
                    key = look["key"].format(**g)
                except KeyError as e:
                    raise Refusal("source-links.json: a key names a group the pattern has not: %s" % e)
                if "" in key.split("|"):
                    continue
                hit = tables.get(look["table"], {}).get(key)
                if isinstance(hit, list):
                    hit = hit[0] if len(hit) == 1 else None        # two volumes and nothing to choose between them: no link
                if hit:
                    url = safe_url(look.get("url", "{0}").format(hit, **g))
                    if url:
                        return (url, grade_of(url, None, look.get("grade")), fill(look.get("title"), g))
            if p.get("url") and all(g.get(x) for x in re.findall(r"\{(\w+)\}", p["url"])):
                url = safe_url(p["url"].format(**g))
                if url:
                    return (url, grade_of(url, None, p.get("grade")), fill(p.get("title"), g))
            return None
        return run

    def matches(self, plain, before):
        """The links for one run of text: [(start, end, url, grade, title)], none overlapping, and the citations found with no address."""
        cand, missing = [], []
        plain, before = plain.translate(APOS), before.translate(APOS)
        words = dict.fromkeys(re.findall(r"\w+", plain))
        for cre, resolve, prio in [e for w in words for e in self.index.get(w, ())] + self.found:
            for m in cre.finditer(plain):
                if m.end() <= m.start() or m.group(0).casefold() in self.blocked:
                    continue
                got = resolve(m, before)
                if got is False:
                    continue
                if got is None:
                    missing.append((m.start(), m.end()))
                    continue
                url, grade, title = got
                if url.casefold() in self.blocked or any(b in url.casefold() for b in self.blocked if len(b) > 7):
                    continue
                if url.startswith("/"):
                    url = self.base + url
                cand.append((m.start(), prio, -(m.end() - m.start()), m.end(), url, grade, title))
        cand.sort(key=lambda c: c[:3])
        out, upto = [], 0
        for start, _p, _l, end, url, grade, title in cand:
            if start >= upto:
                out.append((start, end, url, grade, title))
                upto = end
        lost = sorted({(a, b) for a, b in missing if not any(a < e and s < b for s, e, *_ in out)})
        return out, lost


def decode(raw):
    """The text with entities read, and for each character where it starts and ends in the raw text."""
    chars, span, pos = [], [], 0
    for m in ENT.finditer(raw):
        for k in range(pos, m.start()):
            chars.append(raw[k]); span.append((k, k + 1))
        for c in _html.unescape(m.group(0)):
            chars.append(c); span.append((m.start(), m.end()))
        pos = m.end()
    for k in range(pos, len(raw)):
        chars.append(raw[k]); span.append((k, k + 1))
    return "".join(chars).replace("\xa0", " "), span


def anchor(words, url, grade, title):
    attrs = ' class="src-link" data-grade="%s" href="%s"' % (grade, _html.escape(url, quote=True))
    if grade in CITES:
        attrs += " data-cite"
    tip = (title if grade == "record" else "%s. %s" % (title.rstrip("."), TITLES[grade])) if title else TITLES[grade]
    attrs += ' title="%s"' % _html.escape(tip, quote=True)
    if url.startswith(("http://", "https://")):
        attrs += ' rel="noopener"'
    return "<a%s>%s</a>" % (attrs, words)


def link_page(page, rules, scope="main", fragment=False):
    """(new page, [(grade, words, url)], [words with no address]). `fragment`: the text is a piece of a page (the HTML of an older-days file): all of it is in scope, and no <style> is added."""
    pieces, pos = [], 0
    stack, in_scope, skip = [], (1 if fragment else 0), 0          # stack: (name, opened scope, skips)
    block, linked = [], set()                 # the text of the passage so far, and the addresses already linked in it
    done, lost, raw_until = [], [], None

    def new_block():
        block.clear()
        linked.clear()

    def text(a, b):
        nonlocal pieces
        raw = page[a:b]
        if not raw:
            return
        if not in_scope:
            pieces.append(raw)
            return
        plain, span = decode(raw)
        if skip:
            block.append(plain)
            pieces.append(raw)
            return
        got, missing = rules.matches(plain, " ".join(block) + " ")
        out, at = [], 0
        for s, e, url, grade, title in got:
            if url in linked:
                continue
            ra, rb = span[s][0], span[e - 1][1]
            if ra < at:
                continue
            linked.add(url)
            out.append(raw[at:ra])
            out.append(anchor(raw[ra:rb], url, grade, title))
            at = rb
            done.append((grade, plain[s:e], url))
        out.append(raw[at:])
        lost.extend(plain[s:e] for s, e in missing)
        block.append(plain)
        pieces.append("".join(out))

    for m in TOKEN.finditer(page):
        tag = m.group(0)
        name_m = TAGNAME.match(tag)
        name = name_m.group(1).lower() if name_m else ""
        if raw_until:                         # inside <script> or <style>: only its own closing tag counts
            if tag.startswith("</") and name == raw_until:
                raw_until = None
            else:
                continue
            pieces.append(page[pos:m.end()])
            pos = m.end()
            while stack:
                n, sc, sk = stack.pop()
                in_scope -= sc; skip -= sk
                if n == name:
                    break
            continue
        text(pos, m.start())
        pieces.append(tag)
        pos = m.end()
        if not name:
            continue
        if name in BLOCKS:
            new_block()
        if tag.startswith("</"):
            if any(n == name for n, _s, _k in stack):
                while stack:
                    n, sc, sk = stack.pop()
                    in_scope -= sc; skip -= sk
                    if n == name:
                        break
            continue
        if name in VOID or tag.endswith("/>"):
            continue
        if name == "a" and in_scope:          # a passage that already links an address is not given a second link to it
            href = HREF.search(tag)
            if href:
                linked.add(_html.unescape(href.group(1) if href.group(1) is not None else href.group(2)))
        sc = 1 if name == scope else 0
        sk = 1 if name in SKIP_TAGS or SKIPATTR.search(tag) else 0
        stack.append((name, sc, sk))
        in_scope += sc; skip += sk
        if name in RAW_TEXT:
            raw_until = name
    if raw_until:
        pieces.append(page[pos:])
    else:
        text(pos, len(page))
    out = "".join(pieces)
    if done and not fragment and "<style data-sourcelink>" not in out:
        i = out.lower().find("</head>")
        out = out[:i] + STYLE + out[i:] if i >= 0 else STYLE + out
    return out, done, lost


def load_rules(root, base=""):
    data = os.path.join(root, "site", "src", "data")
    return Rules(read_json(os.path.join(data, "records.json")), read_json(os.path.join(data, "source-links.json")), base, root)


def html_pages(dist):
    for d, ds, fs in os.walk(dist):
        ds[:] = sorted(x for x in ds if x not in ("node_modules", "_astro", ".git"))
        for f in sorted(fs):
            if f.lower().endswith(".html"):
                yield os.path.join(d, f)


def stray_older_files(dist):
    """`whats-new*older*/*.json` that no page listed (the route's folder is the archive's to name)."""
    for d, ds, fs in os.walk(dist):
        ds[:] = sorted(x for x in ds if x not in ("node_modules", "_astro", ".git"))
        if re.match(r"whats-new.*older", os.path.basename(d)):
            for f in sorted(fs):
                if f.lower().endswith(".json"):
                    yield os.path.join(d, f)


def link_older(path, rules, scope="main"):
    """(new file text or None when nothing changes, [(grade, words, url)], [words with no address]) for one older-days file."""
    with open(path, encoding="utf-8", errors="surrogateescape", newline="") as fh:
        raw = fh.read()
    try:
        d = json.loads(raw)
    except ValueError:
        return None, [], []
    if not isinstance(d, dict) or not isinstance(d.get("html"), str):
        return None, [], []
    new, done, lost = link_page(d["html"], rules, scope, fragment=True)
    if new == d["html"]:
        return None, done, lost
    d["html"] = new
    return json.dumps(d, ensure_ascii=False, separators=(",", ":")), done, lost


def main(argv=None):
    ap = argparse.ArgumentParser(description="Link the sources the built pages name.")
    ap.add_argument("--dist", default="dist")
    ap.add_argument("--root", default="..", help="the archive's root: its site/src/data holds records.json and source-links.json")
    ap.add_argument("--base", default="", help="the path the site is served under, for the archive's own addresses")
    ap.add_argument("--scope", default="main")
    ap.add_argument("--check", action="store_true", help="change nothing")
    ap.add_argument("--report", help="write what was linked and what had no address (page by page; keep it private)")
    a = ap.parse_args(argv)
    dist = _outdir.resolve(a.dist)
    try:
        rules = load_rules(a.root, a.base)
        pages = list(html_pages(dist)) if os.path.isdir(dist) else []
        if not pages:
            raise Refusal("no built page under %s: nothing was examined" % dist)
        counts, changed, lost_n, report = dict.fromkeys(GRADES, 0), 0, 0, []
        seen_older, n_older, changed_older = set(), 0, 0

        def do_older(path, dest):
            """link one older-days file; True when it got a link"""
            nonlocal lost_n, changed, changed_older, n_older
            if path in seen_older:
                return False
            seen_older.add(path)
            n_older += 1
            text, done, lost = link_older(path, rules, a.scope)
            for g, _w, _u in done:
                counts[g] += 1
            lost_n += len(lost)
            if done or lost:
                report.append({"page": os.path.relpath(path, dist), "linked": done, "noAddress": lost})
            if text is not None:
                changed += 1
                changed_older += 1
                if not a.check:
                    with open(path, "w", encoding="utf-8", errors="surrogateescape", newline="") as fh:
                        fh.write(text)
                return True
            return False

        for p in pages:
            with open(p, encoding="utf-8", errors="surrogateescape", newline="") as fh:
                page = fh.read()
            if re.search(r'<meta[^>]+http-equiv="refresh"', page[:2000], re.I):
                continue
            new, done, lost = link_page(page, rules, a.scope)
            for g, _w, _u in done:
                counts[g] += 1
            lost_n += len(lost)
            if done or lost:
                report.append({"page": os.path.relpath(p, dist), "linked": done, "noAddress": lost})
            if sum(1 for f in older_files(dist, page, a.base) if do_older(f, p)) and "<style data-sourcelink>" not in new:
                i = new.lower().find("</head>")
                new = new[:i] + STYLE + new[i:] if i >= 0 else STYLE + new
            if new != page:
                changed += 1
                if not a.check:
                    with open(p, "w", encoding="utf-8", errors="surrogateescape", newline="") as fh:
                        fh.write(new)
        for f in stray_older_files(dist):
            do_older(f, None)
    except Refusal as e:
        print("sourcelink: REFUSED. %s" % e)
        return 2
    if a.report:
        with open(a.report, "w", encoding="utf-8") as fh:
            json.dump(report, fh, ensure_ascii=False, indent=1)
    print("sourcelink: %d pages%s; %s %d links on %d pages%s (%s); %d citations with no address held"
          % (len(pages), " and %d older-day files" % n_older if n_older else "", "would add" if a.check else "added", sum(counts.values()), changed - changed_older,
             " and %d older-day files" % changed_older if changed_older else "",
             ", ".join("%d %s" % (counts[g], g) for g in GRADES if counts[g]) or "none", lost_n))
    return 0


if __name__ == "__main__":
    sys.exit(main())
