#!/usr/bin/env python3
"""Propose the short «was» / «now» chips of a corrections list, for a person to review. It NEVER writes a file.

WHY (David, 28 December 2026). What's new can show a correction as two short chips, «was: X · now: Y», before the long sentence (the tree says X, the register
says Y: say both, never imply the tree was silently changed). The chips are two optional fields of a correction row, `wasChip` and `nowChip` (short plain
strings, 70 characters at most; `was` and `now` themselves are taken: Falco keeps its long claim and correction there). Nobody wants to write 400 of them by
hand, and nobody should let a script write them unseen, so this tool READS the archive's corrections and PRINTS a proposal for each row it can read, with
the rule that produced it and a review flag; the person copies the ones they accept into the row.

    python3 corr_split.py --corrections site/src/data/corrections.json [--was said] [--now true] [--format tsv|json] [--only-missing] [--limit N]
    python3 corr_split.py --selftest

The long fields are found by name (the first pair present in a row): said/true (Defranceschi), what_was_said/what_is_true (Lerena), was/now (Falco); give
--was and --now for another archive.

THE RULES, in order (the first that gives a chip wins; `rule` says which):
  quote   the claim retracted is a phrase in «guillemets» or “quotes” in the old text → was = that phrase; now = the bold opening of the new text, else its first sentence
  not     the new text says «X, not Y» or «X rather than Y» in its first sentence → now = X, was = Y
  year    each text carries exactly one four-digit year and they differ → was = the words round the old year, now = the same for the new
  bold    only the new text has a bold opening → now = that opening, was left empty (a person decides)
A text that gives nothing is skipped. This is a heuristic: the proposals are for review, and every proposal says what to check.

THE WORDING RULE (the living gate extends to the chips): a chip carries NO living person, named or dated. The tool flags (never fixes) a proposal that
  * carries a year on or after the living line (living_rule.cutoff_year(): 1946 in 2026): `living-year`;
  * names a person listed in --living (a JSON list of names, or the archive's living.json): `living-name`;
  * is a run of two capitalised words (a possible name): `maybe-a-name`, for a person to look at;
  * is longer than 70 characters: it is cut at a word with «…», `clipped`.
buildPulse({ living }) drops such a chip again at build time (lib/wn.js chipOf), so a chip that slips through here still never reaches the page.
"""
import argparse
import json
import os
import re
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import living_rule as lr  # noqa: E402

PAIRS = [("said", "true"), ("what_was_said", "what_is_true"), ("was", "now")]
MAX = 70


def plain(s):
    s = re.sub(r"<[^>]*>", " ", str(s or ""))
    s = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"[*_`]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def clip(s, n=MAX):
    s = plain(s)
    if len(s) <= n:
        return s, False
    c = s[:n]
    k = c.rfind(" ")
    return re.sub(r"[,;:(—\-\s]+$", "", c[: k if k > n * 0.6 else n]) + "…", True


def first_sentence(s):
    s = plain(s)
    m = re.match(r"(.+?[.!?])(?:\s|$)", s)
    return m.group(1) if m else s


def bold_opening(raw):
    m = re.match(r"\s*(?:<p>\s*)?(?:\*\*|<strong>|<b>)\s*(?:\*|<em>|<i>)?(.+?)(?:\*)?(?:\*\*|</strong>|</b>)", str(raw or ""), re.S)
    t = plain(m.group(1)) if m else ""
    return t.strip(" .:;")


def around_year(text, year):
    """the words round the one year, up to six words, so «the tree gave 1887» reads"""
    t = plain(text)
    words = t.split()
    for i, w in enumerate(words):
        if year in w:
            lo, hi = max(0, i - 3), min(len(words), i + 2)
            return " ".join(words[lo:hi]).strip(" .,;:«»“”\"'")
    return year


