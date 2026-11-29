#!/usr/bin/env python3
"""Build and check an archive's snapshots: the record pages behind its readings (/snapshots/).

    python3 kit/tools/snapshots.py --root .            build site/src/data/snapshots.json
    python3 kit/tools/snapshots.py --root . --check    fail if the committed file is stale or a rule is broken
    python3 kit/tools/snapshots.py --selftest

Reads (under --root):
    sources/snapshots.psv           one row per find, written by hand as pages are read:
                                    id|entry|page|title|film|where|view|says|slugs|captured|note
    sources/snapshots.config.json   optional; see kit/docs/snapshots.md
    the config's `extra` files      rows an archive's own adapter makes from picture data it already keeps
Writes:
    site/src/data/snapshots.json

IT REFUSES TO BUILD when: an image a row names is not under site/public/; two rows share an id or an image; a
row has no title, no source, no place in the source or no statement of what the page says; a viewer link is not
https; a slug names nobody the archive publishes, or somebody it marks as living; a note does not exist; or an
image sits in the snapshot folder and no row explains it.
"""
import argparse
import json
import os
import sys
import tempfile
from urllib.parse import unquote

FIELDS = ["id", "entry", "page", "title", "film", "where", "view", "says", "slugs", "captured", "note"]
IMAGE_TYPES = (".jpg", ".jpeg", ".png", ".webp", ".gif")
DEFAULTS = {
    "imageDir": "snaps",
    "people": [{"file": "site/src/data/people.json", "slug": "slug", "name": "name",
                "route": "/people/{slug}/", "living": ["living"]}],
    "extra": [],
    "require": [],
    "repo": "",
}


def read_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def as_rows(data):
    """The list of records in a data file: the list itself, or the longest list the object holds."""
    if isinstance(data, list):
        return data
    lists = [v for v in data.values() if isinstance(v, list)]
    return max(lists, key=len) if lists else []


def image_size(path):
    """(width, height) read from the file's own header, or (0, 0). It lets a page hold the picture's room before the
    picture arrives, so a link to one find in a long page lands on it."""
    with open(path, "rb") as f:
        b = f.read(32)
        if b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) >= 24:
            return int.from_bytes(b[16:20], "big"), int.from_bytes(b[20:24], "big")
        if b[:6] in (b"GIF87a", b"GIF89a"):
            return int.from_bytes(b[6:8], "little"), int.from_bytes(b[8:10], "little")
        if b[:4] == b"RIFF" and b[8:12] == b"WEBP" and len(b) >= 30:
            kind = b[12:16]
            if kind == b"VP8 ":
                return (int.from_bytes(b[26:28], "little") & 0x3FFF, int.from_bytes(b[28:30], "little") & 0x3FFF)
            if kind == b"VP8L":
                bits = int.from_bytes(b[21:25], "little")
                return (bits & 0x3FFF) + 1, ((bits >> 14) & 0x3FFF) + 1
            if kind == b"VP8X":
                return int.from_bytes(b[24:27], "little") + 1, int.from_bytes(b[27:30], "little") + 1
        if b[:2] == b"\xff\xd8":
            f.seek(2)
            while True:
                m = f.read(2)
                if len(m) < 2 or m[0] != 0xFF:
                    break
                while m[1] == 0xFF:  # fill bytes before a marker
                    m = m[1:] + f.read(1)
                    if len(m) < 2:
                        return 0, 0
                if 0xD0 <= m[1] <= 0xD9 or m[1] == 0x01:
                    continue
                n = int.from_bytes(f.read(2), "big")
                if 0xC0 <= m[1] <= 0xCF and m[1] not in (0xC4, 0xC8, 0xCC):
                    d = f.read(5)
                    return int.from_bytes(d[3:5], "big"), int.from_bytes(d[1:3], "big")
                if n < 2:
                    break
                f.seek(n - 2, 1)
    return 0, 0


def load_config(root):
    cfg = dict(DEFAULTS)
    p = os.path.join(root, "sources", "snapshots.config.json")
    if os.path.exists(p):
        cfg.update(read_json(p))
    return cfg


