#!/usr/bin/env python3
"""A page that eight archives all have, and all eight draw differently.

`checkshared.py` watches duplicated COMPONENTS. Nothing watched pages, and
pages are where the estate actually diverges: every archive has `dna`, every
archive has `sources`, and until 21 September 2026 no two of them rendered
either the same way. Eight bespoke sources pages came to 1,331 lines with no
two sharing one; six bespoke dna pages come to 3,681.

The rule this encodes is the one the estate already works to. A page name
carried by THREE OR MORE archives is a shared idea, and a shared idea should
be drawn by a shared component — with each archive keeping its own data, its
own ordering and its own prose, because those are the argument and the
rendering is not. Two archives having the same page is a coincidence; three
is a pattern.

WHAT THIS DOES NOT SAY. It does not say a bespoke page is wrong. Booyzen's
sources page is four tables of holdings rather than a bibliography, and
forcing it onto the shared component would measure the wrong object. So an
archive can EXEMPT a page, in writing, and the exemption is printed every run
rather than hidden — an exemption nobody reads is an exemption nobody
revisits.

  .harmonise-exempt   one page name per line at the archive root, optionally
                      "name: reason". The reason is printed. No reason is
                      itself reported, because "we exempted it and nobody
                      remembers why" is the state this is meant to prevent.

WHERE THE COMPARISON COMES FROM. Two places, and which one is used depends
only on whether the archive has committed a list.

  site/shared-page-names.json   which page names OTHER archives carry, taken
                      from the estate on purpose with --write-list and
                      committed. When it is there the gate reads this
                      repository and nothing else, so the main checkout, a
                      worktree, a scratch copy and CI give one answer, and a
                      sibling's commit cannot break this build unasked.

  no list             the estate on disk, as before. A dev-machine check: on a
                      runner with one repository there is nothing to compare
                      against, which is "not run" and never "ok".

(The kit's own `shared-pages.json`, at the kit root, is a different thing: the
register of pages given a shared shape, read by readacross.py.)

WHO COUNTS. A family archive is a site whose astro.config `site:` address is
listed under `archives` in kit/data/archives.json. Not a folder name: a git
worktree is the same archive under another name, and ten of them were once
counted as ten archives. The Record Atlas and Our Family have pages and are
not family archives. This archive's own pages are always read from --root as
they are on disk; every other checkout of this repository is skipped; the
other archives are read AS COMMITTED (origin/main, then main, then HEAD), not
from whatever branch or half-written file their working tree holds. Nothing is
fetched.

THE RATCHET. --max-bespoke N fails when an archive's bespoke count goes UP.
It is not a wall: no archive starts at zero and several cannot reach it this
year. It exists so the number can only fall, and so that ADDING a new bespoke
page to an idea three other archives already share breaks the build that adds
it — which is the only moment anyone will fix it cheaply.

  python3 checkpages.py --root . [--estate ..] [--max-bespoke N] [--quiet]
  python3 checkpages.py --root . --estate ../.. --max-bespoke N --write-list
  python3 checkpages.py --estate .. --report     # the whole estate, ranked

--write-list refuses to write when the new list would put the archive over
its floor, because committing it would fail the next deploy. That is the
owner's decision, passed in as --allow-over-floor.
"""

import argparse, collections, datetime, json, os, re, subprocess, sys

import os.path as _up, sys as _us
_us.path.insert(0, _up.dirname(_up.abspath(__file__)))
import unread as _unread  # a file a gate could not read; see kit/tools/unread.py

HERE = os.path.dirname(os.path.abspath(__file__))
ARCHIVES = os.path.join(HERE, "..", "data", "archives.json")
LIST_NAME = "shared-page-names.json"
LIST_VERSION = 1
CONFIGS = ("astro.config.mjs", "astro.config.ts", "astro.config.js", "astro.config.cjs")
SITE_URL = re.compile(r"""(?:^|[{,])\s*site\s*:\s*["'`]https?://([^/"'`\s]+)""", re.M)

KIT = re.compile(r"archive-kit/components/([A-Za-z]+)\.astro")
LOCAL = re.compile(r"""import\s+\w+\s+from\s+["'](?:\.\./)*components/([A-Za-z0-9_]+)\.astro""")

# Pages that are the archive's front door or its own argument, not a shared
# idea rendered eight ways. These are never counted.
NEVER = {"index", "404", "about", "method", "colophon", "privacy", "credits"}


