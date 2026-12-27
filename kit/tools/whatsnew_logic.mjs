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
const js = (wn.match(/<script is:inline>([\s\S]*?)<\/script>/) || [, ""])[1];
/* the rules of one selector, in every place it appears (outside a media block and inside) */
const rulesOf = (sel) => [...css.matchAll(new RegExp(`(?:^|[}{])\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*\\{([^}]*)\\}`, "g"))].map((m) => m[1]);

/* 2. the numbers strip wraps at every width: at 768px it was one row of about 600px in a 513px box and the last figure was cut */
const figs = rulesOf(".wn-figs").join(";");
ok("the numbers strip wraps (flex-wrap:wrap) and does not scroll sideways, at every width", /flex-wrap:wrap/.test(figs) && /overflow:visible/.test(figs) && !/nowrap/.test(figs) && !/overflow-x:auto/.test(figs));
ok("a figure never breaks inside itself", /\.wn-figs span\{[^}]*white-space:nowrap/.test(css));

/* 3. a link to #numbers (or to any id below the toolbar) stops below the header AND the toolbar */
ok("anchored elements below the toolbar carry scroll-margin-top = header + toolbar + 8px", /\.wn-tally ~ \[id\],\.wn-tally ~ \* \[id\]\{scroll-margin-top:calc\(var\(--wn-top\) \+ var\(--wn-tally-h\) \+ 8px\)\}/.test(css));
ok("--wn-tally-h has a 96px fallback until the script has measured the toolbar", /:root\{[^}]*--wn-tally-h:96px/.test(css));
ok("the script measures .wn-tally into --wn-tally-h, on load and on resize", /querySelector\("\.wn-tally"\)/.test(js) && /setProperty\("--wn-tally-h"/.test(js) && /addEventListener\("resize",geo\)/.test(js) && /ResizeObserver/.test(js));
ok("the section the strip sits in is a link target (#numbers)", /<section class="wn-sum" id="numbers"/.test(wn));

/* 4. the phone toolbar: period + word box on the first line, the chips on a second line that scrolls with a fade on its right edge */
const phone = (css.match(/@media \(max-width:720px\)\{([\s\S]*)\}\s*$/) || [, ""])[1];
ok("on a phone the toolbar is NOT a column of the old one-row scroller (period and chips used to share one strip, so only ALL showed)", !/\.wn-tally\{[^}]*flex-direction:column/.test(phone) && !/\.wn-scroll\{display:flex/.test(phone) && !/\.wn-chips\{display:contents\}/.test(phone));
ok("on a phone the word box shares the first line with the period (it takes the rest of the row)", /\.wn-find\{[^}]*flex:1 1 0/.test(phone) && /\.wn-periods\{flex:none\}/.test(phone));
ok("the chips are their own line (100% basis) that scrolls sideways, with a fade at the right edge, at every width", /\.wn-chips\{order:3;flex:1 0 100%[^}]*overflow-x:auto/.test(css) && /mask-image:linear-gradient\(to right/.test(css));
ok("'Last' is dropped from the period buttons on a phone but stays in the button's name (visually hidden, not display:none)", /<span class="wn-lw">Last <\/span>7 days/.test(wn) && /\.wn-lw\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\)/.test(phone) && !/\.wn-lw\{display:none/.test(phone));
ok("the markup the receipts script and the filter use is unchanged: data-k on a chip, data-days on a period, #wn-q, #wn-periods", /class="wn-chip on" data-k="all"/.test(wn) && /data-k=\{`o:\$\{k\}`\}/.test(wn) && /class="wn-per" data-days="0" aria-pressed="true"/.test(wn) && /id="wn-q"/.test(wn) && /id="wn-periods"/.test(wn));
ok("the receipts' hooks are unchanged: data-key, data-state and .wn-ax on every row", /class="wn-ax" data-key=\{e\.key\} data-state=\{e\.atlas \? e\.atlas\.state : undefined\}/.test(day));

/* the About line of a correction: at most 8 names, the rest in a <details> with every link still in the page */
ok("an About line names at most 8 people and folds the rest under «and N more»", /const ABOUT = 8;/.test(day) && /people\.list\.slice\(0, ABOUT\)/.test(day) && /\{" "\}<details class="wn-abm"><summary>and \{e\.people\.list\.length - ABOUT\} more<\/summary>/.test(day));
ok("the folded names are links in the markup (none dropped)", /people\.list\.slice\(ABOUT\)\.map\(\(\[h, n\], i\) => <>\{i > 0 && ", "\}<a href=\{u\(h\)\}>\{n\}<\/a><\/>\)/.test(day));
ok("the About fold's styles are wn- classes", /\.wn-abm\{/.test(css));

/* every class the new markup writes begins wn- */
const classes = [...(wn + day).matchAll(/class="([^"]*)"/g)].flatMap((m) => m[1].split(/\s+/)).filter(Boolean);
ok("every class in What's new begins wn- (or is one of the page's own: on, research, corrected, o-*, found, nil, partial, blocked, in-atlas ...)", classes.filter((c) => !/^(wn-|on$|research$|corrected$|o-|found$|nil$|partial$|blocked$|in-atlas$|going-live$|not-sent$|nothing-to-send$)/.test(c)).length === 0);

console.log(bad ? `${bad} of ${n} FAILED` : `whatsnew: ${n} checks ok`);
process.exit(bad ? 1 : 0);
