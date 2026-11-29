# The story page

One look for the written pages in every archive. Agreed 30 November 2026 ("less to read, more to see").

## Five rules

1. **Short first.** A page opens with one sentence, a picture of the story and the facts. Argument, long sources and
   search notes go in folds. Nothing is deleted.
2. **One width.** Text and boxes run to the edges of the page frame, level with the header (David, 18 November 2026).
3. **One type scale.** Display, heading, reading, small, label. No inline font sizes.
4. **Relatives are links.** The family a page names sits near the top as tappable names. Someone with no page says so.
5. **Flags with places.** The flag of the year beside today's flag where it differs.

Also: no stray markdown on screen, no page address printed as text (link the words), and a run of dated updates is a
dated list, not one block.

## The pieces

| piece | for |
|---|---|
| `TaleHero` (with `FlagRoute`) | route, title, one sentence |
| `TaleSection` | a heading and its content |
| `LifeStrip` | one square a year, then the moments |
| `RelativeChips` | the family named |
| `ProofCard` inside `.tale-cards` | one record each |
| `Certainty` | documented, inferred, still unknown |
| `Fold` inside `.tale-folds` | the detail |
| `DatedNotes` | updates in date order |

Wrap the page body in `<div class="tale">` and tell the layout not to draw its own title. Styles come with the
components (`styles/storypage.css`); every colour and face is the archive's own.

## Living people

`LifeStrip` prints years: never for a living person. A living relative in `RelativeChips` is a name and a relationship.

## Flags

Flag ids are Flags Atlas flag eras. Ribbon flags are in `data/flags`; add any other with
`python3 kit/tools/pageflags.py --add "<Record Atlas>/site/public" <id>`. An unknown id stops the build.
