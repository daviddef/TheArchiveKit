#!/usr/bin/env python3
"""Prove checkpages.py gives one answer, and never "ok" when it could not look.

Written 1 December 2026, after a D'Arcy build read 8 hand-drawn pages in the main checkout, 41 from a worktree and
"every shared page drawn by the kit" from the worktree's root. The five cases, each on a made-up estate of git
repositories in a temporary directory:

  1  a worktree's own `../..` counted every worktree of one repository as an archive
  2  the real estate, run from a worktree root, passed without its own archive in the set
  3  one sibling printed "ok ... no page carried by 3 or more", so it could not fail
  4  sibling working trees (any branch, uncommitted files) were read, and CI never enforced the floor
  5  Record Atlas and Our Family were counted as family archives

Every case runs the CURRENT tool and, when git has the previous one, the SAME case against the OLD tool, which must
get it wrong: a case the old tool also passes proves nothing about the fix.

    python3 kit/tools/checkpages_selftest.py [--old <git rev>]     (default old: 203ff5c)
"""
import argparse, json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
NEW = os.path.join(HERE, "checkpages.py")
KEYS = ["alpha", "beta", "gamma", "delta"]
ON_KIT = '---\nimport Gallery from "@daviddef/archive-kit/components/Gallery.astro";\n---\n<Gallery />\n'
BY_HAND = "<main><h1>drawn here</h1></main>\n"
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
ENV.update(GIT_AUTHOR_NAME="selftest", GIT_AUTHOR_EMAIL="selftest@example.invalid",
           GIT_COMMITTER_NAME="selftest", GIT_COMMITTER_EMAIL="selftest@example.invalid",
           GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1", PYTHONDONTWRITEBYTECODE="1")


def put(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def git(d, *args):
    subprocess.run(["git", "-C", d] + list(args), check=True, capture_output=True, env=ENV)


def archive(estate, folder, host, pages):
    d = os.path.join(estate, folder)
    put(os.path.join(d, "site", "astro.config.mjs"),
        "export default {\n  site: 'https://%s',\n  base: '/',\n};\n" % host)
    for name, text in pages.items():
        put(os.path.join(d, "site", "src", "pages", name + ".astro"), text)
    git(d, "init", "-q", "-b", "main")
    git(d, "add", "-A")
    git(d, "commit", "-q", "-m", "fixture")
    return d


def build(tmp, name, keys=KEYS, extras=True):
    """alpha draws `gallery` and `name` by hand; every sibling carries both, on the kit."""
    estate = os.path.join(tmp, name)
    for k in keys:
        mine = BY_HAND if k == "alpha" else ON_KIT
        pages = {"index": BY_HAND, "gallery": mine, "name": mine}
        if k in ("alpha", "beta"):
            pages["coverage"] = BY_HAND          # two family archives: not shared
        archive(estate, k.title() + " Family", k + ".example.org", pages)
    if extras:
        archive(estate, "Record Atlas", "atlas.example.org", {"coverage": BY_HAND})
        archive(estate, "Our Family", "children.example.org", {"coverage": BY_HAND})
    return estate


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--old", default="203ff5c")
    a = ap.parse_args()
    tmp = os.path.realpath(tempfile.mkdtemp(prefix="checkpages-"))
    bad, weak = [], []
    try:
        archives = os.path.join(tmp, "archives.json")
        put(archives, json.dumps({"archives": [{"key": k, "url": "https://%s.example.org/" % k} for k in KEYS],
                                  "children": [{"url": "https://children.example.org/"}],
                                  "links": [{"url": "https://atlas.example.org/"}]}))
        old = None
        r = subprocess.run(["git", "-C", HERE, "show", "%s:kit/tools/checkpages.py" % a.old], capture_output=True)
        u = subprocess.run(["git", "-C", HERE, "show", "%s:kit/tools/unread.py" % a.old], capture_output=True)
        if r.returncode == 0 and u.returncode == 0:
            old = os.path.join(tmp, "oldkit", "checkpages.py")
            put(old, r.stdout.decode())
            put(os.path.join(tmp, "oldkit", "unread.py"), u.stdout.decode())
        else:
            print("note: the old tool (%s) could not be extracted, so its controls are skipped" % a.old)

        def run(tool, cwd, args):
            extra = ["--archives", archives] if tool == NEW else []
            p = subprocess.run([sys.executable, tool] + args + extra, cwd=cwd, capture_output=True,
                               text=True, env=ENV, timeout=120)
            return p.returncode, p.stdout + p.stderr

        def verdict_line(out):
            lines = [l.strip() for l in out.splitlines() if l.startswith(("  ok ", "  FAIL", "  -- ", "  .. "))]
            return lines[0] if lines else out.strip()[-200:]

        def case(label, cwd, args, code, has=(), hasnot=(), old_wrong=None):
            """old_wrong(code, output) says the old tool showed the fault."""
            c, out = run(NEW, cwd, args)
            ok = c == code and all(h in out for h in has) and not any(h in out for h in hasnot)
            note = ""
            if old and old_wrong:
                oc, oout = run(old, cwd, args)
                if old_wrong(oc, oout):
                    note = "  [old: %s]" % verdict_line(oout)[:90]
                else:
                    weak.append(label)
                    note = "  [old tool did NOT show the fault]"
            print("  %s  %s%s" % ("ok  " if ok else "FAIL", label, note))
            if not ok:
                bad.append(label)
                print("          exit %s (wanted %s)\n%s" % (c, code, out))

        two = "2 shared page(s) still drawn by hand"
        floor1 = ["--max-bespoke", "1"]
        floor2 = ["--max-bespoke", "2"]

        # ── 1 and 2: worktrees ──────────────────────────────────────────────
        estate = build(tmp, "estate")
        alpha = os.path.join(estate, "Alpha Family")
        wts = os.path.join(alpha, ".claude", "worktrees")
        for w in ("one", "two", "three"):
            git(alpha, "worktree", "add", "-q", "-b", w, os.path.join(wts, w))
        wt = os.path.join(wts, "one")
        # A page only this worktree has: it must be measured, and the main checkout must not be.
        put(os.path.join(wt, "site", "src", "pages", "extra.astro"), BY_HAND)
        case("0  the main checkout reads 2", os.path.join(alpha, "site"),
             ["--root", ".", "--estate", "../.."] + floor2, 0, has=[two])
        case("1  a worktree's `../..` finds the real estate, not three copies of itself",
             os.path.join(wt, "site"), ["--root", ".", "--estate", "../.."] + floor2, 0,
             has=[two, "3 other archives"], old_wrong=lambda c, o: "3 shared page(s)" in o)
        case("2  the real estate from a worktree ROOT measures this archive, not 'every page on the kit'",
             wt, ["--root", ".", "--estate", estate] + floor1, 1, has=[two],
             old_wrong=lambda c, o: c == 0 and "every shared page drawn by the kit" in o)
        case("2b the same with --root site", wt, ["--root", "site", "--estate", estate] + floor1, 1, has=[two],
             old_wrong=lambda c, o: c == 0 and "every shared page drawn by the kit" in o)
        stray = os.path.join(tmp, "stray", "site")
        put(os.path.join(stray, "src", "pages", "gallery.astro"), BY_HAND)
        case("2c a folder that cannot be identified is 'not run', never ok", stray,
             ["--root", ".", "--estate", estate] + floor1, 0, has=["not run"], hasnot=["  ok "],
             old_wrong=lambda c, o: "  ok " in o)
        case("2d --require turns that into a failure", stray,
             ["--root", ".", "--estate", estate, "--require"], 1, has=["not run"])

        # ── 3: too few archives ─────────────────────────────────────────────
        small = build(tmp, "small", keys=["alpha", "beta"], extras=False)
        case("3  one sibling is 'not run', not an ok that cannot fail",
             os.path.join(small, "Alpha Family", "site"), ["--root", ".", "--estate", "../.."] + floor1, 0,
             has=["not run"], hasnot=["  ok "], old_wrong=lambda c, o: c == 0 and "  ok " in o)

        # ── 5: who is a family archive ──────────────────────────────────────
        case("5  the Atlas and the children's site do not make `coverage` a shared page",
             os.path.join(alpha, "site"), ["--root", ".", "--estate", "../.."] + floor2, 0,
             has=[two, "left out — Record Atlas", "left out — Our Family"], hasnot=["— coverage"],
             old_wrong=lambda c, o: "— coverage" in o)

        # ── 4: committed trees, and the committed list ──────────────────────
        beta = os.path.join(estate, "Beta Family")
        put(os.path.join(beta, "site", "src", "pages", "coverage.astro"), ON_KIT)
        gam = os.path.join(estate, "Gamma Family")
        put(os.path.join(gam, "site", "src", "pages", "coverage.astro"), ON_KIT)  # uncommitted, in two siblings
        git(beta, "checkout", "-q", "-b", "unfinished")
        git(beta, "add", "-A")
        git(beta, "commit", "-q", "-m", "on a branch")
        case("4a a sibling's branch and uncommitted file change nothing", os.path.join(alpha, "site"),
             ["--root", ".", "--estate", "../.."] + floor2, 0, has=[two], hasnot=["— coverage"],
             old_wrong=lambda c, o: c == 1 and "— coverage" in o)

        site = os.path.join(alpha, "site")
        lst = os.path.join(site, "shared-page-names.json")
        base = ["--root", ".", "--estate", "../..", "--write-list"]
        case("4b --write-list refuses without the floor", site, base, 1, has=["NOT written"])
        case("4c --write-list refuses a list that would fail the next deploy", site, base + floor1, 1,
             has=["NOT written", "--allow-over-floor"])
        if os.path.exists(lst):
            bad.append("4c wrote a file")
        shutil.move(os.path.join(estate, "Delta Family"), os.path.join(tmp, "delta-away"))
        case("4d --write-list refuses a partial estate", site, base + floor2, 1, has=["NOT written", "delta"])
        shutil.move(os.path.join(tmp, "delta-away"), os.path.join(estate, "Delta Family"))
        case("4e --write-list writes at the floor", site, base + floor2, 0, has=["wrote", "3 other archive"])
        data = json.load(open(lst, encoding="utf-8")) if os.path.exists(lst) else {}
        if (data.get("archive"), sorted(data.get("compared", {})), sorted(data.get("pages", {}))) != \
                ("alpha", ["beta", "delta", "gamma"], ["gallery", "name"]):
            bad.append("4e the list's contents")
            print("  FAIL  4e the list's contents: %r" % data)

        # What a runner has: one repository, nothing beside it.
        ci = os.path.join(tmp, "runner", "repo", "repo")
        archive(os.path.dirname(ci), "repo", "alpha.example.org", {"gallery": BY_HAND, "name": BY_HAND})
        case("4f with no list a runner still says 'not run' (nothing changes until an archive adopts)",
             os.path.join(ci, "site"), ["--root", ".", "--estate", "../.."] + floor1, 0, has=["not run"])
        shutil.copy(lst, os.path.join(ci, "site"))
        case("4g with the list a runner holds the floor", os.path.join(ci, "site"),
             ["--root", ".", "--estate", "../.."] + floor1, 1, has=["FAIL", two],
             old_wrong=lambda c, o: c == 0 and "not run" in o)
        shutil.copy(lst, os.path.join(wt, "site"))
        for label, cwd, root in (("main checkout", site, "."), ("worktree", os.path.join(wt, "site"), "."),
                                 ("worktree root", wt, "."), ("runner", os.path.join(ci, "site"), ".")):
            case("4h one answer from the list: %s" % label, cwd, ["--root", root, "--estate", "nowhere"] + floor2,
                 0, has=[two, "list of "])
        put(os.path.join(ci, "site", "src", "pages", "extra.astro"), BY_HAND)
        case("4i a page name the list does not share is not counted", os.path.join(ci, "site"),
             ["--root", "."] + floor2, 0, has=[two])

        # A name carried by exactly threshold-1 others becomes shared the moment this archive adds it.
        d2 = dict(data, pages=dict(data.get("pages", {}), extra=["beta", "gamma"]))
        put(os.path.join(ci, "site", "shared-page-names.json"), json.dumps(d2))
        case("4j adding a page two others already have breaks the build that adds it", os.path.join(ci, "site"),
             ["--root", "."] + floor2, 1, has=["3 shared page(s)", "— extra"])

        for label, broken in (("unreadable", "{ not json"),
                              ("empty", json.dumps(dict(data, pages={}))),
                              ("another archive's", json.dumps(dict(data, archive="beta"))),
                              ("comparing nobody", json.dumps(dict(data, compared={}))),
                              ("at another threshold", json.dumps(dict(data, threshold=4)))):
            put(os.path.join(ci, "site", "shared-page-names.json"), broken)
            case("4k a list that is %s fails" % label, os.path.join(ci, "site"),
                 ["--root", "."] + floor2, 1, has=["FAIL", "is no use"])
        case("4l --list naming a missing file fails", os.path.join(ci, "site"),
             ["--root", ".", "--list", "nofile.json"], 1, has=["FAIL"])

        os.remove(lst)
        case("4m --allow-over-floor writes it, and says the build will fail", site,
             base + floor1 + ["--allow-over-floor"], 0, has=["wrote", "OVER THE FLOOR"])
        os.remove(lst)

        case("6  --report counts family archives only", site, ["--root", ".", "--estate", "../..", "--report"], 0,
             has=["2 shared page(s) carried by 3+ of 4 family archives"], hasnot=["coverage"])

        print()
        if weak:
            print("%d case(s) the OLD tool did not get wrong, so they prove nothing:" % len(weak))
            for w in weak:
                print("  - " + w)
        if bad:
            print("%d case(s) FAILED:" % len(bad))
            for b in bad:
                print("  - " + b)
        else:
            print("all cases behave")
        return 1 if bad or weak else 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
