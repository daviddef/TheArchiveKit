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

## Version 3 (28 December 2026): nine additions, all optional or additive

`kit/lib/wn.js` holds the pure logic (tested by `kit/tools/wn_logic.mjs`), `kit/lib/wn.client.js` the page script (it moved out of the component; same behaviour plus the new parts), `kit/lib/wn-routes.js` the two route factories. **An archive that adds nothing renders the same rows, filters and receipts hooks as before** (`data-key`, `data-state`, `.wn-ax`, `data-k`, `data-days` are untouched; `kit/tools/wn_compat.py --before OLD_DIST --after NEW_DIST` compares two builds, and its selftest plants each kind of difference; **which period button is pressed is ignored by default**, because since Kit #68 `aria-pressed` follows the period the page opens on at build time where the old page always pressed «Everything», so every archive differs there on purpose: pass `--strict-pressed` to compare it too). What changes with no wiring at all: items 2, 4, 5, 6 and 7 appear (they are built from the rows the page already has), the toolbar gains a «Filters» button only if the log has a source, place or tag facet, and a row with a cropped snapshot shows its thumbnail if the archive passes `snapshots` (item 9).

| # | What | Needs |
|---|------|-------|
| 1 | **Load less up front**: draw the newest period, keep older days in files | two small files (below), `<WhatsNew older />` |
| 2 | **New since your last visit** (`localStorage` only) | nothing |
| 3 | **Corrections as was / now** chips | optional row fields `wasChip`, `nowChip` |
| 4 | **People this period** strip | nothing (living guard: `buildPulse({ living })`) |
| 5 | **Research calendar** (a year strip, one square a day) | nothing |
| 6 | **Pages read** («3 books walked, 1,204 images read») | nothing (reads each row's `pages`) |
| 7 | **Filter by source, place, family tag** | nothing (only the facets the data has) |
| 8 | **Atom feed** | one route file, `<WhatsNew feed="/whats-new.atom" />` |
| 9 | **Thumbnails on finds** | `buildPulse({ snapshots })`, rows with `snap` |

### 1. Load less up front

Wire two things. `site/src/pages/whats-new-older/[chunk].json.js`:

```js
import { olderDaysRoute } from "@daviddef/archive-kit/lib/wn-routes.js";
import WhatsNewDay from "@daviddef/archive-kit/components/WhatsNewDay.astro";
import { pulse } from "../../lib/pulse.js";
export const { getStaticPaths, GET } = olderDaysRoute(pulse, { Day: WhatsNewDay, atlasId: "ARCHIVE" });
```

and `<WhatsNew pulse={pulse} older … />` in the page (`older` = `true`, or the folder `"/whats-new-older/"`). (The component is passed in because a `.js` file in `node_modules` is loaded by Node, which cannot import `.astro`; pass `base` too if the site has a base path.) The page then draws the newest **30 days** (at most about 600 rows) and everything older waits in `/whats-new-older/<newest-day>.json` (`{ v:1, w, key, rows, html }`: the days already drawn by the same component, about 250 rows a file). If the last 30 days are empty the page opens on the most recent period that has entries and says so («Nothing was recorded in the last 30 days. This is the most recent work, up to 18 October 2026»): this is what Luwinski and Blažević now show instead of «Nothing recorded in the last 7 days». An archive whose older part is small (under 80 rows) is drawn whole, as before.

* **The numbers stay true for the whole log.** The chips, the period buttons and the strip are computed at build time from every day (`#wn-data`, a JSON table of one line a day) and read from that table, not from the DOM, so «Everything» says 1,799 before one file is loaded.
* **«Show earlier days»** is a button at the end of the list. On a device with a mouse (`(hover:hover) and (pointer:fine)`) an IntersectionObserver also presses it when it scrolls into view; **on a phone or tablet it never loads on its own**: a swipe to the end of a page must not pull 400 KB over a mobile connection or move what you are reading. (Our call; change `autoLoad` in `wn.client.js` to change it.)
* **The word box and the facets search the older days too**: the first word typed (or facet chosen) loads the remaining files, says «Loading the earlier days so the whole log can be searched…» and then filters everything.
* **A calendar square or a `#d2026-…` link to an older day** loads files back to that day, then scrolls to it.
* **Receipts** work for later fragments: `receipts.client.js` caches the deployed receipts and paints each fragment as it arrives (`wn:days`).
* **No file, no change.** Without `older`, everything stays inline and the newest 25 days open, exactly as before. The script refuses to fetch if the page and the file disagree on version or on whether receipts were wired (`w`), and the page says «Older days could not be loaded» with a link to the log if a file fails.
* `checkpulse.py` verifies every file the page lists: built, JSON, version 1, same `wired` flag, the row count the page claims, and that the whole log adds up to the badge.

### 2. New since your last visit

The script stores `{newest day seen, how many that day held}` under `wn-seen:<path>` in `localStorage` (every access in try/catch; with storage blocked the page renders as before). A new entry is one on a day newer than the stored day (or more entries on that day, shown as a count on the day header). After 6 hours away a visit becomes a «new» visit: entries get a small «new» mark and one line shows «12 new since 21 December», **Jump to the first** and **Mark all as seen**; the line floats at the bottom of the screen (`position:fixed`) so that it pushes nothing down. The first visit shows no marks. Nothing is sent anywhere. Off: `<WhatsNew newSince={false} />`.

### 3. Corrections as «was» / «now»

A correction card shows two short chips, **was: X · now: Y**, before the long sentence, when the row has them. The long fields already exist and differ by archive (Defranceschi `said`/`true`, Falco `was`/`now`, Lerena `what_was_said`/`what_is_true`), so the new chip fields are **`wasChip`** and **`nowChip`** (short plain strings, 70 characters at most; either may be absent). Say both: the tree says X, the register says Y; the chips never imply the tree was silently changed. Without the fields the card is exactly as before.

**Wording rule.** No living person is named or dated in a chip. `buildPulse({ living: { paths, slugs, names, cutoffYear } })` drops a chip that names a withheld person or carries a year on or after the cutoff (1946 in 2026: the living rule), **and its partner with it** (say both or neither: a card never shows only what the register says), and the card then shows the long sentence only (tested in `wn_logic.mjs`). `python3 kit/tools/corr_split.py --corrections site/src/data/corrections.json [--was said --now true] [--living living.json]` **proposes** chips from the common sentence patterns (a quoted claim, «X, not Y», one year against another, a bold opening) and prints them with the rule used and review flags (`living-year`, `living-name`, `maybe-a-name`, `clipped`). It never writes a file (its selftest checks the input is unchanged); a person copies the ones they accept.

### 4. People this period

One fixed-height line under the numbers: «People this period 508 Ann, Bea, Cai…» (the names run on under an ellipsis); it opens to the full list, each name a link to the person page, de-duplicated and newest first, from the `for` links the found rows already carry. It follows the period button (the script rebuilds it from the rows on screen; for «Everything» it uses the whole-log list in `#wn-data`). Living people are never shown: pass `living` to `buildPulse` (the same paths, slugs and names the person pages withhold); a row whose person is withheld stays withheld, in the strip, the feed and the row's own «found for» chip. Without `living`, only what the existing rules already let through is shown. Off: `people={false}`.

### 5. Research calendar

`<details id="wn-cal">`: one square a day for the last 13 to 52 weeks, Monday-first columns, shaded 0 to 4 by the number of searches (a square-root scale so one busy day does not flatten the rest). Built at build time from the dates and counts only, no names. Each square is a link `#d2026-12-12` with the label «12 Dec: 4 searches», at least 24 × 24 px (a tap target), focusable; with no script it is a plain anchor to the day, and a day in a file loads and scrolls to it. Off: `calendar={false}`.

### 6. Pages read

A line in the numbers strip and under each period button: «In this period: 3 books walked, 1,204 images read». The parser (`parsePageRanges` in `wn.js`) reads `1-47, 60-72`, `p. 12`, `images 7–8` and `3, 5, 9`, ignores rows with no usable numbers, **never counts an overlapping range of the same waypoint twice** (it merges ranges per waypoint), and counts `walked:true` rows separately as books walked (distinct waypoints). It uses the strip's pluralisation helper. Free text such as «whole volume» is not guessed.

### 7. Filter by source, place or family tag

A **Filters** button on the toolbar's first line (icon only on a phone) opens a panel below the toolbar (so the toolbar stays 69 px at 375 and at most 83 px at 768 and up) with a dropdown for each facet the data has: **Source** (the provider), **Place**, and **Tag** (the row's `tags`, minus outcome words such as «found»; label with `tagLabel="Family line"`, hide some with `skipTags`). A facet needs at least two values. They combine (AND) with the period, the chips and the word box, the counts update, and the button says «Filters · 2». Off: `facets={false}`.

### 8. A feed

`site/src/pages/whats-new.atom.js`:

```js
import { atomRoute } from "@daviddef/archive-kit/lib/wn-routes.js";
import { pulse } from "../lib/pulse.js";
export const GET = atomRoute(pulse, { title: "ARCHIVE: what's new" });
```

and `<WhatsNew feed="/whats-new.atom" />`. The last 50 entries (title, date, link to the day's anchor, a summary of the text the page shows), built from the same filtered list as the page, so the living guard applies; absolute URLs come from `site` in `astro.config.mjs`, the one `sitemap.py` reads. The page gets a small «Feed» link in its footer and a `<link rel="alternate" type="application/atom+xml">` (put in the head by the script; if the layout has a `head` slot, pass it `<link rel="alternate" … slot="head">` as well, for readers that do not run script). `checkpulse.py` checks the feed is well-formed Atom, at most 50 entries, absolute links.

### 9. Thumbnails on finds

Pass the archive's own snapshot rows (`site/src/data/snapshots.json`) to `buildPulse({ snapshots })`; a found row with `snap: "<snapshot id>"` (or whose `for` people match a snapshot's) shows a 64 × 48 thumbnail (fixed box, `loading="lazy"`, alt «The page behind this reading: …») linking to `/snapshots/#<id>`. It only ever uses the cropped snapshot the archive already publishes (`imageHref` in `lib/snapshots.js`); nothing is fetched, copied or added.

### What the page reserves, and why (layout shift, 28 December 2026)

Measured on the real Defranceschi page (headless Chrome, 4× CPU throttle, median of 5, `PerformanceObserver` `layout-shift`): the page moved 0.04 to 0.25 as it loaded. The causes, found by recording which nodes moved, and what the Kit now does about each:

* **A strip whose height depends on how the web font wraps its text** moved everything below it by a line (24px at 375px). The people strip is now ONE fixed-height line (`height:26px`, names under an ellipsis) that opens to the list; the calendar's summary and the pages-read line are one line each (ellipsis); the figures on a phone sit in two fixed columns, so a font swap cannot change their row count.
* **Something the script changes after load** moved what was already on screen: the Atlas line «checked just now…» grows from one line to two (three on a phone) when the script rewrites it, so it now reserves that height (`min-height` 38px, 57px on a phone) when it is wired; «N new since …» floats over the page; the calendar no longer opens itself on a wide screen (it pushed the days down 220px).
* **The pages-read line sat as a third flex item in the numbers panel** and squeezed the figures into one column at 768px and up (an overprint, not only a shift): the panel wraps and the line takes its own row.
* **The web font itself** (what is left): the archives load EB Garamond and Libre Franklin from Google Fonts with `display=swap`, and the page is first set in Georgia and Arial, which are 15% and 3% different in width, so every wrapped paragraph re-wraps when the font arrives. The Kit does not own that stylesheet (each archive's `public/styles.css` does), so **each archive adds this once, to `public/styles.css`**, which took Defranceschi from 0.11 / 0.02 / 0.19 / 0.01 to 0.012 / 0.003 / 0.002 / 0.003 at 375 / 768 / 820 / 1024px:

```css
@font-face{font-family:"EB Garamond Fallback";src:local("Georgia");size-adjust:86.6%}
@font-face{font-family:"Libre Franklin Fallback";src:local("Arial");size-adjust:102.9%}
:root{--serif:"EB Garamond","EB Garamond Fallback",Georgia,"Times New Roman",serif;--sans:"Libre Franklin","Libre Franklin Fallback","Helvetica Neue",Arial,sans-serif}
```

(The percentages are the measured ratio of the real font's width to the fallback's for a paragraph of the log's own text; IBM Plex Mono is within 0.1% of Courier New and needs nothing. **The snippet above is the first version: the current one, with the line-metric overrides, how every number is worked out, the Falco 90% case and why a `ch` width must be `em`, is in `docs/font-fallback.md`.**) `whatsnew_logic.mjs` holds each reservation in `npm test`.

### Two more causes of layout shift (28 December 2026, second pass)

Found by recording which nodes moved (`LayoutShift.sources`) on the rolled-out archives; both are fixed in `components/WhatsNew.astro`, and `whatsnew_logic.mjs` holds each.

1. **No width in What's new is set in `ch`.** A `ch` is the width of the box's own font's «0», and the page is first set in the fallback and then in the web font: at 19px Georgia's zero scaled by the 86.6% EB Garamond fallback is 10.09px, EB Garamond's is 9.12px, so the footer note («Know something this archive does not?», `max-width:64ch`) was 646px wide until the font arrived and 583px after, its text re-wrapped, and the days above it moved 3px (0.127 at 820px on Blažević). Every cap is now in `em`, worked out from the web fonts' own zeros: `.wn-foot` 64 zeros of EB Garamond (0.48em) = **30.72em**; `.wn-pg` (the page chips, 12px Libre Franklin, zero 0.688em) 30 zeros = **20.64em**, 23 zeros on a phone = **15.82em**. The box is the same width in either font. An archive that sets a local `max-width` in `em` for the note (Blažević did) can delete it; the Kit's stylesheet loads after the archive's and wins at equal specificity anyway.
2. **The period buttons are shown by the script, and used to take no room until then.** On a phone the word box was a full row in the HTML and jumped to beside the buttons when `wn.client.js` showed them (0.012 at 375px). A line above the toolbar sets `html.wn-js` (only when the page has script); with it, `#wn-periods[hidden]` is `display:inline-flex;visibility:hidden`, so the room is there from the first paint, invisible and out of the tab order. With no script the class is never set and the buttons stay out of the layout (no blank gap; the word box has the line). If the buttons are still hidden at `load` (the script failed, or the page has no `#wn-data`) the class is removed again. The pressed button is drawn pressed in the HTML (`aria-pressed` follows the period the page opens on at build time), because the pressed one is bold and so wider, and the box beside it would change width if the script chose another.

### The loader's words stay on the meta line (29 December 2026, third pass)

The `.wn-meta` line («21 entries in the last 30 days» and, to its right, `#wn-count`) was 21px tall, then 41px, then 21px again at 375px: about 0.014 of Falco's 0.017. Found by timing the line's height against the script (a build whose reader's date is later than the build's, so the 30-day window reaches back past the days drawn in the page): while the earlier days load, the script writes «Loading the earlier days (1 of 3)…» into `#wn-count`; at 12.5px that is 194px, the count above is 171px, the line is 339px, so the words wrapped under the count and went away when the files were in. Not a font effect (the HTML's own line is one line in the fallback and in the web font) and not the server-rendered text, so reserving height would only have bought a blank line on every page that does not load.

Fix: while the loader works the script puts `wn-ldg` on `#wn-count` (in `pump` and in the link to a day; `run()` takes it off when it is not loading), and `.wn-count.wn-ldg{flex:1 1 0;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}` keeps the words on the line, cut with an ellipsis on a phone (the full text is still in the element for the screen reader, which reads the live region). A result that stays («Nothing recorded in the last 7 days.» with its «Show everything» button) is never cut: the rule is only on `wn-ldg`. `whatsnew_logic.mjs` holds both halves.

### Follow-ups from the eight-archive rollout (28 December 2026)

Four things the rollout pull requests found. Each is in the Kit; an archive only re-pins (what each archive's checker needs is under 3).

1. **A source name keeps its link in an older-days file.** `kit/tools/sourcelink.py` rewrote only built `.html`, and a row that had moved into `whats-new-older/<day>.json` lost the `src-link` anchor it had on the page (Mazza 5 rows, Lerena 1). It now reads each file the page lists in `#wn-data` (and any `whats-new*older*/*.json` that no page lists), runs the same rules over the file's `html` as if all of it were inside `<main>`, and writes the file back, compact, only when a link was added. No archive file changes: the archives already run the Kit's copy (`python3 node_modules/@daviddef/archive-kit/kit/tools/sourcelink.py --dist dist --root ..`), so re-pinning is the whole fix. If the only rows with a link are in files, the page gets the `<style data-sourcelink>` too. `wn_compat.py --with-older` then finds no difference between a build at the old Kit and one at the new. Tests: `sourcelink_selftest.py` (the JSON path: listed file, unlisted file, a folder that is not the route's, idempotence, `--check` writes nothing, the page's stylesheet).
2. **The word box's placeholder.** On a 375px phone the box shares the first toolbar line with the period buttons and the Filters button and is 37 to 83px wide; «Filter: Alpha, Beta, Gamma» (the archive's `tries`) read «Filter: F». `wn.client.js` now measures the placeholder with the box's own font (a canvas) and sets it to «Filter» when the words do not fit, and back to the words when they do (on load, on resize and when the box changes width, which it does when the period buttons are shown); so a wider phone or a tablet keeps the words and nothing is guessed from a screen width. At 721px and up the box is 240px wide (it was only as wide as its 20 default characters, 148px, which also cut the words at 768) and a long placeholder ends in an ellipsis. The built HTML, `#wn-q`, and the toolbar's height (68.5px at 375, 83px at 768 and up) are unchanged. Below about 360px even «Filter» is cut when the Filters button is there (nothing left to give: the period buttons are fixed). No archive change.
3. **A link to a day that lives in a file is not a broken link.** A calendar square, a `#d2026-…` link in the feed or a ribbon link points at an id that is in `whats-new-older/<day>.json`, not in the page's HTML, so a checker that asks the page's HTML «is there an `id="d2026-10-01"`?» reports «no such id». One reader for every tool: **`kit/tools/wnolder.py`** (`older_files`, `older_ids`, `older_html`; reads `#wn-data`, so it needs no list of its own), and in JavaScript `olderDayIds(plan)` in `lib/wn.js` (`"d" + key` for every day of `plan.older`). The Kit's own `checkarchive.py` (`check:kit`, every archive) and `check_row_pages.py` (an `ev` anchor) use it. Per archive, only a checker the archive wrote itself needs a change: **Booyzen `tools/links.py`** (already patched in its PR, with its own copy of the logic: replace it with `import wnolder`) and **Lerena `tools/check-links.py`** (reads ids from every built page; see its PR note). Mazza, D'Arcy, Blažević, Falco, Luwinski, Defranceschi and the Kit's `checklinks.py` look at no fragment, so they need nothing. Usage in a checker: `sys.path.insert(0, "site/node_modules/@daviddef/archive-kit/kit/tools"); import wnolder; ids |= wnolder.older_ids(dist, html, base)` for the page that carries `#wn-data`.
4. **The header ribbon's days are always in the page.** The ribbon's panel lists the `RIBBON_CARDS` (4) newest cards and a research card links to `/whats-new/#d<day>`. On a log that had been quiet for more than 30 days the fourth day fell outside the «Last 30 days» window into an older-days file and `check:kit` refused the link. `planDays` (`lib/wn.js`) now never draws fewer days than `ribbonDays(days, ribbonCards)` (the newest days that hold a research card among the newest `ribbonCards` cards; a correction is a card of its own, linked to its own page, and needs no day), whatever `windowDays` or `maxRows` say; `PulseRibbon.astro` reads the same `RIBBON_CARDS`, and the page and the older-days route both go through `planDays`, so they still agree. An archive no longer needs a local `wnPlan` that widens `windowDays`. `checkpulse.py` also fails when a ribbon link on the home page names a day the `/whats-new/` page itself does not draw (an archive that plans its days by hand).

### New row fields and options

`wasChip`, `nowChip` (correction rows); `snap` (research rows); `tags` (read already, now also a facet); `pages` (read for item 6). `buildPulse` options `living` and `snapshots`; `WhatsNew` props `older`, `feed`, `snapHref`, `tagLabel`, `skipTags`, `people`, `calendar`, `facets`, `newSince`. Tools: `wn_logic.mjs`, `corr_split.py --selftest`, `wn_compat.py --selftest` (all in `npm test`).

### Known quirks

* The «books walked» tile in the numbers strip counts walked **rows** (`lib/pulse.js` `tiles()`), not distinct books, so it can read higher than the pages line, which counts distinct waypoints (Luwinski: 9 rows, 7 books). Left as it was.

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
