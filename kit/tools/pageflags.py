#!/usr/bin/env python3
"""Flags for story pages (components/FlagRoute.astro) that the ribbon flags do not hold.

kit/data/flags holds only what the ribbon table can pick, and checkribbonflags.py refuses anything else in it. A story
page may need another (a place no ribbon has: Barbados today). Those live in kit/data/pageflags with their own index.

    python3 kit/tools/pageflags.py --add "<Record Atlas>/site/public" barbados-flags--era-1966 [more ids]
    python3 kit/tools/pageflags.py --check        every svg is listed, unchanged, and not already in kit/data/flags

An id must be a flag era of the Atlas's context.json and have artwork there: nothing is drawn by hand here.
The art is David Defranceski's own Flags Atlas, used on his archive sites with his permission; no open licence.
"""
import argparse
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(HERE)
DIR = os.path.join(KIT, "data", "pageflags")
RIBBON = os.path.join(KIT, "data", "flags")
INDEX = os.path.join(DIR, "index.json")


def sha(path):
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def read_index():
    if not os.path.exists(INDEX):
        return {"credit": "Flags: Flags Atlas, by David Defranceski, drawn for this project",
                "licence": "No open licence. The Flags Atlas's own art, used on David Defranceski's archive sites with his permission.",
                "flags": {}}
    with open(INDEX, encoding="utf-8") as fh:
        return json.load(fh)


def add(atlas, ids):
    with open(os.path.join(atlas, "context.json"), encoding="utf-8") as fh:
        contract = json.load(fh)
    by_id = {e["id"]: (c, e) for c in contract.get("countries") or [] for e in c.get("eras") or []}
    index, bad = read_index(), 0
    os.makedirs(DIR, exist_ok=True)
    for fid in ids:
        art = os.path.join(atlas, "fl", fid + ".svg")
        if os.path.exists(os.path.join(RIBBON, fid + ".svg")):
            print("  note  %s is already in kit/data/flags; use it as it is" % fid)
            continue
        if fid not in by_id or not os.path.exists(art):
            print("  FAIL  %s is not a flag era with artwork in the Atlas" % fid)
            bad += 1
            continue
        co, e = by_id[fid]
        with open(art, "rb") as src, open(os.path.join(DIR, fid + ".svg"), "wb") as out:
            out.write(src.read())
        index["flags"][fid] = {"country": co.get("slug"), "from": e.get("from"), "to": e.get("to"), "polity": e.get("polity"),
                               "evidence": e.get("evidence"), "page": e.get("url"), "sha256": sha(art)}
        print("  added %s" % fid)
    index["flags"] = dict(sorted(index["flags"].items()))
    with open(INDEX, "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    return 1 if bad else 0


def check():
    index = read_index()
    files = {f for f in os.listdir(DIR) if f.endswith(".svg") and not f.startswith("._")} if os.path.isdir(DIR) else set()
    listed = {k + ".svg" for k in index["flags"]}
    bad = []
    bad += ["%s is listed and missing" % f for f in sorted(listed - files)]
    bad += ["%s is not in index.json" % f for f in sorted(files - listed)]
    bad += ["%s is not the file index.json lists" % f for f in sorted(files & listed) if sha(os.path.join(DIR, f)) != index["flags"][f[:-4]]["sha256"]]
    bad += ["%s is also in kit/data/flags" % f for f in sorted(files) if os.path.exists(os.path.join(RIBBON, f))]
    for b in bad:
        print("  FAIL  pageflags  " + b)
    if not bad:
        print("  ok    pageflags  %d story-page flags, each listed and unchanged" % len(files))
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--add", nargs="+", metavar=("ATLAS_PUBLIC", "ID"))
    g.add_argument("--check", action="store_true")
    a = ap.parse_args()
    if a.add:
        if len(a.add) < 2:
            ap.error("--add needs the Atlas's site/public and at least one flag id")
        return add(a.add[0], a.add[1:])
    return check()


if __name__ == "__main__":
    sys.exit(main())
