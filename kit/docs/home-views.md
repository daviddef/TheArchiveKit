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

`skipNames` (optional, 28 December 2026) is an array of strings, matched as whole words and without regard to case, that is **added** to `skip` (the default is kept). It is for the first name of someone who may be living: the archive passes `skipNames={["Zebediah"]}` and the Kit leaves out any question that names them, **without** the name being written into a pattern on the archive's page or printed anywhere in the markup. `\b` would miss an accented first letter, so the match uses Unicode letter edges (`Žarko` works). The Kit's test uses a made-up name.

`frame` (optional, `"all"` by default, 28 December 2026): see "The frame" under Compass.

`tree.meta.lineLabel` ("Surname family") names the research line in the Orbit caption; `tree.meta.lineLabelPlural` (optional) gives its plural when the Kit's rule is wrong for it.

## Orbit: how a star is placed and how bright it is

- **Who**: the rows of the tree file that are drawn (they have a research `line`) and are not marked `living` or `placeholder`.
- **Ring** = generation (0 for a person with no recorded parent in the file, else one more than the older parent). Each generation fills the band out to its ring, bands sized by how many people it holds.
- **Sector** = research line (width follows the square root of its people). **Colour** = the line, in the archive's tokens.
- **Size** = 0 to 4: a source is cited, the birth year is a recorded one, the death year is a recorded one, parents are linked from a register (not from an index). These are the four things the tree file's own "what is missing" gaps are made of.
- **A tree file that cites no source for anyone** (Booyzen: 299 people, none) has only three things to score, so the sky used to run 0 to 3 and its brightest stars sat a step short of the top. When no person in the file has a source, the three that exist are rescaled over the same 0 to 4 (raw 0, 1, 2, 3 become 0, 1, 3, 4), so the best documented people still reach the brightest star; "well documented" then means all three of the three (a four-point star on the rescaled scale), and the words under the pictures say so. One cited source anywhere and the old four-point score is used for everyone.
- **The caption** agrees with its numbers: "8 surname families" (y after a consonant becomes ies; s, x, z, ch, sh gain es; else s), "1 surname family", "1 person".
- **No names** are drawn, and none are in the markup. The picture is `<path>` elements of zero-length round-capped segments.

### The living-people check (it stops the build)

`assertSkySafe` runs on every build and throws if a star is not in the tree file, is flagged `living`, is a placeholder, is on `livingIds`, or was born after 1920 with no death year. A drawn row that merely looks living is not dropped quietly: the tree file should never have drawn it. Born in 1920 exactly with no death year is allowed (the cut is "after 1920").

## Compass

