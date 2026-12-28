# The Archive Kit

The pieces that are identical in all seven family archives, kept in one place
so they cannot quietly drift apart.

    The Defranceschi · The Falco · The Blažević · The Booyzen
    The Lerena · The D'Arcy · The Mazza

## What is in here

| File | Lands at | What it is |
|---|---|---|
| `kit/components/Evidence.astro` | `site/src/components/` | The five-word evidence ladder: documented, probable, inferred, family, disputed. Every older label each archive used is folded in as an alias, so nothing breaks. |
| `kit/components/SiblingArchives.astro` | `site/src/components/` | The ring, as one line of small cards — every archive except the one you are standing in (worked out from `BASE_URL`), then Our Family, the Record Atlas and defranceski.com. Carries its own CSS. |
| `kit/components/Privacy.astro` | `site/src/components/` | The privacy page every archive carries at `/privacy/`: the GoatCounter count, Google Fonts, and on the map pages Leaflet from cdnjs and the Esri and OpenTopoMap tiles; no account, form or advertising. Nothing is written by an archive; its GoatCounter site is read from `archives.json`. Keep it true when an archive starts loading something new. |
| `kit/tools/sourcelink.py` | run from `node_modules` after `autolink.py` | **Source links**: links the record numbers, volumes, films and titles a built page names to an address the archive already holds, and says on each whether it is the record, the volume, the collection or a search. Per-archive rules in `site/src/data/source-links.json`; `kit/docs/source-links.md`. Also links the rows in `/whats-new/`'s older-day files. |
| `kit/tools/typeset.py` | run from `node_modules`, last in the build chain, after every check | **Typesetting** of person and place pages: cuts a note longer than 600 characters into paragraphs between sentences, spaces bold labels and sections, sets runs of capitals smaller, shortens printed web addresses, gives small print a 12px floor and record tables their full width. No word is changed: a page whose words would differ is left as built. |
| `kit/tools/checkpages.py` | run from `node_modules` | **The page check**: the shared pages an archive still draws by hand, against a floor. Against the estate on disk, or, once an archive commits `site/shared-page-names.json`, against that list everywhere, CI included. How to adopt it: **[kit/docs/page-check.md](kit/docs/page-check.md)**; self-test `checkpages_selftest.py`. |
| `kit/data/archives.json` | `site/src/data/` | The eight archives: name, `short` (the surname alone), address, accent light and dark, where, one line, surnames; the children's site (`children`) and the other sites the ring links to (`links`). The single source of truth for the ring. |
| `kit/tools/sitemap.py` | `tools/` | Writes `sitemap.xml` from the built HTML, skipping anything that noindexes itself — so living people's pages can never be handed to a search engine by accident. |
| `kit/tools/living_rule.py`, `kit/lib/person.js` | `node_modules` (imported) | The one definition of who is living, in Python and its JavaScript twin, held to one list of cases (`kit/data/living-rule-cases.json`). The line is `cutoff_year()` = this year minus 80; a public-source citation or a bare death flag never frees anyone born on or after it. See **[kit/docs/living.md](kit/docs/living.md)**. |
| `kit/tools/checkliving.py`, `kit/tools/livingyears.py` | `tools/` | The living gates. `checkliving.py` guards the dates the data attaches to living people; `--years` adds the **printed-year gate**: no built page or data file may print a year or date on or after the line for a person with no death. |
| `kit/lib/pulse.js`, `kit/components/PulseRibbon.astro`, `SearchPop.astro`, `WhatsNew.astro` | `node_modules` (imported) | **What's new, the numbers and the search box**: the header ribbon (sparkle, chart, magnifier), the instant search pop-up and `/whats-new/`, computed at build time from the archive's own logs. See **[kit/docs/whats-new.md](kit/docs/whats-new.md)**; gates `kit/tools/pulse_logic.mjs` and `checkpulse.py`; `kit/tools/wnolder.py` reads the ids and files of its older days for any checker. |
| `kit/lib/receipts.js`, `kit/lib/receipts.client.js`, `kit/tools/check_row_pages.py` | `node_modules` (imported) | **What's new: in the Atlas, and the pages updated** (optional, off until an archive wires it): under each search row, whether the Record Atlas has it (In the Atlas / Sent, going live / Not sent yet / Nothing to send) and which of the archive's own pages the finding went into; a view-time refresh; a gate that new found rows name a built page or say `logOnly`. See **[kit/docs/whats-new-receipts.md](kit/docs/whats-new-receipts.md)**; tests `kit/tools/receipts_logic.mjs`, `check_row_pages_selftest.py`. |