def propose(said, true):
    """-> (was, now, rule) or None"""
    qs = re.findall(r"[«“\"]([^»”\"]{3,120})[»”\"]", plain(said))
    if qs:
        now = bold_opening(true) or first_sentence(true)
        return qs[0].strip(" .,;"), now, "quote"
    fs = first_sentence(true)
    m = re.search(r"\b(?:it is|they are|he was|she was|was|is|are)?\s*(.{3,60}?),?\s+(?:not|rather than)\s+(.{3,60}?)[.;,]?$", fs)
    if m and not re.search(r"\bnot\b.*\bnot\b", fs):
        return m.group(2).strip(" .,;"), m.group(1).strip(" .,;"), "not"
    ys, yt = set(re.findall(r"\b(1[5-9]\d\d|20[01]\d)\b", plain(said))), set(re.findall(r"\b(1[5-9]\d\d|20[01]\d)\b", plain(true)))
    if len(ys) == 1 and len(yt) == 1 and ys != yt:
        a, b = next(iter(ys)), next(iter(yt))
        return around_year(said, a), around_year(true, b), "year"
    b = bold_opening(true)
    if b:
        return "", b, "bold"
    return None


def flags(chip, living_names, cut):
    out = []
    if not chip:
        return out
    if any(int(y) >= cut for y in re.findall(r"\b(1[5-9]\d\d|20\d\d)\b", chip)):
        out.append("living-year")
    low = " " + re.sub(r"[^\w]+", " ", chip.lower()) + " "
    if any(" " + re.sub(r"[^\w]+", " ", n.lower()).strip() + " " in low for n in living_names if len(n) >= 3):
        out.append("living-name")
    if re.search(r"\b[A-ZÀ-Ý][a-zà-ÿ]+ [A-ZÀ-Ý][a-zà-ÿ]+\b", chip):
        out.append("maybe-a-name")
    if chip.endswith("…"):
        out.append("clipped")
    return out


def pair_of(row, was=None, now=None):
    if was and now:
        return was, now
    for a, b in PAIRS:
        if a in row and b in row:
            return a, b
    return None


def rows_of(data):
    if isinstance(data, list):
        return data
    for k in ("rows", "corrections"):
        if isinstance(data, dict) and isinstance(data.get(k), list):
            return data[k]
    return []


def run(rows, was=None, now=None, living_names=(), only_missing=False, limit=0, today_year=None):
    cut = lr.cutoff_year(today_year)
    out = []
    for i, r in enumerate(rows):
        if not isinstance(r, dict) or "_note" in r:
            continue
        if only_missing and (r.get("wasChip") or r.get("nowChip")):
            continue
        p = pair_of(r, was, now)
        if not p:
            continue
        got = propose(r.get(p[0], ""), r.get(p[1], ""))
        if not got:
            continue
        w, n, rule = got
        wc, c1 = clip(w)
        nc, c2 = clip(n)
        fl = sorted(set(flags(wc, living_names, cut) + flags(nc, living_names, cut)) | ({"clipped"} if c1 or c2 else set()))
        head = plain(r.get("what") or r.get("what_was_said") or r.get("said") or "")[:60]
        out.append({"row": i, "when": str(r.get("when") or r.get("date") or ""), "head": head, "rule": rule, "wasChip": wc, "nowChip": nc, "review": fl})
        if limit and len(out) >= limit:
            break
    return out