Built with `storymap.js` (`buildMap`): the coast, clipped to a frame the lib works out from the places (the box round them, padded, widened to the tile's 8:5 shape). The path is then made small (`compactPath`: whole units, 0.55-unit simplification, relative lines), so a world coast costs about 6 KB. Borders are not drawn. A leg with `grade: "inf"` is dashed and `"lore"` dotted, the same grammar as the story maps. The first, last and any far-apart place get a name beside the dot; every place is in the list under the pictures.

**The order of the legs** (28 December 2026) is the Kit's: the legs are sorted by the year each begins (stable, so legs of one year keep the order given; a leg with no year, or "now", goes after every dated one, in the order given) before the caption, the slider's steps and the drawing are made. An archive passes its legs in any order. The caller's array is not changed.

**The names.** A name is cut at 22 characters (it was 16, which printed "Smokvica Krmpot…"). A place may carry an optional `short` (`from: { name: "Graaff-Reinet, Eastern Cape", short: "Graaff-Reinet", lat, lon }`) that wins over the name (without `short`, the name before " di " is used, as before). When two names would overlap, the later one moves: first to the other side of its dot, then below, then below on the other side; the first clear spot wins (none clear: the one with the least overlap), and a name is always kept inside the picture. A name with nothing near it is where it has always been, and the choice is deterministic.

**The frame.** The default frame is the box round every place, widened to 8:5 and padded, and **it is unchanged**: this is deliberate, because how far legs should be handled is not decided. An optional prop `frame="main"` (off by default) frames the main cluster when a place lies far from the rest and draws each leg to a far place as a straight arrow to the edge of the picture, ending in the far place's name; the far place is not drawn as a dot, a leg between two far places is not drawn, and both are still in the list under the pictures ("Off the map, shown by an arrow at its edge: Johannesburg, Brisbane"). A place is far when the shortest link joining it to the others is more than 1,500 km and more than five times the median link (single-linkage clusters; the largest is the main one). With no such gap, or no cluster of two or more, nothing is far and `frame="main"` draws exactly what the default draws. The test proves the default: the frame, the legs and the dots are compared with the old arithmetic on a fixed input, with the prop absent, undefined and `"all"`.

**The slider** is added by a script when the page loads (the markup carries it `hidden`). It steps through the moves, one at a time, in the order each begins: 0 shows the first place only, the maximum shows all. It is a native range input, so the arrow keys, Home and End work; the output says "the first 3 of 8 moves"; nothing animates.

## Plan: which questions, and what the caption says

- **A question with no `status` (or `state`) counts as open** (Luwinski keeps no grades). A status other than open or blocked (answered, ...) is left out.
- **The first blocked question always shows** when there is one (28 December 2026): with three or more open questions the three shown are the first two open ones and the first blocked one, which takes the third place. Before, the oldest blocked question could never be reached behind three open ones. With fewer open questions, open and blocked show in the archive's own order. A blocked question the skip rule leaves out is not brought in.
- **The caption drops a clause that is 0**: "19 questions open. First in line: ...", not "19 questions open and 0 blocked"; "2 questions blocked" when none is open; "1 question open and 1 blocked". The words list under the pictures does the same ("19 open in all").

## Plan: why the Plan tile does not open the Tree Canvas

The Tree Canvas's Plan reads a GEDCOM; an archive's tree is a `tree.json`, and the canvas says so on that tab. It has no address for "Plan on this archive" (`to=` takes `compass`, `orbit` for an archive; anything else opens the Canvas). So the tile opens the archive's own open-questions page (same tab). When the Atlas gains an address for it, give `planHref` that address and make the link external.

## The words

`<details>` "The same four, in words" lists every move, every line (with how many are well documented), every generation (no names; a living generation says only that it is living) and the three questions in full, so nothing depends on the pictures. Every svg is `role="img"` with an `aria-label` that holds the caption.

## On a phone

At 375 the tiles are a row that scrolls sideways inside `.hv-scroll` (scroll-snap, `overflow-x: auto`, `overscroll-behavior-x: contain`): the page itself never scrolls sideways. 620 px and up: two by two. 1000 px and up: four across. Every class begins `hv-`.

## Size

Measured on the Defranceschi archive (1,976 stars): Compass about 7 KB, Orbit about 18 KB (the stars; 7 KB gzipped), Canvas about 5.7 KB, Plan about 2.3 KB, as the SVG appears in the page.

## Colour fallbacks (28 December 2026)

Every colour is the archive's token with a fallback that reads in both themes. A page colour steps through the archive's own tokens (`--paper`, then `--panel`, then `--bg`; `--ground`, then `--bg`) before a last literal; the literals that stand for ink, ground and the eight line colours are a light and a dark value set on `.hv-band` (`--hv-ink`, `--hv-ground`, `--hv-s0` to `--hv-s7`), so a fallback is never pale text on a pale tile. An archive with no `--paper` (Mazza) gets its panel colour on the Canvas and Plan tiles in dark mode.

## The test

`node kit/tools/homeviews_logic.mjs` (in `npm test`; 165 checks): the plurals, the leg order, the labels and the collision push, the default frame and scene against the old arithmetic, the optional main frame, the Plan's selection and caption, `skipNames`, the Orbit with no source, and the links for all eight archives, the captions on a tiny fixture, the sky's fixture (who is in it, what each star scores), the throws (a star not in the file, a living row, a placeholder, the living list, born 1921 with no death), the size of a 2,000-person sky, and that the component keeps its promises (role and label on each svg, new-tab links, one script, no fetch, every class `hv-`, a scroll-snap box, tokens for colour).
