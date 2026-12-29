# Font fallbacks: the two faces every archive declares, and what they cannot do

(29 December 2026. Written from the What's new layout-shift passes, `docs/whats-new.md`, and the Booyzen person-page finding below.)

The archives set their text in **EB Garamond** (`--serif`) and **Libre Franklin** (`--sans`), loaded from Google Fonts with `display=swap`. The page is first drawn in a local face and redrawn when the web font arrives, so any line that is a different width in the two faces can re-wrap, and a re-wrapped line moves everything under it. The Kit does not own the archive's stylesheet, so **each archive declares the two fallback faces once, in its own `public/styles.css`**, ahead of its `:root` font variables.

## The snippet

```css
@font-face{font-family:"EB Garamond Fallback";src:local("Georgia");size-adjust:86.6%;ascent-override:116.3%;descent-override:34.4%;line-gap-override:0%}
@font-face{font-family:"Libre Franklin Fallback";src:local("Arial");size-adjust:102.9%;ascent-override:93.9%;descent-override:23.9%;line-gap-override:0%}
:root{--serif:"EB Garamond","EB Garamond Fallback",Georgia,"Times New Roman",serif;--sans:"Libre Franklin","Libre Franklin Fallback","Helvetica Neue",Arial,sans-serif}
```

The fallback comes second in each stack, so the browser uses the web font the moment it has it and the sized local face until then.

## Where the numbers come from

* **`size-adjust`** is the measured ratio of the web font's width to the local face's, for a paragraph of ordinary lower-case prose set in both: EB Garamond is 86.6% as wide as Georgia, Libre Franklin 102.9% as wide as Arial. The browser scales the local face's glyphs (and its advances) by that much, so a line of prose is the same width in either.
* **`ascent-override`, `descent-override`, `line-gap-override`** make a line as tall in the local face as in the web font. They are the web font's own vertical metrics, as a fraction of the em, **divided by `size-adjust`** (the override is applied to the already-scaled face, so the division gives back the web font's value):

  | font | ascent | descent | line gap | ÷ size-adjust | written |
  |---|---|---|---|---|---|
  | EB Garamond | 1.007 | 0.298 | 0 | ÷ 0.866 | 116.3% / 34.4% / 0% |
  | Libre Franklin | 0.966 | 0.246 | 0 | ÷ 1.029 | 93.9% / 23.9% / 0% |

  (1.007 / 0.866 = 1.1628; 0.298 / 0.866 = 0.3441; 0.966 / 1.029 = 0.9388; 0.246 / 1.029 = 0.2391.) Without the overrides the local face's own ascent and descent set the line box, and the header, the toolbar and the numbers moved by a few pixels when the font arrived (Booyzen, 0.003 / 0.065 / 0.053 / 0.061 to 0.000 / 0.041 / 0.030 / 0.034 at 375 / 768 / 820 / 1024). If an archive changes its `size-adjust`, it changes the overrides with it: new override = web font's metric ÷ new size-adjust.
* **`line-gap-override:0%`** because both web fonts have no line gap and the local faces may.

## An archive may need a different `size-adjust`: Falco's 90%

