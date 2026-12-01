# The page check (`checkpages.py`)

A page name carried by three or more family archives is a shared idea. The check counts the ones an archive still
draws by hand and holds that count to `--max-bespoke N`. What "drawn by hand", exemptions and the ratchet mean is in
the tool's header. This page says where the comparison comes from, and what an archive does to adopt the list.

## What changes on a repin, with nothing else done

| before | now |
|---|---|
| an archive was a folder name, so worktrees of one repository counted as separate archives | a family archive is a site whose `astro.config` `site:` address is under `archives` in `kit/data/archives.json` |
| from a worktree, `--estate ../..` compared copies of itself; from a worktree root it passed without its own pages | an estate inside the repository means the main checkout's parent; this archive's pages are read from `--root` (site or repository root); other checkouts of it are skipped |
| one sibling printed `ok` | fewer than `--threshold` family archives, or an archive that cannot be identified, is `not run` (a failure with `--require`) |
| siblings were read from their working trees | siblings are read as committed (`origin/main` as last fetched, then `main`, then `HEAD`); nothing is fetched |
| Record Atlas and Our Family counted | they are left out, and named in the output |
| CI printed `not run` | **still `not run`** until the archive commits a list |

No deploy starts failing because of a repin: without a list, CI behaves as before.

## Adopting the list, one archive at a time

With `site/shared-page-names.json` committed, the check reads this repository only. The main checkout, a worktree, a
scratch copy and CI give one answer, **so the floor is now enforced on deploy**. That is why it is a separate step.

1. **Repin** the kit to a commit that has this page, and reinstall:
   `rm -rf node_modules/@daviddef/archive-kit && npm install`. An older pin brings every kit change since it.
2. **Update the checkouts**: this one on an up-to-date `main` (its own pages are read from disk), and `git fetch` in
   the other archives (theirs are read from `origin/main`).
3. **Take the list**, from `site/`, with the floor your `check:pages` script uses:

       python3 node_modules/@daviddef/archive-kit/kit/tools/checkpages.py --root . --estate ../.. --max-bespoke N --write-list

   It writes nothing if the archive is over `N`, or if a family archive in `archives.json` is not in the estate.
4. **If it is over the floor**, that is the owner's decision. Bring the pages onto the kit, or exempt them in
   `.harmonise-exempt` with a reason, then run step 3 again. `--allow-over-floor` writes the list anyway, and **every
   build and deploy then fails** until the count is at the floor.
5. **Commit** `site/shared-page-names.json`. `package.json` needs no change (`--estate` is ignored when the list is
   there).
6. **Check CI runs it.** An archive whose workflow runs `npm run build` already does. Luwinski's runs `astro build`
   and chosen steps, so it needs a `check:pages` step added or the floor is still not enforced there.

Where each stood on 1 December 2026, each archive's committed `main` against the others':

| archive | floor | drawn by hand | the list can be taken today | which pages |
|---|---|---|---|---|
| Blazevic | 2 | 1 | yes | `name` |
| Booyzen | 0 | 4 | no | `research/index`, `research/sources-and-method/index`, `research/to-do/index`, `who/[slug]` |
| D'Arcy | 4 | 7 | no | `australia`, `documents`, `gallery`, `name`, the three `research` pages |
| Defranceski | 0 | 2 | no | `research/sources-and-method/index`, `research/to-do/index` |
| Falco | 4 | 5 | no | `graves`, `households`, the three `research` pages |
| Lerena | 1 | 2 | no | `research/sources-and-method/index`, `research/to-do/index` |
| Luwinski | 1 | 2 | no | `research/sources-and-method/index`, `research/to-do/index` (and see step 6) |
| Mazza | 0 | 4 | no | `research/index`, `research/sources-and-method/index`, `research/to-do/index`, `who/[slug]` |

These move as the archives change; `--report` prints the whole estate.

## Refreshing

The list does not follow the estate by itself. A page that has newly become shared is not counted until the list is
taken again: run step 3 on purpose and read the `new in the list` / `gone from the list` lines before committing. A
refresh that would put the archive over its floor is refused in the same way as the first one.

The list holds, for each page name, which **other** archives carry it (names carried by at least `threshold - 1`), so
adding a page here that two others already have fails the build that adds it. It is made, never typed. A list that is
unreadable, empty, another archive's, or taken at another threshold fails the build.

It is not the kit's root `shared-pages.json`, which is the register of pages given a shared shape (`readacross.py`).

Tests: `python3 kit/tools/checkpages_selftest.py`.