def load_people(root, cfg, problems):
    """slug -> {slug, name, href, living}. A slug listed by several files keeps the FIRST name and href, and is living
    if ANY of them says so. `via` sends a row to the page its person has in another list."""
    people = {}
    for src in cfg["people"]:
        path = os.path.join(root, src["file"])
        if not os.path.exists(path):
            problems.append("config: people file %s does not exist" % src["file"])
            continue
        via, targets = src.get("via"), {}
        if via:
            other = os.path.join(root, via["file"])
            if not os.path.exists(other):
                problems.append("config: people file %s does not exist" % via["file"])
                continue
            targets = {t[via["key"]]: t for t in as_rows(read_json(other)) if t.get(via["key"]) is not None}
        for r in as_rows(read_json(path)):
            slug = r.get(src.get("slug", "slug"))
            if not slug:
                continue
            slug = str(slug)
            living = any(r.get(k) for k in src.get("living", ["living"]))
            name, route, shown = r.get(src.get("name", "name")) or slug, src.get("route", "/people/{slug}/"), slug
            target = targets.get(r.get(via["key"])) if via else None
            if target:
                # this row is a reading about somebody who has their own page under another list: point there
                shown = str(target[via.get("slug", "slug")])
                name = target.get(via.get("name", "name")) or shown
                route = via.get("route", "/people/{slug}/")
                living = living or any(target.get(k) for k in src.get("living", ["living"]))
            if slug in people:
                people[slug]["living"] = people[slug]["living"] or living
                continue
            people[slug] = {"slug": shown, "name": name, "href": route.replace("{slug}", shown), "living": living}
    for p in people.values():
        # living under one address is living under every address that leads to the same person
        if p["living"]:
            for q in people.values():
                if q["href"] == p["href"]:
                    q["living"] = True
    return people


def source_rows(root, cfg, problems):
    """(where it came from, row dict) for the hand-written list and every adapter file."""
    psv = os.path.join(root, "sources", "snapshots.psv")
    if os.path.exists(psv):
        with open(psv, encoding="utf-8") as f:
            for n, line in enumerate(f, 1):
                line = line.rstrip("\r\n")
                if not line.strip() or line.startswith("#"):
                    continue
                parts = [x.strip() for x in line.split("|")]
                if len(parts) != len(FIELDS):
                    problems.append("snapshots.psv line %d: expected %d fields, got %d" % (n, len(FIELDS), len(parts)))
                    continue
                yield "snapshots.psv line %d" % n, dict(zip(FIELDS, parts))
    for rel in cfg["extra"]:
        path = os.path.join(root, rel)
        if not os.path.exists(path):
            problems.append("config: extra file %s does not exist" % rel)
            continue
        for i, r in enumerate(as_rows(read_json(path)), 1):
            yield "%s row %d" % (rel, i), r


def image_path(root, cfg, name):
    rel = unquote(name).lstrip("/") if "/" in name else os.path.join(cfg["imageDir"], name)
    public = os.path.realpath(os.path.join(root, "site", "public"))
    full = os.path.realpath(os.path.join(public, rel))
    return full if full.startswith(public + os.sep) else None


def build(root):
    """(data, problems)."""
    problems = []
    cfg = load_config(root)
    people = load_people(root, cfg, problems)
    rows, ids, files = [], set(), {}
    for origin, raw in source_rows(root, cfg, problems):
        r = {k: str(raw.get(k) or "").strip() for k in FIELDS if k != "slugs"}
        slugs = raw.get("slugs") or []
        if isinstance(slugs, str):
            slugs = [s.strip() for s in slugs.split(",") if s.strip()]
        rid = r["id"] or "(no id, %s)" % origin
        if not r["id"]:
            problems.append("%s: no id" % origin)
        elif rid in ids:
            problems.append("%s: duplicate id" % rid)
        ids.add(rid)
        if not (r["entry"] or r["page"]):
            problems.append("%s: no image at all" % rid)
        size = (0, 0)  # of the picture shown first: the entry crop, else the page
        for name in dict.fromkeys(x for x in (r["entry"], r["page"]) if x):
            if name.startswith(("http:", "https:")):
                problems.append("%s: image %s is not kept by the archive; save it under site/public/" % (rid, name))
                continue
            full = image_path(root, cfg, name)
            if full is None or not os.path.isfile(full):
                problems.append("%s: image %s is not under site/public/" % (rid, name))
                continue
            if full in files:
                problems.append("%s: image %s already listed under %s" % (rid, name, files[full]))
            files[full] = rid
            if name == (r["entry"] or r["page"]):
                size = image_size(full)
        for k, what in (("title", "title"), ("film", "source (film)"), ("where", "place in the source (where)"),
                        ("says", "statement of what the page says")):
            if not r[k]:
                problems.append("%s: no %s" % (rid, what))
        for k in cfg["require"]:
            if k in r and not r[k]:
                problems.append("%s: no %s (this archive requires it)" % (rid, k))
        if r["view"] and not r["view"].startswith("https://"):
            problems.append("%s: the viewer link must be https" % rid)
        supports = []
        for s in slugs:
            p = people.get(str(s))
            if p is None:
                problems.append("%s: slug %s is not a person the archive publishes" % (rid, s))
            elif p["living"]:
                # the slug is a name: say which row, never who
                problems.append("%s: names a person the archive marks as living; a snapshot cannot support them" % rid)
            elif all(q["slug"] != p["slug"] for q in supports):
                supports.append({"slug": p["slug"], "name": p["name"], "href": p["href"]})
        if r["note"] and not os.path.exists(os.path.join(root, r["note"])):
            problems.append("%s: note %s does not exist" % (rid, r["note"]))
        rows.append(dict(r, w=size[0], h=size[1], slugs=[p["slug"] for p in supports], people=supports,
                         noteUrl="%s/%s" % (cfg["repo"].rstrip("/"), r["note"]) if cfg["repo"] and r["note"] else ""))
    folder = os.path.join(root, "site", "public", cfg["imageDir"])
    if os.path.isdir(folder):
        for f in sorted(os.listdir(folder)):
            if f.startswith("._") or not f.lower().endswith(IMAGE_TYPES):
                continue
            if os.path.realpath(os.path.join(folder, f)) not in files:
                problems.append("image %s/%s is saved and no row names it" % (cfg["imageDir"], f))
    by_slug = {}
    for r in rows:
        for s in r["slugs"]:
            by_slug.setdefault(s, []).append(r["id"])
    data = {"note": "Built by the archive kit's tools/snapshots.py. Do not edit by hand.",
            "count": len(rows), "images": len(files), "rows": rows, "bySlug": by_slug}
    return data, problems


