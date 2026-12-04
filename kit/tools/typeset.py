#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Set the type of the built person and place pages: paragraphs, spacing and small print. No word is changed.

    python3 typeset.py --dist dist                 # rewrite dist/people, dist/places and dist/places.html
    python3 typeset.py --dist dist --check         # change nothing; print what a run would do
    python3 typeset.py --selftest

It runs LAST in an archive's build, after every check, on the HTML, so it reaches every note however an archive's own page printed it, and
every check reads the page exactly as it did before this tool existed. In exchange the tool checks itself: a page whose words would come
out different is not written (it ships as built) and the run says how many.

WHAT IT DOES (30 November 2026, David: every person and place page indented, spaced and paragraphed alike):
  1. a block of running text longer than 600 characters is set as paragraphs, cut only between two sentences, and never inside a
     link, a bold or italic run, a quotation or a bracket;
  2. a double line break becomes a paragraph break;
  3. «Label:» in bold gets its space before what follows; a stray space before a comma or semicolon, outside a quotation, is removed;
  4. a run of words written wholly in capitals is set a little smaller and spaced, so it reads as a lead and not as a shout;
  5. a web address printed as a link's own words is shown as the site and the end of the path (the link and its title keep it whole);
  8. markup an imported note carried in as words («&lt;p&gt;», «&lt;em&gt;…&lt;/em&gt;», `a word in backticks`) is no longer shown;
  6. one style block gives small print a floor of 12px, sections a gap between their paragraphs, and record tables and lone cards
     their full width;
  7. the family-tree panels (dist/roots/) are set in the archives' own two typefaces;
  9. on EVERY page, a heading that jumps a level (an h3 straight after the page's h1) is given aria-level for the level it stands at, so a
     screen reader's outline has no hole in it. An attribute only: the tag, the class, the look and every word stay as built.

Letters are never changed: the selftest holds the page's text, with spaces removed, to the same string before and after (rules 3 and 5
apart, which remove a space before a comma and shorten a link's printed address).
Anything inside [data-no-typeset], tables, navigation, scripts, drawings and code is left alone. A second run changes nothing.
"""
import argparse
import glob
import html
import os
import re
import sys
from urllib.parse import unquote, urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

LIMIT, AIM, TAIL = 600, 330, 170
MARK = "data-typeset"
TINY = (".ev", ".chip", ".pagehead .lab", ".notclaimed .lab", ".rec .k", ".rec .w", ".hit .k", ".meta .k", ".htree .meta .k",
        ".htree .dt", ".box .lab", ".cell .dt", ".ptree .lab", ".ptree .dt", ".node .via", ".tag", ".st-rel", ".st-gaphead", ".st-reg",
        ".ev-linklab", ".pchip .pv", ".psec-local .psec-h::after", ".lab", ".node .mar", ".ours-band b", ".mrule .lb", ".loc-k",
        ".dfold-lab", "li.src", "div.src", ".plk-chip", ".plk-lab")
STYLE = (
    "<style data-typeset>"
    "main .ts-p{display:block}main .ts-p+.ts-p{margin-top:.75em}"
    "main .ts-caps{font-size:max(.86em,12px);letter-spacing:.025em}"
    "main .ts-list{display:block;columns:20rem;column-gap:2rem;margin-top:.5em}"
    "main .ts-li{display:block;break-inside:avoid;padding-left:1em;text-indent:-1em;margin-bottom:.25em}"
    "main .ts-li::before{content:\"\\2022\\00a0\\00a0\"}"
    "main .psec>p+p,main .psec>p+ul,main .psec>p+ol,main .psec>ul+p,main .psec>ol+p,main .card>p+p,main .blk>p+p{margin-top:.6rem}"
    "main .psec>div+h3,main .psec>ul+h3,main .psec>p+h3,main .blk>div+h3{margin-top:1.4rem}"
    "main table.rec{display:table;width:100%}"
    "main .ppage .psec p.small,main .ppage .rp-why,main .ppage .rv-why{font-family:var(--sans,system-ui);font-size:.95rem;line-height:1.5}"
    "main code{font-family:var(--mono,ui-monospace,monospace);font-size:max(.88em,12px)}"
    "main .psec>a.cardlink,main .blk>a.cardlink,main .psec>div.dfold,main .blk>div.dfold{max-width:none!important;width:auto}"
    "main div.rec>.w{white-space:normal;overflow-wrap:break-word;max-width:22rem;justify-self:end}"
    + ",".join("main " + t for t in TINY) + "{font-size:.75rem!important}"
    "</style>"
)

TOKEN = re.compile(r'<!--.*?-->|<!\[CDATA\[.*?\]\]>|<![^>]*>|<\?.*?\?>|</[A-Za-z][^>]*>|<[A-Za-z](?:"[^"]*"|\'[^\']*\'|[^>"\'])*>', re.S)
TAGNAME = re.compile(r"</?([A-Za-z][^\s/>]*)")
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
RAW = {"script", "style", "textarea", "title"}
SKIP = {"table", "nav", "script", "style", "svg", "math", "code", "pre", "textarea", "button", "select", "template", "h1", "noscript"}
INLINE = {"a", "span", "strong", "b", "em", "i", "u", "br", "sup", "sub", "small", "mark", "cite", "q", "abbr", "time", "wbr", "code", "del",
          "ins", "s", "dfn", "kbd", "var"}
PROSE = {"p", "li", "div", "dd", "blockquote", "figcaption"}

# a full stop after one of these is not the end of a sentence
ABBREV = {w.lower() for w in
          "Dr Mr Mrs Ms Mme Mlle Jr Jnr Sr Snr St Ste Mt No Nos Vol Vols Fol Folio fol f ff p pp b d m c ca cf vs v Rev Revd Fr Capt Col "
          "Lt Cpl Pte Gen Sgt Maj Prof Hon Esq Ltd Co Inc Pty Dist Div Ref ref n nr Nr Jan Feb Mar Apr Jun Jul Aug Sep Sept Oct Nov Dec "
          "bapt bap bur chr circa approx est sv Sig Sra Srta Don Sv sp fu q Mons Msgr Rt Dep Dept Cant Ch Chas Wm Thos Jas Geo Hen Edw "
          "Eliz Margt fil leg Joh Ant Ma Jos ibid al etc viz Ave Rd Str ul br god rođ um kč br".split()}


class Node:
    __slots__ = ("tag", "attrs", "start", "end", "kids", "parent")

    def __init__(self, tag, attrs, start, parent):
        self.tag, self.attrs, self.start, self.end, self.kids, self.parent = tag, attrs, start, None, [], parent


def tokens(s):
    """[(kind, raw)] where kind is "t" for text, "o" open, "c" close, "x" anything else. Raw text of script and style stays one piece."""
    out, i = [], 0
    while i < len(s):
        m = TOKEN.search(s, i)
        if not m:
            out.append(("t", s[i:]))
            break
        if m.start() > i:
            out.append(("t", s[i:m.start()]))
        raw = m.group(0)
        i = m.end()
        if raw.startswith("</"):
            out.append(("c", raw))
        elif raw.startswith("<!") or raw.startswith("<?"):
            out.append(("x", raw))
        else:
            out.append(("o", raw))
            name = TAGNAME.match(raw).group(1).lower()
            if name in RAW and not raw.endswith("/>"):
                close = re.compile(r"</" + name + r"\s*>", re.I).search(s, i)
                end = close.start() if close else len(s)
                if end > i:
                    out.append(("x", s[i:end]))
                i = end
    return out


def tree(toks):
    root = Node("#root", "", -1, None)
    cur = root
    for k, (kind, raw) in enumerate(toks):
        if kind == "o":
            name = TAGNAME.match(raw).group(1).lower()
            n = Node(name, raw, k, cur)
            cur.kids.append(n)
            if name in VOID or raw.endswith("/>"):
                n.end = k
            else:
                cur = n
        elif kind == "c":
            name = TAGNAME.match(raw).group(1).lower()
            p = cur
            while p is not root and p.tag != name:
                p = p.parent
            if p is root:
                continue
            q = cur
            while q is not p:
                q.end = k - 1
                q = q.parent
            p.end = k
            cur = p.parent
    while cur is not root:
        cur.end = len(toks) - 1
        cur = cur.parent
    root.end = len(toks) - 1
    return root


def skipped(n):
    return n.tag in SKIP or re.search(r"\sdata-no-typeset(?=[\s=/>])", n.attrs) is not None


def only_inline(n):
    return all(k.tag in INLINE and only_inline(k) for k in n.kids)


def flat(toks, n):
    """The block's visible text, and for each character (token index, the open tags between it and the block)."""
    text, where, stack = [], [], ()
    for k in range(n.start + 1, n.end):
        kind, raw = toks[k]
        if kind == "o":
            name = TAGNAME.match(raw).group(1).lower()
            if name not in VOID and not raw.endswith("/>"):
                stack = stack + (raw,)
            elif name == "br":
                text.append("\n")
                where.append((k, stack))
        elif kind == "c":
            stack = stack[:-1]
        elif kind == "t":
            u = html.unescape(raw)
            text.append(u)
            where.extend([(k, stack)] * len(u))
    return "".join(text), where


def balanced(before):
    """True when no quotation or bracket is still open at the end of `before`."""
    return (before.count("“") <= before.count("”") and before.count("«") <= before.count("»")
            and before.count("(") <= before.count(")") and before.count("[") <= before.count("]") and before.count('"') % 2 == 0)


END = re.compile(r"[.!?…][\"”»’')\]]*(\s+)(?=[\"“«‘'(\[]?[^\W\d_])")


def unwrapped(text):
    """The text with a quotation mark pair that wraps (nearly) the whole block taken out: an archive's note set inside “…” with its source
    line after it is the block itself, not a passage quoted within it."""
    lead = len(text) - len(text.lstrip())
    for a, b in (("“", "”"), ("«", "»")):
        if text[lead:lead + 1] == a:
            close = text.rfind(b)
            if close > len(text) * 0.6 and text.count(a) == 1 and text.count(b) == 1:
                return text[:lead] + " " + text[lead + 1:close] + " " + text[close + 1:]
    return text


SPLITTABLE = {"strong", "b", "em", "i", "span", "mark", "small", "u", "q", "cite"}
SEMI = re.compile(r";(\s+)")


def semicolon_ends(text):
    marks = unwrapped(text)
    return [(m.start(1), m.end(1)) for m in SEMI.finditer(text) if balanced(marks[:m.start(1)])]


def can_cut(stack):
    """A cut may close and reopen emphasis; it never goes through a link or anything else."""
    return all(TAGNAME.match(t).group(1).lower() in SPLITTABLE for t in stack)


def sentence_ends(text):
    """[(start, end)] of the whitespace between two sentences."""
    out = []
    marks = unwrapped(text)
    for m in END.finditer(text):
        a, b = m.start(1), m.end(1)
        nxt = text[b:].lstrip("\"“«‘'([")
        if not nxt or not nxt[0].isupper():
            continue
        if text[m.start()] == ".":
            word = re.search(r"([^\s(\[“«\"']*)$", text[:m.start()]).group(1)
            if len(word) <= 1 or "." in word or word.lower() in ABBREV:
                continue
        if not balanced(marks[:a]):
            continue
        out.append((a, b))
    return out


def choose(text, ends, forced, semis=()):
    """The positions (indices into `ends` or `forced`) where a paragraph starts."""
    cuts = []
    marks = [0] + [b for _, b in forced] + [len(text)]
    for lo, hi in zip(marks, marks[1:]):
        if lo:
            cuts.append(("br", lo))
        if hi - lo <= LIMIT:
            continue
        last = lo
        for a, b in ends:
            if a <= lo or b >= hi:
                continue
            if a - last >= AIM and hi - b >= TAIL:
                cuts.append(("s", a))
                last = b
    # a very long run with no sentence end in it is a chain of records: it may break after a semicolon
    starts = sorted([0] + [pos for _, pos in cuts] + [len(text)])
    for lo, hi in zip(starts, starts[1:]):
        if hi - lo <= 2 * LIMIT - 100:
            continue
        last = lo
        for a, b in semis:
            if a <= lo or b >= hi:
                continue
            if a - last >= AIM + 100 and hi - b >= TAIL:
                cuts.append(("s", a))
                last = b
    return sorted(cuts, key=lambda c: c[1])


def raw_offset(toks, where, pos):
    """The index inside the raw text token of the visible character at `pos`: character references count as what they stand for."""
    k = where[pos][0]
    first = pos
    while first and where[first - 1][0] == k:
        first -= 1
    want, raw, i, got = pos - first, toks[k][1], 0, 0
    while got < want and i < len(raw):
        m = re.compile(r"&(?:#\d+|#[xX][0-9a-fA-F]+|\w+);").match(raw, i)
        if m:
            got += len(html.unescape(m.group(0)))
            i = m.end()
        else:
            got += 1
            i += 1
    return k, i


def paragraphs(toks, n, edits):
    text, where = flat(toks, n)
    forced = []
    for m in re.finditer(r"\n(?:\s*\n)+", text):
        ks = [where[i] for i in range(m.start(), m.end()) if text[i] == "\n"]
        brs = [k for k, d in ks if toks[k][0] == "o" and not d]
        if len(brs) >= 2 and text[:m.start()].strip() and text[m.end():].strip():
            forced.append((m.start(), m.end()))
    if len(text.strip()) <= LIMIT and not (forced and len(text.strip()) > 200):
        return 0
    usable = lambda pairs: [(a, b) for a, b in pairs if toks[where[a][0]][0] == "t" and can_cut(where[a][1])]
    cuts = choose(text, usable(sentence_ends(text)), forced, usable(semicolon_ends(text)))
    if not cuts:
        return 0
    gap = '</span> <span class="ts-p">'
    done = 0
    for kind, pos in cuts:
        if kind == "br":
            a, b = next(f for f in forced if f[1] == pos)
            brs = [where[i][0] for i in range(a, b) if text[i] == "\n" and toks[where[i][0]][0] == "o"]
            for k in brs[:-1]:
                edits.setdefault(k, []).append(("replace", ""))
            edits.setdefault(brs[-1], []).append(("replace", gap))
        else:
            k, i = raw_offset(toks, where, pos)
            stack = where[pos][1]
            close = "".join("</" + TAGNAME.match(t).group(1) + ">" for t in reversed(stack))
            reopen = "".join(re.sub(r"""\sid\s*=\s*(?:"[^"]*"|'[^']*')""", "", t) for t in stack)
            edits.setdefault(k, []).append(("insert", i, close + gap + reopen))
        done += 1
    edits.setdefault(n.start, []).append(("after", '<span class="ts-p">'))
    edits.setdefault(n.end, []).append(("before", "</span>"))
    return done


def listed(toks, n, edits):
    """«Others recorded here: A · B · C …», mostly links, set as a bulleted list in columns. The dots go; nothing else does."""
    text, where = flat(toks, n)
    seps = [m for m in re.finditer(r"\s+·\s+", text) if not where[m.start() + m.group(0).index("·")][1]]
    if len(text) <= 240 or len(seps) < 5 or any(TAGNAME.match(toks[k.start][1]).group(1).lower() == "br" for k in n.kids):
        return 0
    links = [k for k in n.kids if k.tag == "a"]
    if len(links) < 0.7 * (len(seps) + 1):
        return 0
    first = links[0].start
    lead = re.search(r":\s+", text[:seps[0].start()])
    for m in seps:
        dot = m.start() + m.group(0).index("·")
        k, i = raw_offset(toks, where, dot)
        raw = toks[k][1]
        width = len("&middot;") if raw.startswith("&middot;", i) else len("&#183;") if raw.startswith("&#183;", i) else 1
        width += len(raw[i + width:]) - len(raw[i + width:].lstrip())
        edits.setdefault(k, []).append(("swap", i, width, '</span><span class="ts-li">'))
    opening = '<span class="ts-list"><span class="ts-li">'
    if lead and where[lead.end() - 1][0] < first:
        k, i = raw_offset(toks, where, lead.end() - 1)
        edits.setdefault(k, []).append(("swap", i + 1, 0, opening))
    else:
        edits.setdefault(n.start, []).append(("after", opening))
    edits.setdefault(n.end, []).append(("before", "</span></span>"))
    return 1


# markup that an imported note carried in as words: shown to the reader as «<p><span style=…>»
ESCAPED = re.compile(r"&lt;(/?)(p|span|div|font|br|em|strong|b|i|a|u)\b(?:(?!&lt;|&gt;).)*?/?&gt;", re.S | re.I)
KEEP = {"em", "strong", "b", "i"}


def unmarkup(raw):
    """(text, count): a literal emphasis pair becomes the emphasis it spells; every other literal tag goes. Backticks round a word go."""
    n, open_tags = 0, []
    found = list(ESCAPED.finditer(raw))
    swap = {}
    for i, m in enumerate(found):
        close, name = m.group(1), m.group(2).lower()
        swap[i] = " " if name in ("p", "br", "div") else ""
        if name in KEEP:
            if not close:
                open_tags.append((name, i))
            else:
                for j in range(len(open_tags) - 1, -1, -1):
                    if open_tags[j][0] == name:
                        swap[open_tags[j][1]], swap[i] = f"<{name}>", f"</{name}>"
                        del open_tags[j:]
                        break
    if found:
        out, last = [], 0
        for i, m in enumerate(found):
            out.append(raw[last:m.start()] + swap[i])
            last = m.end()
        raw = "".join(out) + raw[last:]
        n += len(found)
    raw, k = re.subn(r"`([^`<>\n]{1,60})`", r"\1", raw)
    return raw, n + k


CAPSWORD = re.compile(r"[^\W\d_]+(?:['’\-][^\W\d_]+)*")


def caps(raw):
    """Wrap each run of four or more capital words. Works on the raw text, skipping character references."""
    runs, run = [], []
    masked = re.sub(r"&(?:#\d+|#[xX][0-9a-fA-F]+|\w+);", lambda m: "·" * len(m.group(0)), raw)

    def close():
        if len(run) >= 4 and sum(len(w.group(0)) >= 3 for w in run) >= 3:
            runs.append((run[0].start(), run[-1].end()))
        run.clear()

    for w in CAPSWORD.finditer(masked):
        word = w.group(0)
        shout = word.isupper() or (word[:2] == "Mc" and word[2:].isupper())
        if run and re.search(r"[.!?:]", masked[run[-1].end():w.start()]):
            close()
        if shout:
            run.append(w)
        else:
            close()
    close()
    if not runs:
        return raw, 0
    out, last = [], 0
    for a, b in runs:
        out.append(raw[last:a] + '<span class="ts-caps">' + raw[a:b] + "</span>")
        last = b
    out.append(raw[last:])
    return "".join(out), len(runs)


def short_address(shown):
    u = urlsplit(shown if "://" in shown else "https://" + shown)
    host = re.sub(r"^www\.", "", u.netloc)
    tail = unquote(u.path.rstrip("/").rsplit("/", 1)[-1])
    if len(tail) > 34:
        tail = tail[:33] + "…"
    return html.escape(host + (" › " + tail if tail else "") + " ↗", quote=False)


def process(s):
    """(new page, counts)"""
    counts = {"markup": 0, "lists": 0, "paragraphs": 0, "label-space": 0, "stray-space": 0, "capitals": 0, "address": 0}
    if MARK in s or "<main" not in s:
        return s, counts
    toks = tokens(s)
    inside, skip = 0, []
    for k, (kind, raw) in enumerate(toks):
        if kind in ("o", "c"):
            name = TAGNAME.match(raw).group(1).lower()
            if name == "main":
                inside = 1 if kind == "o" else 0
            if kind == "o" and not raw.endswith("/>") and name not in VOID and (name in SKIP - {"table", "h1"} or "data-no-typeset" in raw):
                skip.append(name)
            elif kind == "c" and skip and skip[-1] == name:
                skip.pop()
        elif kind == "t" and inside and not skip and ("&lt;" in raw or "`" in raw):
            new, c = unmarkup(raw)
            if c:
                toks[k] = ("t", new)
                counts["markup"] += c
    if counts["markup"]:
        # the restored emphasis is markup now: read the page again
        toks = tokens("".join(r for _, r in toks))
    root = tree(toks)
    edits = {}

    def walk(n, inside):
        if n.tag == "main":
            inside = True
        if skipped(n):
            return
        if inside:
            if n.tag in PROSE and only_inline(n) and n.end > n.start:
                if listed(toks, n, edits):
                    counts["lists"] += 1
                else:
                    counts["paragraphs"] += paragraphs(toks, n, edits)
                text, where = flat(toks, n)
                for m in re.finditer(r"(?<=[^\W_]) (?=[,;] )", text):
                    if toks[where[m.start()][0]][0] == "t" and balanced(text[:m.start()]):
                        k, i = raw_offset(toks, where, m.start())
                        edits.setdefault(k, []).append(("delete", i))
                        counts["stray-space"] += 1
            if n.tag in ("strong", "b") and n.end > n.start and n.end + 1 < len(toks):
                inner = flat(toks, n)[0].rstrip()
                kind, raw = toks[n.end + 1]
                if inner.endswith(":") and not flat(toks, n)[0].endswith(" ") and (
                        (kind == "o" and re.match(r"<a[\s>]", raw)) or (kind == "t" and raw[:1].isalnum())):
                    edits.setdefault(n.end, []).append(("after", " "))
                    counts["label-space"] += 1
            if n.tag == "a" and n.end == n.start + 2 and toks[n.start + 1][0] == "t":
                shown = html.unescape(toks[n.start + 1][1]).strip()
                if len(shown) >= 40 and re.match(r"(https?://|www\.)\S+$", shown):
                    edits.setdefault(n.start + 1, []).append(("replace", short_address(shown)))
                    if " title=" not in n.attrs:
                        cut = -2 if n.attrs.endswith("/>") else -1
                        edits.setdefault(n.start, []).append(("replace", n.attrs[:cut] + ' title="' + html.escape(shown) + '">'))
                    counts["address"] += 1
        k_iter = n.start + 1
        for child in n.kids:
            if inside:
                text_tokens(k_iter, child.start)
            walk(child, inside)
            k_iter = child.end + 1
        if inside:
            text_tokens(k_iter, n.end if n.tag != "#root" else n.end + 1)

    shouted = {}

    def text_tokens(a, b):
        for k in range(a, b):
            if toks[k][0] == "t":
                shouted[k] = True

    walk(root, False)

    out = []
    for k, (kind, raw) in enumerate(toks):
        todo = edits.get(k, [])
        body = raw
        replaced = [e for e in todo if e[0] == "replace"]
        if replaced:
            body = replaced[-1][1]
        else:
            # inside the token, from the end so earlier positions hold
            for e in sorted((e for e in todo if e[0] in ("insert", "delete", "swap")), key=lambda e: (-e[1], e[0])):
                if e[0] == "insert":
                    body = body[:e[1]] + e[2] + body[e[1]:]
                elif e[0] == "swap":
                    body = body[:e[1]] + e[3] + body[e[1] + e[2]:]
                elif body[e[1]:e[1] + 1] == " ":
                    body = body[:e[1]] + body[e[1] + 1:]
            if kind == "t" and shouted.get(k):
                body, c = caps(body)
                counts["capitals"] += c
        before = "".join(e[1] for e in todo if e[0] == "before")
        after = "".join(e[1] for e in todo if e[0] == "after")
        out.append(before + body + after)
    new = "".join(out)
    new = new.replace("</head>", STYLE + "</head>", 1)
    return new, counts


ANCHOR = re.compile(r"""(<a\b(?:"[^"]*"|'[^']*'|[^>"'])*>)([^<]*)(</a>)""")
ANYTAG = re.compile(r"""<(?:"[^"]*"|'[^']*'|[^>"'])*>""")


def visible(s):
    """The page's words with everything this tool may touch taken out: markup, spaces, list dots, backticks and markup printed as words."""
    s = re.sub(r"(?s)<(script|style)\b.*?</\1>", "", s)
    s = html.unescape(ANYTAG.sub("", s))
    s = re.sub(r"(?i)</?(p|span|div|font|br|em|strong|b|i|a|u)\b[^<>]{0,300}>", "", s)
    return re.sub(r"[\s·`]+", "", s)


def same_words(old, new):
    """True when `new` says what `old` says. The one allowed change of words: a link that printed a bare address now prints a short one."""
    new = re.sub(r'<span class="ts-caps">([^<]*)</span>', r"\1", new)  # capitals marked inside a link's words are still its words
    a, b = ANCHOR.findall(old), ANCHOR.findall(new)
    changed = set()
    if len(a) == len(b):
        changed = {i for i, (x, y) in enumerate(zip(a, b)) if x[1] != y[1] and y[1].endswith("↗")
                   and re.match(r"\s*(https?://|www\.)\S+\s*$", html.unescape(x[1])) and x[0].split(" title=")[0].rstrip(">/ ") in y[0]}

    def blank(s):
        n = iter(range(len(s)))
        return ANCHOR.sub(lambda m: m.group(1) + m.group(3) if next(n) in changed else m.group(0), s)

    return visible(blank(old)) == visible(blank(new))


def pages(dist):
    for sec in ("people", "person", "places"):
        yield from sorted(glob.glob(os.path.join(glob.escape(dist), sec, "**", "*.html"), recursive=True))
    one = os.path.join(dist, "places.html")
    if os.path.isfile(one):
        yield one


# the family-tree panels a person page frames were drawn in their own two typefaces; they take the archives' two
FACES = (("family=Fraunces:opsz,wght@9..144,500;9..144,650", "family=EB+Garamond:wght@500;600"),
         ("family=Source+Sans+3:", "family=Libre+Franklin:"), ("Source+Sans+3", "Libre+Franklin"),
         ('"Source Sans 3"', '"Libre Franklin"'), ("'Source Sans 3'", "'Libre Franklin'"), ("Source Sans 3", "Libre Franklin"),
         ("--serif:Fraunces,", '--serif:"EB Garamond",'), ("Fraunces", "EB Garamond"))


def faces(s):
    for old, new in FACES:
        s = s.replace(old, new)
    return s


HEAD = re.compile(r"<h([1-6])\b([^>]*)>", re.I)
MASK = re.compile(r"(?is)<(script|style|template|svg|noscript)\b.*?</\1\s*>|<!--.*?-->")


def levels(s):
    """Give every heading that skips a level an aria-level one below the heading before it. Returns (new page, headings set)."""
    if "<main" not in s:
        return s, 0
    start = s.index("<main")
    end = s.find("</main>", start)
    end = len(s) if end < 0 else end
    masked = MASK.sub(lambda m: " " * len(m.group(0)), s)
    out, last, prev, n = [], 0, 0, 0
    for m in HEAD.finditer(masked, start, end):
        lv, attrs = int(m.group(1)), m.group(2)
        eff = lv
        if re.search(r"\baria-level\s*=\s*[\"']?(\d)", attrs, re.I):
            eff = int(re.search(r"\baria-level\s*=\s*[\"']?(\d)", attrs, re.I).group(1))
        elif prev and lv > prev + 1:
            eff = prev + 1
            out.append(s[last:m.end() - 1])
            out.append(f' aria-level="{eff}">')
            last = m.end()
            n += 1
        prev = eff
    out.append(s[last:])
    return "".join(out), n


def run_levels(dist, check):
    seen = fixed = 0
    for path in sorted(glob.glob(os.path.join(glob.escape(dist), "**", "*.html"), recursive=True)):
        with open(path, encoding="utf-8") as f:
            s = f.read()
        new, n = levels(s)
        if n:
            seen += 1
            fixed += n
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
    print(f"typeset: heading levels, {fixed} headings on {seen} pages {'would be' if check else 'were'} given the level they stand at (attribute only)")


def run(dist, check):
    total, changed, seen, kept = {}, 0, 0, 0
    for path in pages(dist):
        seen += 1
        with open(path, encoding="utf-8") as f:
            s = f.read()
        new, counts = process(s)
        if new != s and not same_words(s, new):
            kept += 1
            continue
        for key, v in counts.items():
            total[key] = total.get(key, 0) + v
        if new != s:
            changed += 1
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
    framed = 0
    for path in sorted(glob.glob(os.path.join(glob.escape(dist), "roots", "*.html"))):
        with open(path, encoding="utf-8") as f:
            s = f.read()
        new = faces(s)
        if new != s:
            framed += 1
            if not check:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(new)
    total["tree-panels"] = framed
    if not seen:
        print(f"typeset: NOT RUN, no person or place page under {dist}")
        return 1
    print(f"typeset: {changed} of {seen} person and place pages {'would change' if check else 'set'}; "
          + ", ".join(f"{k} {v}" for k, v in total.items()))
    if kept:
        # a count only: a page's address can carry a name, and this line is printed in public build logs
        print(f"typeset: {kept} page(s) left as built, because their words would not have come out the same")
    run_levels(dist, check)
    return 0


def selftest():
    bad, n = [], 0

    def ok(label, cond):
        nonlocal n
        n += 1
        if not cond:
            bad.append(label)

    page = lambda b: f"<html><head></head><body><main>{b}</main></body></html>"
    letters = lambda s: re.sub(r"\s+", "", html.unescape(re.sub(r"<style.*?</style>|<[^>]+>", "", s, flags=re.S)))
    sent = "The register gives the baptism on a Sunday and names two witnesses for the child. "
    long = (sent * 14).strip()
    new, c = process(page(f'<p class="x">{long}</p>'))
    ok("a long block is cut into paragraphs", c["paragraphs"] >= 2 and new.count('class="ts-p"') == c["paragraphs"] + 1)
    ok("no letter changes", letters(new) == letters(page(f"<p>{long}</p>")))
    ok("the block keeps its own tag and class", '<p class="x"><span class="ts-p">The register' in new and "</span></p>" in new)
    ok("a second run changes nothing", process(new)[0] == new)
    short, c = process(page(f"<p>{sent}</p>"))
    ok("a short block is left alone", c["paragraphs"] == 0 and "ts-p\">" not in short)
    abbr = ("He was seen by Dr. J. M. de Kock of St. Mary, b. 1857, as no. 12 on p. 4 of the book, " * 9).strip() + "."
    ok("an abbreviation or an initial is no sentence end", process(page(f"<p>{abbr}</p>"))[1]["paragraphs"] == 0)
    quoted = "It reads “" + sent * 14 + "” and no more."
    ok("a quotation is never cut", process(page(f"<p>{quoted}</p>"))[1]["paragraphs"] == 0)
    note = "“" + sent * 14 + "” Register of the parish, leaf 2."
    ok("a note wholly inside quotation marks is cut like any note", process(page(f"<div>{note}</div>"))[1]["paragraphs"] >= 2)
    wrapped = f'<p><em id="e">{long}</em></p>'
    new, c = process(page(wrapped))
    ok("an italic run is closed and reopened at a cut", c["paragraphs"] >= 2 and new.count("<em") == new.count("</em>") == c["paragraphs"] + 1
       and new.count('id="e"') == 1 and letters(new) == letters(page(wrapped)))
    ok("a link is never cut", process(page(f'<p><a href="/x/">{long}</a></p>'))[1]["paragraphs"] == 0)
    chain = ("a birth entry read on the register page naming both parents and a witness; " * 24).strip()
    ok("a very long chain breaks after a semicolon", process(page(f"<p>{chain}</p>"))[1]["paragraphs"] >= 2)
    ok("a short chain does not", process(page(f"<p>{chain[:900]}</p>"))[1]["paragraphs"] == 0)
    many = " &middot; ".join(f'<a href="/p/{i}/">Person Number {i} of the Parish</a> (b. 18{i:02d})' for i in range(10))
    new, c = process(page(f'<p>Others recorded here:\n {many}</p>'))
    ok("a dotted run of links becomes a list", c["lists"] == 1 and new.count('class="ts-li"') == 10 and "&middot;" not in new
       and 'here: <span class="ts-list">' in new.replace("\n", "") and new.count("<span") == new.count("</span>"))
    ok("a dotted record line with no links is left", process(page("<p>" + " · ".join(["baptised at Arienzo by the parish priest there"] * 8) + "</p>"))[1]["lists"] == 0)
    mixed = f"<div><strong>{sent.strip()}</strong> {long} &amp; so on. {long}</div>"
    new, c = process(page(mixed))
    ok("entities and bold survive a cut", c["paragraphs"] >= 3 and letters(new) == letters(page(mixed)))
    ok("every tag still closes", new.count("<span") == new.count("</span>") and new.count("<strong>") == 1)
    tbl = f"<table><tr><td>{long}</td></tr></table>"
    ok("a table is left alone", process(page(tbl))[1]["paragraphs"] == 0)
    ok("data-no-typeset is left alone", process(page(f"<div data-no-typeset><p>{long}</p></div>"))[1]["paragraphs"] == 0)
    ok("outside main is left alone", process(f"<html><head></head><body><p>{long}</p><main></main></body></html>")[1]["paragraphs"] == 0)
    br = f"<div>{sent * 2}<br><br>{sent * 2}</div>"
    new, c = process(page(br))
    ok("a double break becomes a paragraph break", c["paragraphs"] == 1 and "<br>" not in new and new.count('class="ts-p"') == 2)
    new, c = process(page('<p><strong>Household:</strong><a href="/h/">A &amp; B</a></p>'))
    ok("a bold label gets its space", c["label-space"] == 1 and "</strong> <a" in new)
    new, c = process(page("<p>Baptised in 1810 , which makes her eighteen ; and “as written , so” stays.</p>"))
    ok("a stray space goes, outside a quotation only", "1810, which" in new and "eighteen; and" in new and "written , so" in new)
    new, c = process(page("<p>THE STONE IS BEHIND A PAYWALL, so it is unread. The FREDERIK KOLBE named is one.</p>"))
    ok("a run of capitals is marked, two names are not", c["capitals"] == 1 and '<span class="ts-caps">THE STONE IS BEHIND A PAYWALL</span>' in new)
    u = "https://www.myheritage.com/research/record-40001-674896953/a-very-long-record-address-indeed-so-it-is-cut"
    new, c = process(page(f'<ul><li>Tree — <a href="{u}">{u}</a></li></ul>'))
    ok("a printed address is shortened and kept whole in the link", c["address"] == 1 and f'href="{u}"' in new and f'title="{u}"' in new
       and "myheritage.com › a-very-long-record-address-indeed… ↗" in new)
    tree = '<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,650&family=Source+Sans+3:wght@400&display=swap">--serif:Fraunces,Georgia; --sans:"Source Sans 3",system-ui;'
    ok("the tree panels take the archive's two typefaces", "Fraunces" not in faces(tree) and "Source" not in faces(tree)
       and "family=EB+Garamond:wght@500;600&family=Libre+Franklin:wght@400" in faces(tree) and faces(faces(tree)) == faces(tree))
    new, c = process(page("<p>Read (`doc`). &lt;p&gt;&lt;span style=&quot;x&quot;&gt;An &lt;em&gt;old&lt;/em&gt; note&lt;/span&gt; if a &lt; b</p>"))
    ok("literal markup is not shown, emphasis is kept, a less-than sign stays", "(doc)." in new and "<em>old</em> note" in new
       and "&lt;span" not in new and "a &lt; b" in new and process(new)[0] == new)
    code = "<p><code>`x` &lt;p&gt;</code></p>"
    ok("code keeps what it shows", code in process(page(code))[0])
    scr = "<script>var s = '<p>x</p>';</script><p>One.</p>"
    ok("a script is not read as markup", scr in process(page(scr))[0])
    before = page(f'<p>{long}</p><ul><li>Tree — <a href="{u}">{u}</a></li></ul>')
    after = process(before)[0]
    ok("the word check passes a page that was only set", after != before and same_words(before, after))
    ok("the word check refuses a changed word", not same_words(before, after.replace("two witnesses", "three witnesses", 1)))
    ok("the word check refuses a lost sentence", not same_words(before, after.replace(sent.strip(), "", 1)))
    ok("the word check refuses other words in a link", not same_words(before, after.replace("myheritage.com ›", "another.example ›", 1)
                                                                   .replace(" ↗</a>", "</a>", 1)))
    ok("the word check refuses a link that moved", not same_words(before, after.replace(f'href="{u}"', 'href="https://example.org/"', 1)))
    both = page(f'<ul><li><a href="{u}">{u}</a></li></ul><p><a href="/p/">GEORGE HENRY PITT JOHNSON</a></p>')
    ok("capitals inside a link do not fail the word check", same_words(both, process(both)[0]) and process(both)[1]["capitals"] == 1)
    hp = page('<h1>Title</h1><h3 class="x">A</h3><h4>B</h4><h2>C</h2><h3>D</h3><script>var s="<h5>x</h5>";</script>')
    hn, hc = levels(hp)
    ok("a heading that skips a level is given the level it stands at", '<h3 class="x" aria-level="2">A</h3>' in hn and hc == 2)
    ok("a heading is measured from the one before it as it now reads", '<h4 aria-level="3">B</h4>' in hn)
    ok("a heading at the right depth is left alone", "<h3>D</h3>" in hn and "<h2>C</h2>" in hn)
    ok("a script is not read as a heading", 'var s="<h5>x</h5>"' in hn)
    ok("the level check changes no letter", letters(hn) == letters(hp) and levels(hn) == (hn, 0))
    ok("a page with no main is left alone", levels("<h1>A</h1><h3>B</h3>") == ("<h1>A</h1><h3>B</h3>", 0))
    if bad:
        for b in bad:
            print("  FAIL ", b)
        print(f"  FAIL  {len(bad)} of {n} typeset checks")
        return 1
    print(f"  ok    {n} checks — typeset cuts paragraphs between sentences and changes no letter")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", default="dist")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args()
    if a.selftest:
        return selftest()
    import outdir as _outdir  # noqa: E402
    return run(_outdir.resolve(a.dist), a.check)


if __name__ == "__main__":
    sys.exit(main())
