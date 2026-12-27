# What's new, the numbers and the search box

Three things every archive's header and one page carry, built once here (first in the Defranceschi archive, 11 November 2026):

| piece | file | what it is |
|---|---|---|
| the ribbon | `components/PulseRibbon.astro` | round buttons in the top nav: a sparkle to `/whats-new/`, a chart that opens a panel (the four newest cards and the archive in numbers), a magnifier that opens the search box |
| the phone's button | `components/PulsePhone.astro` | the same sparkle to `/whats-new/`, placed by the layout OUTSIDE the top nav, just before the Menu button, and shown only below 1181px where the nav is hidden (10 Dec 2026: a phone had no way to `/whats-new/` except the drawer, far down under Research). One line in `Base.astro`: `<PulsePhone />` between the brand link and `<button class="burger">`. |
| a day's rows | `components/WhatsNewDay.astro` | one day of `/whats-new/`, laid out as Record Atlas lays out a research day: the day's searches grouped by provider (the text of `src` before its first dash, comma or colon), each group with its tally, rows of source name (a link to the row's own `url`/`href`/first of `urls` when it is an http(s) address, else to the archive's page that tells it, else to the log), place, ✅/❌ pill and pages; first ten rows shown, the rest under «Show the other N» |
| the search box | `components/SearchPop.astro` | the instant pop-up over the page: results as you type from `/searchindex.json`, arrow keys, Enter, Esc, `/` or Cmd/Ctrl+K from anywhere, «Open the whole list» to `/search/` |
| the page | `components/WhatsNew.astro` | the body of `/whats-new/`: a tally for a chosen period (last 7 days, last 30 days, everything; the page opens on the shortest that holds anything, counted from the reader's date) with filter badges that count that period, one card of whole-archive numbers (it has no seven-day sentence: «Last 7 days», counted from the reader's date, is the one seven-day figure on the page), a timeline (a full-width day header with the date and a count, a card per change beneath it; see «Layout» below) |
| the logic | `lib/pulse.js` | `buildPulse()`: the log and the corrections list in, days and cards and counts out; pure functions |

Nothing is written by hand. The pulse is computed **at build time** from the archive's own search log (`searched.json`), corrections list and work list, so there is no generated file to go stale. A row of the log with a date and an outcome becomes a line; the day's searches fold into one «Research» card that opens onto its rows; each correction is a card of its own.

## Wiring it into an archive (four small files)

1. **`src/lib/pulse.js`** (the adapter, the only archive-specific code):

```js
import { buildPulse } from "@daviddef/archive-kit/lib/pulse.js";
import searched from "../data/searched.json";
import corrections from "../data/corrections.json";
import worklist from "../data/worklist.json";
import people from "../data/people.json";
export const pulse = buildPulse({
  searched, corrections, worklist,
  counts: { people: people.length, sources: 0 },     // the two numbers no log holds
  // fields: { when: ["date"], what: ["scope"] },     // only if this archive names a column differently (see FIELDS in lib/pulse.js)
  // outcomeMap: { done: "found" },                    // only for an outcome word the kit does not know
});
```

2. **`src/pages/whats-new.astro`**: the archive's layout around the kit body:

```astro
---
import Base from "../layouts/Base.astro";
import WhatsNew from "@daviddef/archive-kit/components/WhatsNew.astro";
import { pulse } from "../lib/pulse.js";
---
<Base title="What's new" eyebrow="Fresh from the workbench" dek="…" noautolink>
  <WhatsNew pulse={pulse} tries="a place, a name" />
</Base>
```

3. **`Base.astro`**: `<PulseRibbon pulse={pulse} />` inside the top nav (replacing the old «Search» pill, class `findbtn`), `<SearchPop tries={["a name", "a place", "a year"]} />` once after the header, `data-search-open` on the drawer's Search link, and «What's new» in the menu. If the layout has its own «/» shortcut it must step aside when `#sdlg` exists.
4. **`book.json`**: `/whats-new/` under `outside`, or as a chapter (`checkbook` refuses an unplaced page).

The page is a **template use, not a bespoke page** (`checkpages --max-bespoke 0` counts a page that carries its own markup). Put `noautolink` on the layout call: the cards quote the log's own text and a name inside it must not be linked by the build.

## Layout (27 December 2026: denser, one toolbar, no gutters)