def family_hosts(path):
    """host -> archive key, from the one list of family archives."""
    with open(path, encoding="utf-8") as fh:
        rows = json.load(fh).get("archives") or []
    out = {}
    for r in rows:
        host = re.sub(r"^https?://", "", r.get("url") or "").split("/")[0].lower()
        if host and r.get("key"):
            out[host] = r["key"]
    return out


# ── git ────────────────────────────────────────────────────────────────────
def git(d, *args, **kw):
    """Run git in `d`; None when it fails. A hook's GIT_DIR would silently
    point every call at one repository, so those variables are dropped."""
    env = {k: v for k, v in os.environ.items()
           if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_COMMON_DIR", "GIT_INDEX_FILE")}
    try:
        p = subprocess.run(["git", "-C", d] + list(args), capture_output=True, env=env,
                           input=kw.get("input"), timeout=120)
    except (OSError, subprocess.TimeoutExpired):
        return None
    return p.stdout if p.returncode == 0 else None


def common_dir(d):
    """The repository's shared .git directory: the same for every worktree."""
    out = git(d, "rev-parse", "--git-common-dir")
    if out is None:
        return None
    p = out.decode("utf-8", "replace").strip()
    return os.path.realpath(p if os.path.isabs(p) else os.path.join(d, p))


def is_repo_root(d):
    out = git(d, "rev-parse", "--show-toplevel")
    return out is not None and os.path.realpath(out.decode("utf-8", "replace").strip()) == os.path.realpath(d)


# ── reading one archive ────────────────────────────────────────────────────
def wanted(rel):
    return (rel == ".harmonise-exempt"
            or rel in ["site/" + c for c in CONFIGS]
            or (rel.endswith(".astro") and rel.startswith(("site/src/pages/", "site/src/components/"))))


def read_text(path):
    try:
        with open(path, encoding="utf-8", errors="ignore") as fh:
            return fh.read()
    except OSError as e:
        _unread.note(path, e)
        return None


def from_disk(repo, site=None):
    """{repo-relative path: text} for the files this check looks at."""
    site = site or os.path.join(repo, "site")
    files = {}
    for rel, path in [(".harmonise-exempt", os.path.join(repo, ".harmonise-exempt"))] + \
                     [("site/" + c, os.path.join(site, c)) for c in CONFIGS]:
        if os.path.isfile(path):
            text = read_text(path)
            if text is not None:
                files[rel] = text
    for sub in ("src/pages", "src/components"):
        top = os.path.join(site, *sub.split("/"))
        for d, ds, fs in os.walk(top):
            ds[:] = sorted(x for x in ds if not x.startswith("."))
            for f in sorted(fs):
                if f.endswith(".astro") and not f.startswith("."):
                    p = os.path.join(d, f)
                    text = read_text(p)
                    if text is not None:
                        files["site/%s/%s" % (sub, os.path.relpath(p, top).replace(os.sep, "/"))] = text
    return files


def from_commit(repo):
    """The same files as committed, and what they were read from. A sibling's
    unfinished branch is not a fact about the estate."""
    for ref in ("refs/remotes/origin/main", "refs/remotes/origin/HEAD", "refs/heads/main", "HEAD"):
        sha = git(repo, "rev-parse", "--verify", "--quiet", ref + "^{commit}")
        if sha:
            break
    else:
        return None, "nothing committed yet"
    sha = sha.decode().strip()
    source = "%s %s" % (re.sub(r"^refs/(remotes|heads)/", "", ref), sha[:7])
    tree = git(repo, "ls-tree", "-r", "-z", "--full-tree", sha)
    if tree is None:
        _unread.note(repo, "git ls-tree failed at " + source)
        return None, source
    picks = []
    for entry in tree.split(b"\0"):
        if not entry:
            continue
        meta, _, path = entry.partition(b"\t")
        rel = path.decode("utf-8", "replace")
        if meta.split()[1] == b"blob" and wanted(rel):
            picks.append((rel, meta.split()[2]))
    if not picks:
        return {}, source
    blob = git(repo, "cat-file", "--batch", input=b"".join(o + b"\n" for _, o in picks))
    if blob is None:
        _unread.note(repo, "git cat-file failed at " + source)
        return None, source
    files, at = {}, 0
    for rel, _ in picks:
        nl = blob.index(b"\n", at)
        head = blob[at:nl].split()
        if len(head) != 3:
            _unread.note(os.path.join(repo, rel), "object missing at " + source)
            return None, source
        size = int(head[2])
        files[rel] = blob[nl + 1:nl + 1 + size].decode("utf-8", "ignore")
        at = nl + 1 + size + 1
    return files, source


def key_of(files, hosts):
    """(archive key or None, the address its config states or None)."""
    for c in CONFIGS:
        m = SITE_URL.search(files.get("site/" + c, ""))
        if m:
            host = m.group(1).lower()
            return hosts.get(host), host
    return None, None


def kit_wrappers(files):
    """Local components that are really the kit at one remove.

    A page that imports ../components/Distribution.astro, which imports the
    kit's Distribution and adds this archive's own lookup, IS on the kit — and
    that wrapper is the pattern the estate wants, not a thing to fix. The first
    version of this check looked for the kit import IN THE PAGE and reported
    every such page as bespoke: Defranceski's `name` page uses the shared
    chart three times through exactly that wrapper and was counted as hand-drawn.
    Overstating the backlog is not a harmless error — it sends somebody to
    convert a page that is already right."""
    wrap = set()
    for rel, src in files.items():
        m = re.match(r"site/src/components/([^/]+)\.astro$", rel)
        if m and KIT.search(src):
            wrap.add(m.group(1))
    return wrap


def pages_of(files):
    """page name -> (lines, kit components used)"""
    wrap = kit_wrappers(files)
    out = {}
    for rel, src in files.items():
        if not rel.startswith("site/src/pages/"):
            continue
        name = rel[len("site/src/pages/"):-len(".astro")]
        if name in NEVER or name.startswith("_"):
            continue
        out[name] = (len(src.splitlines()), set(KIT.findall(src)) | (set(LOCAL.findall(src)) & wrap))
    return out


def exemptions(files):
    out = {}
    for line in files.get(".harmonise-exempt", "").splitlines():
        line = line.split("#")[0].strip()
        if not line:
            continue
        name, _, why = line.partition(":")
        out[name.strip()] = why.strip()
    return out


# ── this archive, and the others ───────────────────────────────────────────
class Own(object):
    """The archive --root stands in, as it is on disk."""

    def __init__(self, root, hosts):
        root = os.path.abspath(root)
        self.site = self.repo = self.key = self.common = self.main = None
        self.files, self.why = {}, ""
        for site in (root, os.path.join(root, "site")):
            if os.path.isdir(os.path.join(site, "src", "pages")):
                self.site = site
                break
        if not self.site:
            self.why = "no src/pages under %s, so this archive's own pages cannot be found" % root
            return
        self.repo = os.path.dirname(self.site)
        self.common = common_dir(self.repo)
        if self.common and os.path.basename(self.common) == ".git":
            self.main = os.path.dirname(self.common)
        self.files = from_disk(self.repo, self.site)
        self.key, host = key_of(self.files, hosts)
        if not self.key:
            self.why = ("this site's address (%s) is not one of the family archives in archives.json"
                        % host if host else
                        "no `site:` address in %s/astro.config.*, so this archive cannot be identified" % self.site)


def estate_of(given, root, own, quiet):
    """Where the other archives are. A worktree kept inside its own repository
    has `../..` pointing at a folder of copies of itself, which is not the
    estate; the main checkout's parent is."""
    if given is None:
        if own.main:
            return os.path.dirname(own.main)
        return os.path.abspath(os.path.join(root, "..", ".."))
    estate = os.path.realpath(given)
    if own.main and (estate == own.main or estate.startswith(own.main + os.sep)):
        better = os.path.dirname(own.main)
        if not quiet:
            print("        --estate %s is inside this repository; using %s" % (estate, better))
        return better
    return os.path.abspath(given)


def family(estate, hosts, own=None):
    """key -> {folder, files, source} for each family archive in the estate,
    one per archive; and the folders left out, with why."""
    found, left = {}, []
    try:
        names = sorted(os.listdir(estate))
    except OSError:
        return found, left
    # A real checkout is preferred over a worktree of the same repository, so
    # which copy speaks for an archive does not depend on the folder's name.
    dirs = [os.path.join(estate, n) for n in names
            if not n.startswith(".") and os.path.isdir(os.path.join(estate, n, "site", "src", "pages"))]
    dirs.sort(key=lambda d: (not os.path.isdir(os.path.join(d, ".git")), os.path.basename(d)))
    for d in dirs:
        name = os.path.basename(d)
        repo = is_repo_root(d)
        if own and (os.path.realpath(d) == os.path.realpath(own.repo)
                    or (repo and own.common and common_dir(d) == own.common)):
            left.append((name, "this archive"))
            continue
        if not repo and os.path.exists(os.path.join(d, ".git")):
            # Reading its working tree instead would be the fault this replaced.
            _unread.note(d, "it is a git checkout and git will not read it")
            continue
        files, source = from_commit(d) if repo else (from_disk(d), "files on disk")
        if files is None:
            left.append((name, source))
            continue
        key, host = key_of(files, hosts)
        if not key:
            left.append((name, "not a family archive (%s)" % (host or "no site address")))
        elif own and key == own.key:
            left.append((name, "this archive"))
        elif key in found:
            left.append((name, "a second copy of " + key))
        else:
            found[key] = {"folder": name, "files": files, "source": source}
    return found, left


def shared_among(others, threshold):
    """page name -> sorted other archives, for every name that would be shared
    if this archive carried it too."""
    by = collections.defaultdict(set)
    for key, a in others.items():
        for name in pages_of(a["files"]):
            by[name].add(key)
    return {n: sorted(v) for n, v in sorted(by.items()) if len(v) >= max(1, threshold - 1)}


# ── the list ───────────────────────────────────────────────────────────────
def load_list(path, own, threshold):
    """(data, problem). A list that is there and wrong is a failure: it is
    inside this repository, so there is no "could not look" about it."""
    try:
        with open(path, encoding="utf-8") as fh:
            d = json.load(fh)
    except (OSError, ValueError) as e:
        return None, "it cannot be read (%s)" % str(e).split("\n")[0][:100]
    if not isinstance(d, dict) or d.get("version") != LIST_VERSION:
        return None, "it is not a version %d list" % LIST_VERSION
    pages, compared = d.get("pages"), d.get("compared")
    if not isinstance(pages, dict) or not isinstance(compared, dict):
        return None, "it has no `pages` and `compared` tables"
    if d.get("threshold") != threshold:
        return None, "it was taken at threshold %s and this run asks for %d" % (d.get("threshold"), threshold)
    if not own.key:
        return None, "it cannot be matched to this archive: %s" % own.why
    if d.get("archive") != own.key:
        return None, "it was taken for %r and this archive is %r" % (d.get("archive"), own.key)
    need = max(1, threshold - 1)
    if own.key in compared or len(compared) < need:
        return None, "it compares %d other archive(s) and needs %d, none of them this one" % (len(compared), need)
    if not pages:
        return None, "it names no pages, so nothing could ever fail against it"
    for name, who in pages.items():
        if (not isinstance(who, list) or not all(isinstance(w, str) for w in who)
                or len(set(who)) < need or not set(who) <= set(compared)):
            return None, "the entry for %r is not a list of at least %d of the compared archives" % (name, need)
    return d, None


# ── judging ────────────────────────────────────────────────────────────────
def judge(mine_pages, ex, others_by_name, threshold):
    """(shared pages here, hand-drawn [(name, carried)], exempt [(name, why)])"""
    shared, mine, exempt = 0, [], []
    for name, (_, kit) in sorted(mine_pages.items()):
        carried = len(others_by_name.get(name, [])) + 1
        if carried < threshold:
            continue
        shared += 1
        if kit:
            continue
        if name in ex:
            exempt.append((name, ex[name]))
        else:
            mine.append((name, carried))
    return shared, mine, exempt


def verdict(a, shared, mine, exempt, against):
    if not a.quiet:
        for n, carried in mine:
            print("        drawn by hand here, and %d archive(s) share the page — %s" % (carried, n))
        for n, why in exempt:
            print("        exempt — %s%s" % (n, (": " + why) if why else "  (NO REASON GIVEN)"))
    noreason = [n for n, why in exempt if not why]
    tail = ""
    if noreason:
        tail = " · %d exemption(s) with no reason: %s" % (len(noreason), ", ".join(noreason))
    tail += " · " + against
    n = len(mine)
    if a.max_bespoke is not None and n > a.max_bespoke:
        print("  FAIL  pages      %d shared page(s) still drawn by hand, and the ratchet is %d — "
              "this number may only go down%s" % (n, a.max_bespoke, tail))
        return 1
    if n:
        print("  ok    pages      %d shared page(s) still drawn by hand, %d exempt%s"
              % (n, len(exempt), tail))
    elif shared:
        print("  ok    pages      every shared page drawn by the kit (%d shared here), %d exempt%s"
              % (shared, len(exempt), tail))
    else:
        print("  ok    pages      none of this archive's pages is carried by %d or more%s"
              % (a.threshold, tail))
    return 0


def not_run(a, why):
    # Not a pass and not a failure: there is nothing here to compare against.
    # One checkout on a CI runner looks exactly like this, and so does a wrong
    # --estate. Both mean the same thing to this tool.
    print("  --    pages      not run: %s" % why)
    return 1 if a.require else 0


def report(a, estate, hosts):
    found, _ = family(estate, hosts)
    if len(found) < a.threshold:
        return not_run(a, "%d family archive(s) in %s, and a page is shared at %d"
                       % (len(found), estate, a.threshold))
    pages = collections.defaultdict(dict)
    for key, arch in found.items():
        for n, v in pages_of(arch["files"]).items():
            pages[n][arch["folder"]] = v + (exemptions(arch["files"]),)
    shared = {n: v for n, v in pages.items() if len(v) >= a.threshold}
    # The report must subtract exemptions or its headline is a lie. The first
    # version did not, and reported 56 bespoke pages on an afternoon when six
    # of them had been examined and written off in writing — which is the same
    # fault as a check that cannot find its subject, pointing the other way.
    rows = []
    for n, v in shared.items():
        bes = [arch for arch, (_, k, ex) in v.items() if not k and n not in ex]
        exe = [arch for arch, (_, k, ex) in v.items() if not k and n in ex]
        rows.append((len(bes), len(v), n, sum(l for l, _, _ in v.values()), bes, exe))
    rows.sort(reverse=True)
    print("%-18s %8s %6s %8s %7s %8s   still bespoke"
          % ("page", "archives", "kit", "bespoke", "exempt", "lines"))
    for bes, tot, n, L, who, exe in rows:
        if bes or exe:
            print("%-18s %8d %6d %8d %7d %8d   %s"
                  % (n, tot, tot - bes - len(exe), bes, len(exe), L, ", ".join(sorted(who)) or "—"))
    print("\n%d shared page(s) carried by %d+ of %d family archives; %d archive-pages still bespoke, "
          "%d exempt in writing." % (len(rows), a.threshold, len(found),
                                     sum(r[0] for r in rows), sum(len(r[5]) for r in rows)))
    return 0


def write_list(a, own, estate, hosts, path):
    def refuse(why):
        print("  FAIL  pages      list NOT written: %s" % why)
        return 1
    if a.max_bespoke is None:
        return refuse("--write-list needs --max-bespoke N, the floor the build uses, "
                      "to say whether committing the list would fail it")
    if not own.key:
        return refuse(own.why)
    found, left = family(estate, hosts, own)
    if _unread.files():
        return refuse("part of the estate could not be read")
    if len(found) + 1 < a.threshold:
        return refuse("%d family archive(s) found in %s counting this one, and a page is shared at %d"
                      % (len(found) + 1, estate, a.threshold))
    absent = sorted(set(hosts.values()) - set(found) - {own.key})
    if absent and not a.allow_partial:
        return refuse("not in %s: %s. A list taken without them checks less; --allow-partial takes it anyway"
                      % (estate, ", ".join(absent)))
    pages = shared_among(found, a.threshold)
    if not pages:
        return refuse("no page name is shared among the archives found")
    mine_pages = pages_of(own.files)
    shared, mine, exempt = judge(mine_pages, exemptions(own.files), pages, a.threshold)
    if not a.quiet:
        for name, why in left:
            if why != "this archive":
                print("        left out — %s: %s" % (name, why))
        for key, arch in sorted(found.items()):
            print("        compared — %s (%s), read at %s" % (key, arch["folder"], arch["source"]))
        for n, carried in mine:
            print("        drawn by hand here, and %d archive(s) share the page — %s" % (carried, n))
    if len(mine) > a.max_bespoke and not a.allow_over_floor:
        return refuse("this archive draws %d shared page(s) by hand against a floor of %d, so committing "
                      "the list would fail its next deploy. Bring the pages down first, or take the "
                      "owner's decision and pass --allow-over-floor" % (len(mine), a.max_bespoke))
    before = None
    if os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as fh:
                before = set(json.load(fh).get("pages") or {})
        except (OSError, ValueError, AttributeError, TypeError):
            pass
    data = {
        "note": "Page names the OTHER family archives carry, read by the kit's checkpages.py. Not typed: "
                "refresh on purpose with `checkpages.py --write-list` and commit the change.",
        "version": LIST_VERSION,
        "archive": own.key,
        "threshold": a.threshold,
        "taken": datetime.date.today().isoformat(),
        "compared": {k: found[k]["source"] for k in sorted(found)},
        "pages": pages,
    }
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    if before is not None:
        for n in sorted(set(pages) - before):
            print("        new in the list — %s" % n)
        for n in sorted(before - set(pages)):
            print("        gone from the list — %s" % n)
    print("  ok    pages      wrote %s: %d name(s) from %d other archive(s); here %d shared page(s) drawn "
          "by hand (floor %d), %d exempt" % (path, len(pages), len(found), len(mine), a.max_bespoke, len(exempt)))
    if len(mine) > a.max_bespoke:
        print("  ..    pages      OVER THE FLOOR: the build will FAIL on this list until the count is %d or less"
              % a.max_bespoke)
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=".", help="the archive's site directory (or its repository root)")
    ap.add_argument("--estate", default=None,
                    help="the directory holding every archive; default is the main checkout's parent")
    ap.add_argument("--threshold", type=int, default=3,
                    help="how many archives make a page a shared idea (default 3)")
    ap.add_argument("--max-bespoke", type=int, default=None)
    ap.add_argument("--list", default=None, help="the committed list; default <site>/" + LIST_NAME)
    ap.add_argument("--write-list", action="store_true", help="take a new list from the estate")
    ap.add_argument("--allow-over-floor", action="store_true",
                    help="with --write-list: write it even though the build will then fail")
    ap.add_argument("--allow-partial", action="store_true",
                    help="with --write-list: write it with some family archives missing from the estate")
    ap.add_argument("--archives", default=ARCHIVES, help="the list of family archives (kit/data/archives.json)")
    ap.add_argument("--report", action="store_true", help="the whole estate, ranked")
    ap.add_argument("--quiet", action="store_true")
    ap.add_argument("--require", action="store_true",
                    help="a 'not run' result is a failure, not a pass")
    a = ap.parse_args()
    if a.threshold < 2:
        ap.error("--threshold must be at least 2: one archive cannot share a page")

    try:
        hosts = family_hosts(a.archives)
    except (OSError, ValueError, AttributeError) as e:
        print("  FAIL  pages      the list of family archives cannot be read: %s — %s" % (a.archives, e))
        return 1
    own = Own(a.root, hosts)

    if a.report:
        return report(a, estate_of(a.estate, a.root, own, a.quiet), hosts)

    path = a.list or (os.path.join(own.site, LIST_NAME) if own.site else None)
    if a.write_list:
        if not own.site:
            print("  FAIL  pages      list NOT written: %s" % own.why)
            return 1
        return write_list(a, own, estate_of(a.estate, a.root, own, a.quiet), hosts, path)

    if a.list and not os.path.isfile(a.list):
        print("  FAIL  pages      no list at %s" % a.list)
        return 1
    if not own.site:
        return not_run(a, own.why)

    if os.path.exists(path):
        data, problem = load_list(path, own, a.threshold)
        if problem:
            print("  FAIL  pages      %s is no use: %s" % (os.path.basename(path), problem))
            return 1
        mine_pages = pages_of(own.files)
        if not mine_pages:
            print("  FAIL  pages      no page found under %s/src/pages to hold to the list" % own.site)
            return 1
        against = "list of %s, %d other archives" % (data.get("taken", "unknown date"), len(data["compared"]))
        return verdict(a, *(judge(mine_pages, exemptions(own.files), data["pages"], a.threshold) + (against,)))

    if not own.key:
        return not_run(a, own.why)
    estate = estate_of(a.estate, a.root, own, a.quiet)
    found, left = family(estate, hosts, own)
    if not a.quiet:
        for name, why in left:
            if why != "this archive":
                print("        left out — %s: %s" % (name, why))
    if len(found) + 1 < a.threshold:
        return not_run(a, "%d family archive(s) found in %s counting this one, and a page is shared at %d. "
                          "Comparing pages needs the other archives, or a committed %s"
                          % (len(found) + 1, estate, a.threshold, LIST_NAME))
    mine_pages = pages_of(own.files)
    if not mine_pages:
        return not_run(a, "no page found under %s/src/pages to compare" % own.site)
    against = "estate on disk, %d other archives as committed" % len(found)
    return verdict(a, *(judge(mine_pages, exemptions(own.files),
                              shared_among(found, a.threshold), a.threshold) + (against,)))


if __name__ == "__main__":

    # COULD-NOT-LOOK IS NOT NOTHING-WRONG, and it belongs at the exit rather than
    # at each `return 0` inside main(). If this gate passed but could not read
    # part of its subject, it has no honest verdict to give and gives none.
    sys.exit(main() or _unread.refuse("pages"))
