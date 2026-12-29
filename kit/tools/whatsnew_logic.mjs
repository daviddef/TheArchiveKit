// What's new's page layout, held to the faults found when the denser page went to all eight archives (28 December 2026).
// The component is Astro (no run under plain Node), so these read its source: the CSS rules and the script lines that carry each fix, and the markup
// that must stay for the receipts script. The page itself was measured in a browser at 375, 768 and 1280 (kit/docs/whats-new.md, "Phone and tablet").
//   node kit/tools/whatsnew_logic.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const kit = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const wn = fs.readFileSync(path.join(kit, "components", "WhatsNew.astro"), "utf8");
const day = fs.readFileSync(path.join(kit, "components", "WhatsNewDay.astro"), "utf8");
let n = 0, bad = 0;
const ok = (label, v) => { n++; if (!v) { bad++; console.log(`  FAIL  ${label}`); } };
const css = (wn.match(/<style is:global>([\s\S]*?)<\/style>/) || [, ""])[1].replace(/\/\*[\s\S]*?\*\//g, "");
/* the page script moved to lib/wn.client.js on 28 December 2026 (inlined by the component with set:html), so node can run it */
const js = fs.readFileSync(path.join(kit, "lib", "wn.client.js"), "utf8");
ok("the component inlines the page script from lib/wn.client.js", /import wnClient from "\.\.\/lib\/wn\.client\.js\?raw"/.test(wn) && /<script is:inline set:html=\{wnClient\} \/>/.test(wn));
/* the rules of one selector, in every place it appears (outside a media block and inside) */
const rulesOf = (sel) => [...css.matchAll(new RegExp(`(?:^|[}{])\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`, "g"))].map((m) => m[1]);

/* 2. the numbers strip wraps at every width: at 768px it was one row of about 600px in a 513px box and the last figure was cut */
const figs = rulesOf(".wn-figs").join(";");
ok("the numbers strip wraps (flex-wrap:wrap) and does not scroll sideways, at every width", /flex-wrap:wrap/.test(figs) && /overflow:visible/.test(figs) && !/nowrap/.test(figs) && !/overflow-x:auto/.test(figs));
ok("a figure never breaks inside itself", /\.wn-figs span\{[^}]*white-space:nowrap/.test(css));

/* 3. a link to #numbers (or to any id below the toolbar) stops below the header AND the toolbar */
ok("anchored elements below the toolbar carry scroll-margin-top = header + toolbar + 8px", /\.wn-tally ~ \[id\],\.wn-tally ~ \* \[id\]\{scroll-margin-top:calc\(var\(--wn-top\) \+ var\(--wn-tally-h\) \+ 8px\)\}/.test(css));
ok("--wn-tally-h has a 96px fallback until the script has measured the toolbar", /:root\{[^}]*--wn-tally-h:96px/.test(css));
ok("the script measures .wn-tally into --wn-tally-h, on load and on resize", /querySelector\("\.wn-tally"\)/.test(js) && /setProperty\("--wn-tally-h"/.test(js) && /addEventListener\("resize", ?geo\)/.test(js) && /ResizeObserver/.test(js));
ok("the section the strip sits in is a link target (#numbers)", /<section class="wn-sum" id="numbers"/.test(wn));

/* 4. the phone toolbar: period + word box on the first line, the chips on a second line that scrolls with a fade on its right edge */
const phone = (css.match(/@media \(max-width:720px\)\{([\s\S]*)\}\s*$/) || [, ""])[1];
ok("on a phone the toolbar is NOT a column of the old one-row scroller (period and chips used to share one strip, so only ALL showed)", !/\.wn-tally\{[^}]*flex-direction:column/.test(phone) && !/\.wn-scroll\{display:flex/.test(phone) && !/\.wn-chips\{display:contents\}/.test(phone));
ok("on a phone the word box shares the first line with the period (it takes the rest of the row)", /\.wn-find\{[^}]*flex:1 1 0/.test(phone) && /\.wn-periods\{flex:none\}/.test(phone));
ok("the chips are their own line (100% basis) that scrolls sideways, with a fade at the right edge, at every width", /\.wn-chips\{order:3;flex:1 0 100%[^}]*overflow-x:auto/.test(css) && /mask-image:linear-gradient\(to right/.test(css));
ok("'Last' is dropped from the period buttons on a phone but stays in the button's name (visually hidden, not display:none)", /<span class="wn-lw">Last <\/span>7 days/.test(wn) && /\.wn-lw\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\)/.test(phone) && !/\.wn-lw\{display:none/.test(phone));
ok("the markup the receipts script and the filter use is unchanged: data-k on a chip, data-days on a period, #wn-q, #wn-periods", /class="wn-chip on" data-k="all"/.test(wn) && /data-k=\{`o:\$\{k\}`\}/.test(wn) && /class="wn-per" data-days="0" aria-pressed=\{dper === 0 \? "true" : "false"\}/.test(wn) && /id="wn-q"/.test(wn) && /id="wn-periods"/.test(wn));
ok("the receipts' hooks are unchanged: data-key, data-state and .wn-ax on every row", /class="wn-ax" data-key=\{e\.key\} data-state=\{e\.atlas \? e\.atlas\.state : undefined\}/.test(day));

/* the About line of a correction: at most 8 names, the rest in a <details> with every link still in the page */
ok("an About line names at most 8 people and folds the rest under «and N more»", /const ABOUT = 8;/.test(day) && /people\.list\.slice\(0, ABOUT\)/.test(day) && /\{" "\}<details class="wn-abm"><summary>and \{e\.people\.list\.length - ABOUT\} more<\/summary>/.test(day));
ok("the folded names are links in the markup (none dropped)", /people\.list\.slice\(ABOUT\)\.map\(\(\[h, n\], i\) => <>\{i > 0 && ", "\}<a href=\{u\(h\)\}>\{n\}<\/a><\/>\)/.test(day));
ok("the About fold's styles are wn- classes", /\.wn-abm\{/.test(css));

/* VERSION 3 (28 December 2026). Every addition is either optional (an archive that does not add its file or prop gets the page it had) or additive (a new element,
   never a changed row). The full proof is a real build of an archive before and after (kit/tools/wn_compat.mjs compares the two). */
ok("the older days are drawn only when `older` is passed AND there is something waiting: otherwise the page is the 25 recent days and «Earlier», as before", /const plan = olderProp \? planDays\(/.test(wn) && /: \{ inline: days, older: \[\], stale: null \}/.test(wn) && /const recent = waiting \? plan\.inline : days\.slice\(0, SHOWN\), earlier = waiting \? \[\] : days\.slice\(SHOWN\)/.test(wn) && /\{waiting && \(\s*<p class="wn-moreb"/.test(wn));
ok("the older-days button is not a link and is hidden until the script has something to load (a phone's thumb never loads it by itself)", /<button type="button" class="wn-more2">/.test(wn) && /\.wn-moreb\[hidden\]/.test(css) === true);
ok("the Filters button sits ON the toolbar's first line (order:2, beside the word box) and its panel is OUTSIDE the sticky toolbar, so the toolbar keeps its height", /\.wn-fxb\{order:2;/.test(css) && (() => { const a = wn.indexOf('<div class="wn-tally"'), btn = wn.indexOf('id="wn-fxb"'), panel = wn.indexOf('id="wn-fx"'); return a > 0 && btn > a && panel > btn && /^[^]*?<\/button>\}\s*<\/div>\s*\{fct\.length > 0 && \(/.test(wn.slice(btn, panel)); })());
ok("the Filters button is drawn only when the data has a facet", /\{fct\.length > 0 && <button type="button" class="wn-fxb"/.test(wn) && /\{fct\.length > 0 && \(\s*<div class="wn-fx"/.test(wn));
ok("on a phone the Filters button is an icon (its word stays for a screen reader), so the first toolbar line does not wrap", /@media \(max-width:720px\)\{[\s\S]*\.wn-fxb \.wn-fxt\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\)/.test(css));
ok("the calendar's squares are 24px hit areas, drawn smaller inside; only a day with work is a link", /\.wn-c\{[^}]*width:24px;height:24px/.test(css) && /\.wn-c::after\{[^}]*inset:3px/.test(css) && /<a class=\{`wn-c wn-l\$\{c\.level\}`\} href=\{"#d" \+ c\.key\} aria-label=\{calLabel\(c\)\} title=\{calLabel\(c\)\}/.test(wn) && /aria-hidden="true"/.test(wn));
ok("the people strip is a details with ONE fixed-height summary line (a wrapping strip grew a line under the swapped web font and pushed the page down 24px), its links in a panel", /<details class="wn-ppl" id="wn-ppl"/.test(wn) && /<summary><span class="wn-pl">/.test(wn) && /<div class="wn-pp">/.test(wn) && /\.wn-ppl>summary\{[^}]*height:26px[^}]*white-space:nowrap/.test(css) && /\.wn-pv\{[^}]*text-overflow:ellipsis/.test(css) && !/\.wn-ppl\{display:flex/.test(css));
ok("the calendar's summary and the pages line are one fixed-height line each (ellipsis), so a font swap cannot add a line", /\.wn-calbox>summary\{[^}]*height:36px[^}]*box-sizing:border-box[^}]*white-space:nowrap/.test(css) && /\.wn-pgs\{[^}]*height:18px[^}]*white-space:nowrap/.test(css));
ok("the Atlas «checked just now» line reserves its settled height (2 lines, 3 on a phone): the script makes it longer after load", /\.wn-asof\[data-live\]:not\(\[hidden\]\)\{min-height:38px\}/.test(css) && /@media \(max-width:720px\)\{[\s\S]*\.wn-asof\[data-live\]:not\(\[hidden\]\)\{min-height:57px\}/.test(css));
ok("«N new since» floats over the page (position:fixed) instead of pushing the content on screen down when the script finds a return visit", /\.wn-newline\{position:fixed/.test(css));
ok("the numbers panel wraps and the pages line takes its own row (it squeezed the figures into a column and overprinted the first at 768px and up); on a phone it is a plain row again", /\.wn-sum\{display:flex;flex-wrap:wrap/.test(css) && /\.wn-pgs\{flex:0 0 100%/.test(css) && /@media \(max-width:720px\)\{[\s\S]*\.wn-pgs\{flex:none;width:100%;min-width:0\}/.test(css));
ok("a day header may wrap (the «11 new» count beside a long date no longer widens a 375px page)", /\.wn-dh\{[^}]*flex-wrap:wrap/.test(css));
ok("a calendar block is at most 12 weeks, so its 24px squares and weekday labels fit a 375px phone", /export function calBlocks\(cal, per = 12\)/.test(fs.readFileSync(path.join(kit, "lib", "wn.js"), "utf8")));
ok("the calendar is a <details> that wraps in blocks (a few lines on a phone) and scrolls nothing sideways", /<details class="wn-calbox" id="wn-cal">/.test(wn) && /\.wn-cbs\{display:flex;flex-wrap:wrap/.test(css));
ok("a was/now chip is shorter than its box and never widens the page (max-width:100%, ellipsis)", /\.wn-wc\{[^}]*max-width:100%[^}]*text-overflow:ellipsis/.test(css) && /\.wn-wh\{display:flex;flex-wrap:wrap/.test(css));
ok("a correction is drawn as before unless it carries a chip", /\{\(e\.wasChip \|\| e\.nowChip\) \? \(/.test(day) && /\) : <span class="wn-chip2 corrected">/.test(day));
ok("a thumbnail is drawn only for a row with a snap, in a fixed 64x48 box with width and height, lazy, with alt text, linking to the snapshots page", /\{e\.snap && <a class="wn-th" href=\{u\(snapHref\) \+ "#" \+ e\.snap\.id\}/.test(day) && /width="64" height="48" loading="lazy" decoding="async"/.test(day) && /\.wn-th\{[^}]*width:64px;height:48px/.test(css) && /alt=\{"The page behind this reading: "/.test(day));
ok("a thumbnail's address is the archive's own snapshot file (lib/snapshots.js imageHref), never an address typed here", /imageHref\(e\.snap\.file, u\)/.test(day) && !/familysearch|https?:\/\//.test(day.replace(/\/\*[\s\S]*?\*\//g, "")));
ok("the row keeps its hooks and gains one additive attribute (data-t, only when it has tags)", /<div class="wn-row" data-q=\{qRow\(e\)\} data-o=\{e\.kind\} data-t=\{e\.tags && e\.tags\.length \? e\.tags\.join\("\|"\) : undefined\}>/.test(day));
ok("the feed link is drawn only with `feed`, and a head link is added by the script only where the layout has none", /\{feed && <> <a class="wn-feed"/.test(wn) && /data-wn-feed/.test(js) && /link\[type="application\/atom\+xml"\]/.test(js));
ok("the strip, the calendar, the new-since line and the pages line each turn off with their own prop", /people: peopleOn = true, calendar: calendarOn = true, facets: facetsOn = true, newSince: newSinceOn = true/.test(wn) && /\{peopleOn && \(/.test(wn) && /const cal = calendarOn \?/.test(wn) && /const fct = facetsOn \?/.test(wn) && /\{newSinceOn && <p class="wn-newline"/.test(wn));
ok("the data block is JSON with < escaped, and the page works without it (the script returns when it is absent)", /id="wn-data" set:html=\{JSON\.stringify\(wnData\)\.replace\(\/<\/g, "\\\\u003c"\)\}/.test(wn) && /if \(!dataEl\) return;/.test(js));
ok("the old counts (the period buttons and chips) come from the table of EVERY day, so they stay true when days are in files", /var allRows = 0; table\.forEach/.test(js) && /table\.forEach\(function \(r\) \{\s*if \(!inPer\(r\)\) return;/.test(js));
ok("the filter box makes the page load every older day on its first use (reach() is -Infinity for a word) and says so", /\|\| \(\(q && q\.value\) \|\| ""\)\.trim\(\) \|\| outcome \|\| fxOn\(\)\) return -Infinity/.test(js) && /so that the filter covers the whole log/.test(js));
ok("the older days are painted with the Atlas receipts already read (a wn:days event; no second request)", /dispatchEvent\(new CustomEvent\("wn:days"/.test(js) && /addEventListener\("wn:days"/.test(fs.readFileSync(path.join(kit, "lib", "receipts.client.js"), "utf8")));
ok("an empty period says which day the latest entry is and offers everything (it used to say «Nothing recorded in the last 7 days» and stop)", /Show everything/.test(js) && /The latest entry is /.test(js) && /Nothing recorded yet\./.test(js));
ok("a quiet archive opens on the period that has work and says so (server line and script line)", /id="wn-stale"/.test(wn) && /Nothing was recorded in the last 30 days\. This is the most recent work/.test(js));

/* 5. the word box (28 December 2026): «Filter: F» on a 375px phone, «Filter: Alpha, Beta,» at 768px. A phone's box says «Filter»; elsewhere the box is 240px, and it ends a long placeholder with an ellipsis */
ok("the word box is 240px where there is room (it was its 20 default characters, 148px) and may shrink; the input fills it", /\.wn-find\{[^}]*flex:0 1 240px[^}]*min-width:0/.test(css) && /\.wn-find input\{[^}]*width:100%[^}]*box-sizing:border-box/.test(css));
ok("a placeholder too long for the box ends in an ellipsis, not a hard cut", /\.wn-find input\{[^}]*text-overflow:ellipsis/.test(css) && /\.wn-find input::placeholder\{text-overflow:ellipsis\}/.test(css));
ok("the built placeholder is unchanged (wn_compat compares it): «Filter: <tries>», else «Filter by a word»", /placeholder=\{tries \? "Filter: " \+ tries : "Filter by a word"\}/.test(wn));
{
  const snip = (js.match(/if \(q && document\.createElement\) \{[\s\S]*?\n  \}\n/) || [""])[0];
  ok("the script measures the placeholder with the box's own font and falls back to «Filter»", /measureText\(phFull\)\.width <= room/.test(snip) && /"Filter"/.test(snip) && /addEventListener\("resize", phFit\)/.test(snip) && !/matchMedia/.test(snip) && /new ResizeObserver\(phFit\)\.observe\(q\)/.test(snip));
  /* a stub page: the box is `width` px wide with 12px padding each side, and a character is 7px wide */
  const run = (tries, width) => {
    const attrs = { placeholder: tries }; let onResize = null, ready = null;
    const q = { clientWidth: width, getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; } };
    const doc = { createElement: () => ({ getContext: () => ({ font: "", measureText: function (t) { return { width: t.length * 7 }; } }) }), fonts: { ready: { then: (f) => { ready = f; } } } };
    const win = { addEventListener: (e, f) => { if (e === "resize") onResize = f; } };
    new Function("q", "document", "window", "getComputedStyle", snip)(q, doc, win, () => ({ fontStyle: "normal", fontWeight: "400", fontSize: "13px", fontFamily: "x", paddingLeft: "12px", paddingRight: "12px" }));
    return { attrs, q, resize: (w) => { q.clientWidth = w; onResize(); }, ready: () => ready && ready() };
  };
  const WORDS = "Filter: Alpha, Beta, Gamma";            // 26 characters = 182px
  const phone = run(WORDS, 83), wide = run(WORDS, 220), exact = run(WORDS, 182 + 24);
  ok("a box too narrow for the words reads «Filter» (a 375px phone: 37 to 83px)", phone.attrs.placeholder === "Filter");
  ok("a box wide enough keeps the archive's words (220px; 182 + the padding exactly fits)", wide.attrs.placeholder === WORDS && exact.attrs.placeholder === WORDS);
  phone.resize(300); wide.resize(60);
  ok("turning to a wider screen brings the words back, and a narrower one takes them away", phone.attrs.placeholder === WORDS && wide.attrs.placeholder === "Filter");
  wide.resize(0);
  ok("a hidden box (width 0) is left as it was, not measured", wide.attrs.placeholder === "Filter" && run(WORDS, 0).attrs.placeholder === WORDS);
  ok("«Filter by a word» (an archive with no example words) is held to the same rule", run("Filter by a word", 60).attrs.placeholder === "Filter" && run("Filter by a word", 200).attrs.placeholder === "Filter by a word");
  ok("a box with no placeholder is left alone", run("", 50).attrs.placeholder === "");
  ok("with no canvas nothing is changed and nothing throws", (() => { try { const attrs = { placeholder: WORDS }; new Function("q", "document", "window", "getComputedStyle", snip)({ clientWidth: 50, getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; } }, { createElement: () => ({}) }, { addEventListener() {} }, () => ({})); return attrs.placeholder === WORDS; } catch (e) { return false; } })());
}

/* 6. layout shift (28 December 2026, second pass): two things that moved the page after it had been drawn */
{
  const widths = css.match(/max-width:[^;}]*/g) || [];
  ok("no width in What's new is set in ch: a ch is the width of the box's own font's zero, which differs between the fallback font and the web font, so the box changed width when the font arrived (the footer note was 646px, then 583px)", !/\d(\.\d+)?ch\b/.test(css) && /\.wn-foot\{[^}]*max-width:30\.72em/.test(css) && /\.wn-pg\{[^}]*max-width:min\(20\.64em,100%\)/.test(css) && /\.wn-pg\{max-width:min\(15\.82em,100%\)\}/.test(css) && widths.length > 0);
  ok("the period buttons keep their room before the script shows them, but only when the page has script (html.wn-js, set by a line above the toolbar), so a page with no script has no blank gap", /\.wn-js \.wn-periods\[hidden\]\{display:inline-flex;visibility:hidden\}/.test(css) && /<script is:inline>[^\n]*classList\.add\("wn-js"\)[^\n]*<\/script>\s*\n\s*<div class="wn-tally"/.test(wn));
  ok("the room is given back if the buttons are still hidden at load (the script failed or found no data)", /addEventListener\("load"[^\n]*getElementById\("wn-periods"\)[^\n]*\.hidden\)[^\n]*classList\.remove\("wn-js"\)/.test(wn));
  ok("the period the page opens on at build time is the pressed button in the HTML (the pressed one is bold and wider; the word box beside it must not change width)", /data-days="7" aria-pressed=\{dper === 7 \?/.test(wn) && /data-days="30" aria-pressed=\{dper === 30 \?/.test(wn));
}

/* 7. the loader's words stay on the meta line (28 December 2026, third pass): the line went 21px, 41px, 21px at 375 while the earlier days loaded */
{
  const ld = (rulesOf(".wn-count.wn-ldg")[0] || "");
  ok("while the earlier days load, the words in .wn-count take the room left on the .wn-meta line and are cut, so the line is one line high before, during and after (it was 21px, 41px, 21px at 375px)", /flex:1 1 0/.test(ld) && /min-width:0/.test(ld) && /white-space:nowrap/.test(ld) && /overflow:hidden/.test(ld) && /text-overflow:ellipsis/.test(ld));
  ok("the cut applies only while loading: wn-ldg is added where the loader writes its words (the pump and the link to a day) and taken off in run() when it is not loading; a stayed result («Nothing recorded...» and its button) has no cut", (js.match(/classList\.add\("wn-ldg"\)/g) || []).length === 2 && /classList\.toggle\("wn-ldg", !!\(loading && msg\)\)/.test(js) && !/\.wn-count\{[^}]*(nowrap|ellipsis)/.test(css));
}

/* every class the new markup writes begins wn- */
const classes = [...(wn + day).matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean);
ok("every class in What's new begins wn- (or is one of the page's own: on, research, corrected, o-*, found, nil, partial, blocked, in-atlas ...)", classes.filter((c) => !/^(wn-|on$|research$|corrected$|o-|found$|nil$|partial$|blocked$|in-atlas$|going-live$|not-sent$|nothing-to-send$)/.test(c)).length === 0);

console.log(bad ? `${bad} of ${n} FAILED` : `whatsnew: ${n} checks ok`);
process.exit(bad ? 1 : 0);