David: "all What's new pages waste a lot of indentation real estate". The markup keeps every class the scripts use (`wn-day` with `id="d{key}"` and `data-date`, `wn-item` with `data-type` and `data-q`, `wn-row` with `data-q` and `data-o`, `wn-ax` with `data-key`, `data-state` and `hidden`, `wn-chip` with `data-k`, `wn-per`, `wn-periods`, `#wn-q`, `#wn-total`, `#wn-span`, `#wn-count`, `#wn-asof`, `.wn-atl`); what changed is where they sit:

* **One sticky toolbar** (`.wn-tally`, `position:sticky` under the site header): the period toggle, the type/outcome chips and the word box. A phone gets two rows (the word box; then period and chips in ONE row that scrolls sideways inside its own `overflow-x:auto` box, with a fade at the right edge); the page itself never scrolls sideways. The header's real height is read at run time into `--wn-top` (0 where a layout's header scrolls away) and the toolbar's into `--wn-bar`, so a link to a day (`#d2026-12-26`) stops below both (`scroll-margin-top` on `.wn-day`). z-index 10, under every archive's header (20 or 60).
* **The count** («147 entries in the last 7 days», `#wn-total`, `#wn-span`) and the filter status (`#wn-count`) sit on one line under the toolbar (`.wn-meta`); **the archive in numbers** is a slim strip (`.wn-sum`, its heading `.wn-sh`; one line, scrolls sideways on a phone). The «Record Atlas status as of…» line is unchanged.
* **A day is a header, not a gutter** (`.wn-dh`: the date in the serif, «9 corrections · 138 searches» in `.wn-dc`, a hairline), cards beneath at the full width. **The label is a chip in the card's head** (`.wn-chip2`, inside the summary for a research card, before the headline for a correction) and a 3px edge repeats the type (green research, ochre correction); there is no label column. A correction's «About …» people sit on a line beneath the headline at every width.
* **A research row** is a grid: the source and place, then the muted sentence (`.wn-rt`, with the pages `.wn-rn` after the place; the story link `.wn-told` and the sentence `.wn-rm` run on as one paragraph `.wn-rl`), the result pill and the Atlas pill together on the right (`.wn-st`; under the text on a phone), and **one chip line** (`.wn-rx`): the first page the row updated, then the people it was found for, three chips at most, the rest under «and N more» (`.wn-am`, the same disclosure as before). `.wn-ax` is `display:contents` inside `.wn-st`, so `receipts.client.js` rebuilds it as before.
* **The page head** the archive's layout draws (`.pagehead`: kicker, H1, dek) is tightened on this page only, with `.pagehead:has(~ .wn-tally)`; the words are the archive's own. A layout whose head is a bare `h1`, `.sub` and `.lede` in the wrapper (Luwinski) gets the same treatment through `.wrap > h1:has(~ .wn-tally)` and friends.
* Two traps met on the way: `lib/scale.css` sets `.dek`, `.lead` and a classless `h2` by selectors that outrank a plain class (`main:not(#st-own) …`), so the compact head and the strip's heading use `:not(#wn-own)` and a class; and a CSS grid track of `auto` let one long unbreakable chip push the whole page 200px wider than a phone when a day was opened (`grid-template-columns:minmax(0,1fr)` on `.wn-items` and `min-width:0` on the cards fix it).

## Phone and tablet (28 December 2026)

Found when the denser page went to all eight archives, and fixed here (`kit/tools/whatsnew_logic.mjs` holds each fix in `npm test`; the page was measured in a browser at 375, 768 and 1280, light and dark):