| `kit/components/Snapshots.astro`, `Snapshot.astro`, `kit/lib/snapshots.js`, `kit/tools/snapshots.py` | `node_modules` (imported) | **Snapshots** (`/snapshots/`): the record page behind each reading, grouped by book, the same on every archive; the builder refuses a missing image, an unexplained one, or anyone marked living. See **[kit/docs/snapshots.md](kit/docs/snapshots.md)**. |
| `kit/styles/measure.css` | `node_modules` (imported in the layout) | **One text width**: running text fills the page frame, level with the header, whatever an older rule in the archive caps it at. One import beside `print.css`; tables, cards, maps and `.scroll` blocks are untouched. `--st-measure` sets a cap if an archive ever wants one. |

CSS is **not** copied. Each archive's stylesheet is its own; the kit only
checks that the blocks it needs are present (`.ev-documented`, `.ladder`,
`.ring`, `--ev-inferred`) and says so when one is missing. (The ring now carries its own CSS in the component; the older `.ring` block in an archive's styles.css does nothing and may be deleted, but `sync.py` still looks for the marker, so remove it from `CSS_MARKERS` in the same step.)

## The work list

Eight archives keep one list in one shape — what is being **done**, as opposed
to what is known. The convention, the two gates, and the reconciliation step
that sessions keep skipping: **[kit/docs/work-list.md](kit/docs/work-list.md)**.

## The lines page

Every archive's lines of descent are one drawing, `BranchRivers`, fed by one `lines.json`: a status for every lane, the
people on it, and counted, noted pens for the people who are on none. The contract, the words the reader sees, and the
gate (`kit/tools/checklines.py`, with the `package.json` line to wire it): **[kit/docs/lines.md](kit/docs/lines.md)**.

## A build leaves git clean

`kit/tools/cleantree.py` runs after `npm run build` and fails when the build rewrote a file git tracks (read only; `--allow
GLOB` for the exception, `--root`). What it reports, what it never touches, and how to wire it:
**[kit/docs/cleantree.md](kit/docs/cleantree.md)**.

## Using it

    python3 sync.py --check     # say what has drifted, change nothing
    python3 sync.py             # copy the kit out to all seven

## The search contract

Every archive builds its own index — only an archive knows its own data
shapes — but all seven emit the same rows, because one component reads them
all:

| field | meaning |
|---|---|
| `k` | kind — the group a hit belongs in: Person, Place, Record, Page… |
| `t` | title, what to show |
| `s` | subtitle: dates, a place, a reference. May be empty |
| `h` | href, site-relative, beginning with `/` |
| `q` | haystack: title + subtitle + body, lowercased and accent-folded |

A generator that emits anything else should normalise on the way out rather
than at read time, so the fix cannot drift back. Four of the seven already
emitted this; the other three now convert in their own build scripts.

## Why it was a copier, and is not any more

It started as a copier, on the argument that one bad publish should not be able
to reach seven live sites in the same minute. That argument has not gone away.

What changed the balance is that the copies began to matter. The evidence
ladder, the ring of sibling links and the search contract are things that have
to *agree* across archives to mean anything at all — a ladder that says
something different on the Falco site than on the Booyzen one is worse than no
ladder. Agreement by convention lasts until somebody edits one copy.

So the components are installed now, and the risk is real: `npm install`
reaching GitHub is a dependency all seven builds share. The mitigation is that
the kit is small, has no dependencies of its own, and is pinned by
`package-lock.json` in each site — a bad publish does not reach a site until
that site reinstalls.

## What belongs in here next

Two build guards that already exist in one archive each and should exist in
all seven:

- **`check_release.py`** (Falco) — fails the build if any living person carries
  a date or is left indexable. The privacy rule enforced by machine rather than
  by memory.
- **`regen.py --check`** (Blažević) — hashes every derived data file and fails
  the build if one has drifted from the tool that makes it. It caught a real
  inconsistency within minutes of one being introduced.

Neither is copied yet because each is written against its own archive's data
shapes. Generalising them is the next piece of work.