def selftest():
    bad = 0
    ok = lambda label, cond: print(("  ok    " if cond else "  FAIL  ") + label) or (0 if cond else 1)
    cases = [
        ("quote", "A note called images 7–8 «a stray 1802–05 baptism book» of the volume.", "**They are the 1822–23 pages of the 1816–1864 book.** The years were read at thumbnail size.", ("a stray 1802–05 baptism book", "They are the 1822–23 pages of the 1816–1864 book", "quote")),
        ("not", "That the act is number 16.", "It is act 17, not act 16.", ("act 16", "act 17", "not")),
        ("year", "The tree gave her birth as 1887 in Pula.", "The register shows her baptism in 1888 at Pula.", ("birth as 1887", "baptism in 1888", "year")),
        ("bold", "plain claim without quotes or years", "**The page is a stray leaf.** Detail follows.", ("", "The page is a stray leaf", "bold")),
    ]
    for rule, said, true, want in cases:
        got = propose(said, true)
        bad += ok(f"rule {rule}: {want}", got is not None and got[2] == want[2] and want[0] in got[0] and want[1] in got[1])
    bad += ok("nothing readable: no proposal", propose("plain", "also plain, nothing to see") is None)
    bad += ok("markup is stripped", plain("<b>a</b> [b](/x/) **c** _d_") == "a b c d")
    bad += ok("a long chip is cut at a word and flagged", clip("word " * 40)[1] is True and clip("word " * 40)[0].endswith("…") and len(clip("word " * 40)[0]) <= MAX + 1)
    cut = lr.cutoff_year(2026)
    bad += ok("the living line is derived, not typed (1946 in 2026)", cut == 1946)
    bad += ok("a year on or after the line is flagged", "living-year" in flags("born 1962", [], 1946) and "living-year" in flags("born 1946", [], 1946) and "living-year" not in flags("born 1945", [], 1946))
    bad += ok("a living name is flagged", "living-name" in flags("daughter of Jane Living", ["Jane Living"], 1946) and "living-name" not in flags("Jane Livingstone", ["Jane Living"], 1946))
    bad += ok("a possible name is flagged for a look", "maybe-a-name" in flags("Giovanni Falco", [], 1946) and "maybe-a-name" not in flags("act 17", [], 1946))
    rows = [{"when": "2026-10-16", "what": "x", "said": "A note called it «a stray book».", "true": "**It is the 1822 leaf.**"}, {"when": "2026-10-17", "what": "y", "was": "the tree says 1990", "now": "the register says 1991"}, {"_note": "n"}, {"what": "no pair"}]
    got = run(rows, living_names=["Jane Living"], today_year=2026)
    bad += ok("run: two rows proposed, the note and the row with no pair skipped", len(got) == 2 and got[0]["row"] == 0 and got[1]["row"] == 1)
    bad += ok("run: the living years are flagged for review", "living-year" in got[1]["review"] and "living-year" not in got[0]["review"])
    bad += ok("--only-missing skips a row that already has a chip", run([dict(rows[0], wasChip="x")], only_missing=True) == [] and len(run([rows[0]], only_missing=True)) == 1)
    # it never writes: the file is byte-for-byte what it was
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "c.json")
        open(p, "w", encoding="utf-8").write(json.dumps(rows))
        before = open(p, "rb").read()
        main(["--corrections", p, "--format", "json"], out=open(os.devnull, "w"))
        after = open(p, "rb").read()
        bad += ok("it never writes the corrections file (byte for byte the same) and creates no other file", before == after and os.listdir(d) == ["c.json"])
    print("corr_split selftest: " + ("all ok" if not bad else f"{bad} FAILED"))
    return 1 if bad else 0


def main(argv=None, out=None):
    out = out or sys.stdout
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--corrections")
    ap.add_argument("--was")
    ap.add_argument("--now")
    ap.add_argument("--living", help="a JSON list of the living people's names, or an object with a `names` list")
    ap.add_argument("--format", choices=["tsv", "json"], default="tsv")
    ap.add_argument("--only-missing", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args(argv)
    if a.selftest:
        return selftest()
    if not a.corrections:
        ap.error("--corrections is required")
    rows = rows_of(json.load(open(a.corrections, encoding="utf-8")))
    names = []
    if a.living:
        d = json.load(open(a.living, encoding="utf-8"))
        names = [x if isinstance(x, str) else x.get("name", "") for x in (d.get("names", []) if isinstance(d, dict) else d)]
    got = run(rows, a.was, a.now, names, a.only_missing, a.limit)
    if a.format == "json":
        json.dump(got, out, ensure_ascii=False, indent=1)
        out.write("\n")
    else:
        out.write("row\twhen\trule\twasChip\tnowChip\treview\thead\n")
        for g in got:
            out.write("\t".join([str(g["row"]), g["when"], g["rule"], g["wasChip"], g["nowChip"], ",".join(g["review"]), g["head"]]) + "\n")
    sys.stderr.write(f"corr_split: {len(got)} proposals from {len(rows)} rows; nothing was written (copy the ones you accept into the rows as wasChip / nowChip)\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