* **The numbers strip wraps at every width.** At 768px six figures are about 600px of content in a 513px box, and the strip, which scrolled sideways, hid the last one. It now wraps (and stays one row where it fits); each figure is one unit.
* **The figures agree with their number** ("1 book walked", "1 search", "1 person"; `tiles()` in `lib/pulse.js`, also used by the ribbon's panel).
* **A link to `#numbers` (or any id below the toolbar) stops below the header and the toolbar.** `.wn-tally ~ [id]` and `.wn-tally ~ * [id]` carry `scroll-margin-top: calc(var(--wn-top) + var(--wn-tally-h) + 8px)`. The script measures the toolbar into `--wn-tally-h` (as it already did into `--wn-bar`, which is kept) on load and on resize; until then the fallback is 96px.
* **The phone toolbar** is two lines and about 70px (it was 88): the period and the word box on the first, the chips on the second, which scrolls sideways under a fade at its right edge so the next chip peeks out (the period buttons used to share that strip, so only ALL showed). «Last» is dropped from the period buttons on a phone ("7 days", "30 days", "Everything") and stays in the button's name for a screen reader. `data-k`, `data-days`, `data-key`, `data-state` and `.wn-ax` are unchanged.
* **A correction's «About …» line names at most 8 people** and folds the rest under «and N more» (`.wn-abm`, a `<details>`; every link stays in the page). One Lerena day named about 60.

## Under each row: the Atlas and the pages updated (optional, 12 November 2026)

An archive can show, under each search row, whether the Record Atlas has it and which of its own pages the finding went into, with a gate that new found rows name one:
**[whats-new-receipts.md](whats-new-receipts.md)** (`lib/receipts.js`, `tools/check_row_pages.py`). An archive that does not wire it renders exactly as above.

## What it reads, and what it leaves out

`rowsOf()` takes the log as an array, as `{rows}` or as `{searched}`, and skips a row with `_note`. A row becomes a line only if its **date is a day the work was done**: `2026-11-11`, `11 Nov 2026`, `5 October 2026`, `Sept 2026` (a month alone shows no day). A bare record year (`1814`) or a sentence is not a date and the row stays on the archive's own log page, counted in the footer of `/whats-new/` («N of M log rows carry a date this page can read»). A date more than **one day after the build's UTC day** is a typo and is left out; a date **one day ahead is kept**. A researcher writes the day's date as their own local day, and in Australia (UTC+10/11) that is already tomorrow in UTC for up to about eleven hours, so without the day of grace every row dated «today» was hidden from `/whats-new/` until the first build after 00:00 UTC (Falco's two 13 Nov rows were hidden this way on 12 Nov, 22:11 UTC). One day covers every time zone up to UTC+14; two days ahead is still a typo. The same rule applies to the corrections' dates. `latest` (the header's «to 13 Nov 2026», the panel's «What's new to …») is the **newest work date in the log**, so on such a build it can be the day after the build date; `pulse.week` counts the seven days ending on that same `latest`, so a row dated a day ahead is the newest day and is in the week (the oldest day of the seven drops out a day sooner than it would otherwise); no page or panel prints it, because «Last 7 days» counts from the reader's date. `buildPulse({ today })` overrides the build day (the tests use it); the tolerance is `dayAfter(today)` in `lib/pulse.js`. **An outcome word the kit does not know is left out, not guessed** (`outcomeMap` adds one); `OUTCOME` in `lib/pulse.js` holds the dozen words the eight archives have used for yield / nothing / partial / blocked. Counts that are zero are not shown.

It prints only what the archive's own log and corrections pages already print, clipped. It counts people, never names one, and adds nothing about a living person that those pages do not hold; the archive's own living-people gates (`checkliving`, the archive's own prose rules) still run over the built page.

## The gates

* `node kit/tools/pulse_logic.mjs` (in `npm test`): the library against cases written from the eight archives' real shapes, and planted faults (a date more than a day ahead, a bare year taken as a date, a `_note` row taken as a search, zero counts shown) each shown to fail the case it guards.
* `python3 kit/tools/checkpulse.py --dist dist` (add `check:pulse` to the archive's build, after `astro build`): `/whats-new/` is built with a timeline; the «N searches» and «N corrected» badges equal the rows and cards drawn; every card links to a built page; the home page and `/whats-new/` each have exactly one ribbon, one search box (`#sdlg`), a link to `/whats-new/`, a `data-search-open` button, and no old `findbtn` pill. `--selftest` plants each fault in a tiny site.

## Per-archive notes (how each archive's log reads today)

* **Lerena, Luwinski, Booyzen**: ISO dates, `yield`/`nothing`/`blocked`; Lerena's `searched.json` starts with a `_note` row; Lerena's corrections carry `date`/`what_was_said`.
* **Defranceschi, Blažević, D'Arcy**: `11 Nov 2026` or long month names; Blažević's corrections have no date (they stay on the corrections page; no correction cards).
* **Mazza**: `status` (done, found, part, outstanding) where others have `outcome`; `outcomeMap: { done: "found", part: "partial" }` after checking what `done` means in its log.
* **Falco**: `when` is the year of the record, not the day of the work, so almost nothing is dated; give it a work date first or leave the page to the corrections cards.
* **Booyzen**: `searched.json` is `{sets, searched}`; `rowsOf` reads `searched`.
