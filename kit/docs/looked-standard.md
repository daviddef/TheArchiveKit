# «Where we have looked»: the standard for every archive

The `#looked` section (PERSON-PAGE-SPEC.md 2a, the fifth shared section) says what has been searched for a person's surname at their places and what each search gave back, and which volumes the Record Atlas lists there that nobody has opened for the name. This page is how an archive gets it, and what keeps it right. Written 26 December 2026, after the first five ports (Blažević, Defranceschi, Mazza, Falco, Lerena) met the same traps one by one.

## The parts, and who owns them

| part | where | owner |
|---|---|---|
| builder | `kit/tools/build_looked.py` | the Kit |
| lookup (person to rows) | `kit/lib/lookedfor.js` | the Kit |
| drawing | `kit/components/PersonLooked.astro` | the Kit |
| adapter | `tools/looked_adapter.py` (Defranceschi: `scripts/`) | the archive |
| output | `site/src/data/looked.json`, committed | the archive, rebuilt by hand |
| page wiring | the person page: three lines, below | the archive |

The Kit knows no archive's field names. The adapter is the only archive-specific code: it says where the register, the people, the living names and the Atlas place data are, and maps the archive's outcome words to the five the section draws (`yield nothing partial blocked pending`). Start from `kit/docs/looked_adapter.example.py` (Blažević's) or from the nearest live adapter: Mazza's for a register whose tags are surnames only, Defranceschi's for one that keeps its people in a roster.

## Rebuild checklist (every time, in this order)

1. **The living list first.** The archive's private living list is a file the archive's own build can rewrite SHORTER (Falco 146 names to 102, Mazza 290 to 251, 26 Dec 2026), and a `looked.json` built from a shorter list refuses fewer rows without a word. Compare its count with the one in the archive's main clone and restore the full one. The builder now stamps the count (`living.names`) and **stops a rebuild from fewer names**; `--allow-shorter-living` is for a list that really shrank, never to get past the message.
2. `python3 <kit>/tools/build_looked.py --root . --adapter tools/looked_adapter.py` (needs the Record Atlas checkout; it is read, never written).
3. Check the output: no living name in it, no living person's page carries the section (the page shows it in story mode only, and a living page is never story mode), and `python3 <kit>/tools/build_looked.py --lint ...` prints `ok`.
4. Commit `looked.json`. It is a snapshot: a register row newer than its `built` date is simply not in it yet. That is stale, not wrong.

## What the gates do

- `--lint` reads the OUTPUT only: the keys are there, every outcome is one the section draws (an adapter that adds its own lists them in `EXTRA_OUTCOMES` and draws them), no row id repeats, every nil row has a verdict for every surname, and no register id has lost its underscore (`anua14439` for `an_ua14439`).
- `--check` does that and also compares the sha256 of every adapter INPUT with the stamp, so it fails when the register changed since the build. Use it in an archive whose register changes rarely. Do NOT use it on Defranceschi's, whose `searched.json` changes every few minutes: use `--lint`.
- Neither can read the private living list in CI (it is not in the repo), so the living-name check is the rebuild's own step 3 and the archive's `check:living` on the built pages.

## Traps the ports met (each cost a re-run)

- **Underscore.** Markdown emphasis stripping took every underscore, so `an_ua14439` was drawn `anua14439` (live on Mazza until 26 Dec). Fixed in the builder; `--lint` now catches it.
- **A date beside the source reads as a birth.** A row's date is the day the archive searched, drawn `(searched 30 Nov 2026)`. Bare, the living-years gate read «…born Kalain 30 Nov 2026» as a birth in 2026.
- **The Kit install is not replaced by `npm install`.** After a pin bump delete `node_modules/@daviddef/archive-kit` and reinstall, then `check:pin` (471 files).
- **The prose checker must be told `looked.json` is generated** (`GENERATED` in the archive's own checker: `scripts/check-prose.py` Defranceschi, `tools/check_prose.py` D'Arcy and Mazza, `tools/check-prose.py` Booyzen and Luwinski, `tools/check_living_prose.py` Falco; Blažević and Lerena have none), or `check:prose` fails.
- **A register's outcome words are the archive's own.** Defranceschi's `done` and `nothing` were fine for the page and failed the research session's vocabulary gate; map only what the word says, and drop what is not a search (a correction, a note row).
- **Place tags.** Where a register tags surnames only (Mazza), the adapter adds a place tag when a place its people records hold appears, as a whole word, in the row's source line. Do not guess a place from a tag that could mean two (`san-jose`).
- **A build rewrites tracked files.** `site/public/searchindex.json` and, in Lerena, five data files: restore them before committing.
- **Run Python as `python3 -I`** from a directory with no stray `.py`: a leftover `/tmp/bisect.py` broke `import bisect` in anything started in `/tmp`.
- **The living check covers every row the page can draw**, including a pending or blocked row shown to anyone at a place (it draws the source text). It does since Kit a2e37d6.

## Page wiring (people or person page)

```astro
import PersonLooked from "@daviddef/archive-kit/components/PersonLooked.astro";
import looked from "../../data/looked.json";
import { makeLookedFor, firstYear as lookedYear, DEFAULT_OUTCOMES } from "@daviddef/archive-kit/lib/lookedfor.js";

const LOOKED = STORYMODE ? makeLookedFor(looked, {
  surnames: (x) => [/* the person's surname */],
  places:   (x) => [/* the places their record names */],
  years:    (x) => [/* birth year, death year or birth + 80 */],
}).lookedFor(person) : null;
…
{LOOKED && <Fragment slot="looked"><PersonLooked rows={LOOKED.rows} places={LOOKED.places} names={LOOKED.names} span={LOOKED.span} outcomes={DEFAULT_OUTCOMES} cap={8} u={u} moreHref="/searched/" moreLabel="the search register" /></Fragment>}
```

## Where each archive stands (26 Dec 2026)

Live: Blažević (the origin), Defranceschi, Mazza, Falco, Lerena. In progress: D'Arcy, Luwinski (neither has a people file, so the adapter builds the people list from what its person pages read). Nothing to show: Booyzen (its register holds no rows). Open choice: Lerena's rows tagged `san-jose`.

Rolling the gate in: add `check:looked` (`--lint`, or `--check` where the register is stable) to each archive's build the next time it re-pins to a Kit with this page.