def render(data):
    return json.dumps(data, ensure_ascii=False, indent=1) + "\n"


def run(root, check):
    data, problems = build(root)
    out = os.path.join(root, "site", "src", "data", "snapshots.json")
    print("snapshots: %d finds, %d images, %d people shown" % (data["count"], data["images"], len(data["bySlug"])))
    for p in problems:
        print("  FAIL", p)
    if problems:
        return 1
    if check:
        have = open(out, encoding="utf-8").read() if os.path.exists(out) else None
        if have != render(data):
            print("  FAIL site/src/data/snapshots.json is %s: run kit/tools/snapshots.py --root . and commit it"
                  % ("missing" if have is None else "stale"))
            return 1
        return 0
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(render(data))
    return 0


def selftest():
    """Every rule is shown to fire, on invented people."""
    fails = []

    def case(name, ok):
        print("  %s %s" % ("ok  " if ok else "FAIL", name))
        if not ok:
            fails.append(name)

    with tempfile.TemporaryDirectory() as root:
        def put(rel, text="x"):
            p = os.path.join(root, rel)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, "w", encoding="utf-8") as f:
                f.write(text)

        put("site/src/data/people.json", json.dumps([
            {"slug": "orsolo-venti", "name": "Orsolo Venti"},
            {"slug": "tamsin-brightwell", "name": "Tamsin Brightwell", "living": True}]))
        put("site/public/snaps/a.jpg")
        put("site/public/plates/b c.jpg")
        good = "a|a.jpg||A baptism|Book 1|image 3|https://example.org/3|«Orsolus»|orsolo-venti|2026-11-01|"
        put("sources/snapshots.psv", "# comment\n" + good + "\n")
        data, p = build(root)
        case("a good row builds clean", not p and data["count"] == 1 and data["bySlug"] == {"orsolo-venti": ["a"]})
        case("a person's link follows the config's route", data["rows"][0]["people"][0]["href"] == "/people/orsolo-venti/")
        case("check fails before the file is written", run(root, True) == 1)
        case("build then check passes", run(root, False) == 0 and run(root, True) == 0)

        put("sources/snapshots.config.json", json.dumps({"extra": ["sources/extra.json"]}))
        put("sources/extra.json", json.dumps([{"id": "b", "page": "plates/b%20c.jpg", "title": "A plate", "film": "The family's papers",
                                              "where": "plate 2", "says": "A certificate.", "slugs": []}]))
        data, p = build(root)
        case("an adapter's row with a path under public/, an encoded space and no viewer link is accepted", not p and data["count"] == 2)
        case("check notices the file is stale", run(root, True) == 1)

        def broken(row):
            put("sources/snapshots.psv", row + "\n")
            return build(root)[1]

        def says(problems, words):
            return any(words in x for x in problems)

        put("sources/extra.json", "[]")
        case("a missing image fails", says(broken(good.replace("a.jpg", "zz.jpg")), "not under site/public"))
        case("a path climbing out of public/ fails", says(broken(good.replace("a.jpg", "../../sources/snapshots.psv")), "not under site/public"))
        case("a saved image no row names fails", says(broken(good.replace("a.jpg", "plates/b c.jpg")), "no row names it"))
        case("a duplicate id fails", says(broken(good + "\n" + good.replace("a.jpg", "plates/b c.jpg")), "duplicate id"))
        case("one image under two rows fails", says(broken(good + "\n" + good.replace("a|", "z|", 1)), "already listed"))
        case("an unknown person fails", says(broken(good.replace("orsolo-venti", "nobody")), "not a person the archive publishes"))
        living = broken(good.replace("orsolo-venti", "tamsin-brightwell"))
        case("a living person fails", says(living, "marks as living"))
        case("and the failure does not name them", not says(living, "amsin") and not says(living, "rightwell"))
        case("an empty statement fails", says(broken(good.replace("«Orsolus»", "")), "what the page says"))
        case("a plain-http viewer link fails", says(broken(good.replace("https://", "http://")), "must be https"))
        case("a remote image fails", says(broken(good.replace("a.jpg", "https://example.org/a.jpg")), "not kept by the archive"))
        case("a short row fails", says(broken("a|a.jpg|only three"), "expected 11 fields"))
        case("a missing note fails", says(broken(good + "notes/none.md"), "does not exist"))

        def sized(head):
            p = os.path.join(root, "probe")
            with open(p, "wb") as f:
                f.write(head)
            return image_size(p)

        wh = (800).to_bytes(4, "big") + (185).to_bytes(4, "big")
        case("a PNG's size is read", sized(b"\x89PNG\r\n\x1a\n" + b"\0\0\0\rIHDR" + wh + b"\0" * 8) == (800, 185))
        jpeg = b"\xff\xd8\xff\xe0\x00\x04ab\xff\xc2\x00\x0b\x08\x00\xb9\x03\x20\x01\x01\x11\x00"
        case("a JPEG's size is read past its other segments", sized(jpeg) == (800, 185))
        webp = b"RIFF\0\0\0\0WEBPVP8X\x0a\0\0\0\0\0\0\0" + (799).to_bytes(3, "little") + (184).to_bytes(3, "little")
        case("a WebP's size is read", sized(webp + b"\0\0") == (800, 185))
        case("a file that is no picture has no size", sized(b"x") == (0, 0))

        put("sources/snapshots.config.json", json.dumps({"require": ["view", "captured"], "people": [
            {"file": "site/src/data/people.json"},
            {"file": "site/src/data/found.json", "route": "/found/{slug}/",
             "via": {"key": "ahn", "file": "site/src/data/ancestors.json"}}]}))
        put("site/src/data/found.json", json.dumps({"rows": [{"slug": "o-venti-baptism", "name": "O. Venti", "ahn": 4},
                                                             {"slug": "a-stranger", "name": "A Stranger"}]}))
        put("site/src/data/ancestors.json", json.dumps([{"slug": "orsolo-venti", "name": "Orsolo Venti", "ahn": 4}]))
        put("site/public/snaps/a.jpg")
        p = broken(good.replace("orsolo-venti", "o-venti-baptism,orsolo-venti,a-stranger"))
        data = build(root)[0]
        case("a `via` row is sent to the person's own page, once", not p and data["rows"][0]["slugs"] == ["orsolo-venti", "a-stranger"]
             and data["rows"][0]["people"][1]["href"] == "/found/a-stranger/")
        put("site/src/data/ancestors.json", json.dumps([{"slug": "tamsin-brightwell", "name": "Tamsin Brightwell", "ahn": 4}]))
        case("and a living person is refused by that road too",
             says(broken(good.replace("orsolo-venti", "o-venti-baptism")), "marks as living"))
        case("a field the archive requires fails when blank",
             says(broken(good.replace("https://example.org/3", "")), "this archive requires it"))

        os.remove(os.path.join(root, "sources", "snapshots.psv"))
        os.remove(os.path.join(root, "sources", "snapshots.config.json"))
        os.remove(os.path.join(root, "site", "public", "snaps", "a.jpg"))
        data, p = build(root)
        case("an archive with no snapshots builds an honest empty file", not p and data["count"] == 0 and data["rows"] == [])
    print("%d failed" % len(fails) if fails else "all snapshot cases behave")
    return 1 if fails else 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--root", default=".", help="the archive's folder")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    a = ap.parse_args(argv)
    if a.selftest:
        return selftest()
    return run(os.path.abspath(a.root), a.check)


if __name__ == "__main__":
    raise SystemExit(main())
