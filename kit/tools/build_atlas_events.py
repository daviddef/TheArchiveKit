#!/usr/bin/env python3
"""The Record Atlas's dated mass-death events, in full, for the events one archive's places touch (the input of PersonWorldAround).

Roots & Routes' slice (data/tree-page/atlas-data.json) already says which events touch each place (places[].ev) but keeps only the first
190 characters of what each event says and 170 of its toll. A person's page quotes both whole, so this copies those events, complete,
from the Atlas's data/mass-death-events.json into an archive's site/src/data/atlas-events.json: {event id: {...}}. It was Defranceski's own
scripts/build-atlas-events.py; every archive has the slice, so the tool lives here.

    python3 <kit>/tools/build_atlas_events.py --slice data/tree-page/atlas-data.json --out site/src/data/atlas-events.json \\
        [--atlas "<Record Atlas checkout>"]        (else $RECORD_ATLAS, else ~/Projects/Family Projects/Record Atlas)
    python3 <kit>/tools/build_atlas_events.py --check ...     # offline: the file on disk is what the slice and the Atlas would give

Read-only on the Atlas. An event id the slice names and the Atlas does not hold is printed and left out (exit 1 with --check).
"""
import argparse, json, os, sys


def build(slice_path, atlas):
    sl = json.load(open(slice_path, encoding="utf-8"))
    want = {i for p in sl["places"] for i in p.get("ev", [])}
    src = {e["id"]: e for e in json.load(open(os.path.join(atlas, "data/mass-death-events.json"), encoding="utf-8"))["events"]}
    out, missing = {}, []
    for i in sorted(want):
        e = src.get(i)
        if not e:
            missing.append(i)
            continue
        t = e.get("toll") or {}
        out[i] = {"name": e["name"], "type": e["type"], "from": e["from"], "to": e["to"], "says": e.get("says", ""),
                  "toll": t.get("text", ""), "open": e.get("open", ""), "wiki": e.get("wiki", ""),
                  "url": next((s["url"] for s in e.get("sources", []) if s.get("url")), "")}
    return out, want, missing


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--slice", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--atlas", default=os.environ.get("RECORD_ATLAS") or "~/Projects/Family Projects/Record Atlas")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args(argv)
    out, want, missing = build(a.slice, os.path.expanduser(a.atlas))
    for i in missing:
        print("missing in the Atlas:", i)
    if a.check:
        have = json.load(open(a.out, encoding="utf-8")) if os.path.exists(a.out) else None
        ok = have == out and not missing
        print("build_atlas_events: %s (%d events)" % ("ok" if ok else "FAIL: %s is not what the slice and the Atlas give" % a.out, len(out)))
        return 0 if ok else 1
    with open(a.out, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
    print("%d events written for %d wanted" % (len(out), len(want)))
    return 1 if missing else 0


if __name__ == "__main__":
    sys.exit(main())