The 86.6% is measured on prose. **Capitals are not in the same proportion**: EB Garamond sets capitals about 4% narrower than Georgia does (about 96% against 86.6% for prose). An archive whose long lines are in capitals (Falco's correction headings) is wrong by 3 to 4% in the fallback with the prose figure. Falco declares **`size-adjust:90%`** for EB Garamond Fallback (measured on `/whats-new/` at 820px: 86.6% moved the page by 0.14, 90% by 0.01), and its overrides, if it carries them, are the same metrics divided by 0.90 (1.007 / 0.90 = 111.9%, 0.298 / 0.90 = 33.1%). A single `size-adjust` can only be right for one mix; 90% is the compromise for a page that is mostly capitals, and it makes prose in the fallback a little too wide. Choose it only where the page shows it, and measure (below).

**Capitals in the sans too (Booyzen's person page, 29 December 2026).** The same thing holds for Libre Franklin against Arial: the 102.9% is a prose figure, and an all-capitals label with letter-spacing is about 3.3% wider in `Libre Franklin Fallback` than in Libre Franklin (323px against 313px for «ON OUR DIRECT LINE · STORY GENERATION 2», 12px, `letter-spacing:.1em`). That is nothing on a line with room. But two of the Kit's own labels are capitals set close to the width of a 375px phone, and each re-wrapped when the font arrived (Booyzen's person page, `/people/petrus-jacobus-booysen/`, pinned to Kit a878b1a: 0.214 at 375px, median of 5, against 0.004 on its main):

1. **`.ours-band`'s bold line** («ON OUR DIRECT LINE · STORY GENERATION 2», 12px, `letter-spacing:.1em`) is 313.0px in Libre Franklin on a 313.4px line and 323.4px in the fallback: two lines, then one, and the band went from 68px to 51px (17px, all of the page under it). It was *not* the bold weight: the fallback's width is the same at weight 400 and 600 (323.4px), and an Arial bold face would not have helped.
2. **`BookHead`'s breadcrumb** («PART V · THE PEOPLE · V.1 THE PEOPLE», 11px, `letter-spacing:.08em`): «V.1» was the last word of the first line in the web font and the first of the second in the fallback (344px against a 343px line), so the number jumped 315px sideways (0.139 was left once the band was fixed).

The rule that follows is not about the numbers in the snippet: **a box's height, and where a unit of text wraps, must not depend on whether a line of capitals just fits.** The Kit's fixes: `styles/ours.css` makes the band running text (the link follows the bold line wherever it fits) instead of a wrapping flex row, and `components/BookHead.astro` makes the entry (number and title) one `inline-block`, so it wraps whole. On the same page the two together take 0.214 to 0.0034 at 375px (main 0.0037; 12 of 12 runs, one outlier of 0.11 in 5 runs taken at a load of 3.5) and 0.0006 to 0.0008 at 768px (main 0.0052).

**What is left, and why it cannot be closed in the Kit.** A different structure moves the width at which the two fonts disagree; it does not remove it. Swept from 300 to 520px (one page load per font state, the viewport resized in between, the box compared in the fallback and in the web font): the band's height still differs between the two at 400 to 409px (0.6px, a line box) and 473 to 481px (the whole band just fits on one line in the web font and not in the fallback), `BookHead`'s breadcrumb at 338 to 345px and its row at 447 to 461px (on main, with its unscaled Helvetica Neue fallback, the same window is 447 to 448px: the size-adjusted fallback widened it): none is a width a phone has (360, 375, 390, 393, 412, 414, 428). The root cause is the fallback's `size-adjust` for capitals, which only an archive's own `public/styles.css` can change (a separate face for capitals, about 99% for Libre Franklin 600 against Arial, would close the windows: measured glyph widths 266.2px real against 269.0px for Arial, a ratio of 0.99). That is a decision for the archives, not made here.

## `ch` depends on the box's font: use `em`

A `ch` is the width of «0» in **the font of the box it is set on**. The page is first set in the fallback and then in the web font, and the two zeros are different widths (at 19px: Georgia's, scaled to 86.6%, is 10.09px; EB Garamond's is 9.12px), so `max-width:64ch` was 646px in the fallback and 583px in the web font, the text re-wrapped when the font arrived and the days above it moved (0.127 at 820px on Blažević). **Do not size a box in `ch`.** Work out the width from the web font's own zero and write it in `em`: EB Garamond's zero is **0.48em**, Libre Franklin's **0.688em**, so 64 EB Garamond zeros is `30.72em` and 30 Libre Franklin zeros is `20.64em`. The box is then the same width in either face. (`whatsnew_logic.mjs` holds that no width in What's new is in `ch`; `rem` and `px` are font-independent too, `em` is the box's own font size and so is the same in both.)

## Measuring it

Headless Chrome, 4× CPU throttle, the real Google Fonts (not blocked), dark scheme, `PerformanceObserver` for `layout-shift`, the **median of 5 or more** runs, **only when the machine is quiet** (1-minute load under 3: a busy machine moves the result), at 375, 768, 820 and 1024. Record each shift's `sources` (`previousRect` and `currentRect` of the node) to name what moved: that is how every cause above was found. To see a font effect with no timing in it, take the layout of the same page with `fonts.googleapis.com` and `fonts.gstatic.com` blocked (the fallback only) and with them allowed, at each viewport width from 320 up, and list the widths where a box's height differs; a box that differs at a width a phone has (360, 375, 390, 412) is a shift on that phone.
