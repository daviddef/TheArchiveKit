# HomeViews: four pictures on an archive's home page

`kit/components/HomeViews.astro`, with `kit/lib/homeviews.js` and the self-test `kit/tools/homeviews_logic.mjs` (27 December 2026; piloted on the Defranceschi archive).

A band of four tiles, one for each tool of the Record Atlas Tree Canvas, so the home page shows the archive as pictures and each picture is a door into the real tool. Each tile is:

- an **inline SVG drawn at build time** (nothing is fetched; the default view loads no script that the picture needs),
- **one line of words made from the same data** (the caption),
- **a link** that opens the tool in a new tab (`target="_blank" rel="noopener"`).

| Tile | Picture | Caption | Opens |
| --- | --- | --- | --- |
| Compass | the legs of the family's moves, between dated places, on the coast | "Moved 8 times between 1711 and now: Mione di Ovaro, Gologorica, … Brisbane." | `https://recordatlas.org/tree-canvas/?archive=KEY&to=compass` |
| Orbit | a sky, one star per person | "1,976 people in 7 research lines; the brightest are the best documented." | `…?archive=KEY&to=orbit` |
| Canvas | the direct line, one card per generation | "The direct line, 8 generations; add cousins a click at a time." | `…?archive=KEY` |
| Plan | the first three open questions | "Where to look next: 37 questions open and 6 blocked. First in line: …" | the archive's own `planHref` (see below) |

The tool colours are the Tree Canvas's own (orange Canvas, blue Compass, purple Orbit, pink Plan), each with a light-theme and a dark-theme value, as a 4 px edge, a dot and the button text. Everything else is the archive's tokens (`--ink`, `--panel`, `--ground`, `--accent`, ...), so both themes work.

## Using it

```astro
import HomeViews from "@daviddef/archive-kit/components/HomeViews.astro";
<HomeViews archive="defranceski"
           legs={spineLegs}        {/* [{from:{name,lat,lon}, to:{name,lat,lon}, when:"1711"|"1787–1863"|"now", grade?:"doc"|"inf"|"lore", km?}] */}
           tree={treeFile}         {/* the tree file the /roots/ viewer is built from: {meta, lines, people} */}
           rows={spineRows}        {/* the descent's rows, as Descent.astro takes them */}
           questions={questions.open}   {/* [{q, status}] */}
           planHref={u("/open-questions/")} u={u} />
```

Each archive passes its own files; the Kit holds no data of an archive. An unknown `archive` key, or a missing `planHref`, stops the build.

`livingIds` (optional) is a list of ids on the archive's own living ledger; one of them in the sky stops the build. `skip` (optional RegExp) leaves a question out of the Plan; the default leaves out any that mention the author, "us", "we" or "living".

## Orbit: how a star is placed and how bright it is

- **Who**: the rows of the tree file that are drawn (they have a research `line`) and are not marked `living` or `placeholder`.
- **Ring** = generation (0 for a person with no recorded parent in the file, else one more than the older parent). Each generation fills the band out to its ring, bands sized by how many people it holds.
- **Sector** = research line (width follows the square root of its people). **Colour** = the line, in the archive's tokens.
- **Size** = 0 to 4: a source is cited, the birth year is a recorded one, the death year is a recorded one, parents are linked from a register (not from an index). These are the four things the tree file's own "what is missing" gaps are made of.
- **No names** are drawn, and none are in the markup. The picture is `<path>` elements of zero-length round-capped segments.

### The living-people check (it stops the build)

`assertSkySafe` runs on every build and throws if a star is not in the tree file, is flagged `living`, is a placeholder, is on `livingIds`, or was born after 1920 with no death year. A drawn row that merely looks living is not dropped quietly: the tree file should never have drawn it. Born in 1920 exactly with no death year is allowed (the cut is "after 1920").

## Compass

Built with `storymap.js` (`buildMap`): the coast, clipped to a frame the lib works out from the places (the box round them, padded, widened to the tile's 8:5 shape). The path is then made small (`compactPath`: whole units, 0.55-unit simplification, relative lines), so a world coast costs about 6 KB. Borders are not drawn. A leg with `grade: "inf"` is dashed and `"lore"` dotted, the same grammar as the story maps. The first, last and any far-apart place get a name beside the dot; every place is in the list under the pictures.

**The slider** is added by a script when the page loads (the markup carries it `hidden`). It steps through the moves, one at a time, in the order each begins: 0 shows the first place only, the maximum shows all. It is a native range input, so the arrow keys, Home and End work; the output says "the first 3 of 8 moves"; nothing animates.

## Plan: why the Plan tile does not open the Tree Canvas

The Tree Canvas's Plan reads a GEDCOM; an archive's tree is a `tree.json`, and the canvas says so on that tab. It has no address for "Plan on this archive" (`to=` takes `compass`, `orbit` for an archive; anything else opens the Canvas). So the tile opens the archive's own open-questions page (same tab). When the Atlas gains an address for it, give `planHref` that address and make the link external.

## The words

`<details>` "The same four, in words" lists every move, every line (with how many are well documented), every generation (no names; a living generation says only that it is living) and the three questions in full, so nothing depends on the pictures. Every svg is `role="img"` with an `aria-label` that holds the caption.

## On a phone

At 375 the tiles are a row that scrolls sideways inside `.hv-scroll` (scroll-snap, `overflow-x: auto`, `overscroll-behavior-x: contain`): the page itself never scrolls sideways. 620 px and up: two by two. 1000 px and up: four across. Every class begins `hv-`.

## Size

Measured on the Defranceschi archive (1,976 stars): Compass about 7 KB, Orbit about 18 KB (the stars; 7 KB gzipped), Canvas about 5.7 KB, Plan about 2.3 KB, as the SVG appears in the page.

## The test

`node kit/tools/homeviews_logic.mjs` (in `npm test`): the links for all eight archives, the captions on a tiny fixture, the sky's fixture (who is in it, what each star scores), the throws (a star not in the file, a living row, a placeholder, the living list, born 1921 with no death), the size of a 2,000-person sky, and that the component keeps its promises (role and label on each svg, new-tab links, one script, no fetch, every class `hv-`, a scroll-snap box, tokens for colour).
