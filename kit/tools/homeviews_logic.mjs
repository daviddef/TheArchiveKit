// The four pictures on an archive's home page (lib/homeviews.js, components/HomeViews.astro): what each caption says, where each tile goes,
// and that no star can be a living person.
//   node kit/tools/homeviews_logic.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.join(here, "..");
const H = await import(pathToFileURL(path.join(kit, "lib", "homeviews.js")).href);
const keys = JSON.parse(fs.readFileSync(path.join(kit, "data", "archives.json"), "utf8")).archives.map((a) => a.key);
let n = 0, bad = 0;
const eq = (label, got, want) => { n++; const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { bad++; console.log(`  FAIL  ${label}\n        got  ${g}\n        want ${w}`); } };
const ok = (label, v) => eq(label, !!v, true);
const throws = (label, fn, re) => { n++; try { fn(); bad++; console.log(`  FAIL  ${label}: did not throw`); } catch (e) { if (re && !re.test(String(e.message))) { bad++; console.log(`  FAIL  ${label}: threw "${e.message}"`); } } };
const T = "https://recordatlas.org/tree-canvas/";

/* ---- the links ---- */
for (const k of keys) {
  eq(`${k} canvas`, H.toolHref(k, "canvas", keys), `${T}?archive=${k}`);
  eq(`${k} compass`, H.toolHref(k, "compass", keys), `${T}?archive=${k}&to=compass`);
  eq(`${k} orbit`, H.toolHref(k, "orbit", keys), `${T}?archive=${k}&to=orbit`);
}
eq("plan has no tool address (the Tree Canvas's Plan reads a GEDCOM)", H.toolHref("defranceski", "plan", keys), null);
eq("an unknown archive is no link", H.toolHref("nobody", "orbit", keys), null);
eq("an unknown tool is no link", H.toolHref("defranceski", "atlas", keys), null);
eq("the tiles run Compass, Orbit, Canvas, Plan", H.ORDER, ["compass", "orbit", "canvas", "plan"]);

/* ---- COMPASS: caption from the legs ---- */
const P = (name, lat, lon) => ({ name, lat, lon });
const A = P("Aville", 46, 12), B = P("Bton", 45, 14), C = P("Cburg", 48, 9), D = P("Dport", -27, 153);
const f3 = H.compassFacts([{ from: A, to: B, when: "1711" }, { from: B, to: C, when: "1787–1863" }, { from: C, to: D, when: "1926–2001" }]);
eq("caption for three legs", f3.caption, "Moved 3 times between 1711 and 2001: Aville, Bton, Cburg, Dport.");
eq("three legs, four places", [f3.n, f3.places.length], [3, 4]);
eq("a place reached twice is one place", H.compassFacts([{ from: A, to: B, when: "1800" }, { from: B, to: A, when: "1810" }]).places.length, 2);
eq("one move reads 'time'", H.compassFacts([{ from: A, to: B, when: "1800" }]).caption, "Moved 1 time between 1800 and 1800: Aville, Bton.");
const fnow = H.compassFacts([{ from: A, to: B, when: "1950" }, { from: B, to: C, when: "now" }]);
eq("a leg dated 'now' ends the range at now and is revealed last", [fnow.caption, fnow.legs.map((l) => l.step)], ["Moved 2 times between 1950 and now: Aville, Bton, Cburg.", [1, 2]]);
eq("more than five places: the first four, then the last", H.compassFacts([1, 2, 3, 4, 5, 6].map((i) => ({ from: P("P" + i, 40, i), to: P("P" + (i + 1), 40, i + 1), when: String(1800 + i) }))).caption, "Moved 6 times between 1801 and 1806: P1, P2, P3, P4 … P7.");
eq("steps follow the year each move begins", H.compassFacts([{ from: A, to: B, when: "1900" }, { from: B, to: C, when: "1850" }]).legs.map((l) => l.step), [2, 1]);
eq("no legs: no claim", H.compassFacts([]).caption, "No moves are recorded yet.");
const fr = H.compassFrame(f3.places, 1.6);
const mid = (fr.south + fr.north) / 2, asp = ((fr.east - fr.west) * Math.cos((mid * Math.PI) / 180)) / (fr.north - fr.south);
ok("the frame is the tile's shape", Math.abs(asp - 1.6) < 0.05);
ok("the frame holds every place", f3.places.every((p) => p.lon >= fr.west && p.lon <= fr.east && p.lat >= fr.south && p.lat <= fr.north));
ok("a frame that would leave the world is slid back in", (() => { const w = H.compassFrame([P("x", 83, 0), P("y", 84, 1)], 1.6); return w.north <= 84 && w.south >= -84; })());
eq("compactPath drops a ring too small to see", H.compactPath("M0 0L1 0L1 1Z"), "");
eq("compactPath keeps a ring and writes it in relative lines", H.compactPath("M0 0L10 0L10 10L0 10Z"), "M0 0l10 0 0 10-10 0z");
ok("compactPath is shorter on a wiggly coast", (() => { const pts = Array.from({ length: 200 }, (_, i) => `${(i * 0.5).toFixed(1)} ${(Math.sin(i / 3) * 0.3).toFixed(1)}`); const d = "M" + pts.join("L") + "L100 40L0 40Z"; return H.compactPath(d).length < d.length / 3; })());
eq("the first, the last and the far apart get a name", [...H.labelled([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 100, y: 0 }, { x: 205, y: 3 }], 64)].sort(), [0, 2, 3]);

/* ---- ORBIT ---- */
const person = (id, o = {}) => ({ id, line: 0, by: 1800, dy: 1860, father: null, mother: null, srcs: [], gaps: [], ...o });
const tree = {
  meta: { lineLabel: "Research line" },
  lines: [{ sur: "Carnia" }, { sur: "Istria" }, { sur: "Abroad" }],
  people: [
    person("a", { srcs: [{ t: "x" }] }),
    person("b", { father: "a", line: 1, gaps: [{ k: "death_year" }] }),
    person("c", { father: "b", line: 1, srcs: [{ t: "y" }] }),
    person("d", { line: 2, by: 1850, dy: 1920 }),
    { id: "liv1", sex: "u", given: "X", sur: "Y", father: "c", mother: null, spouse: [], kids: [], living: true },
    { id: "ph1", placeholder: true, father: null, mother: null },
    { id: "undrawn1", name: "Z", by: 1830 }, /* a row with no line is not drawn */
  ],
};
const sky = H.buildSky(tree);
eq("four stars: the living row, the placeholder and the undrawn row are not in the sky", sky.n, 4);
eq("the caption says how many, in how many lines, and what size means", sky.caption, "4 people in 3 research lines; the brightest are the best documented.");
eq("no star carries a name", sky.stars.every((s) => Object.keys(s).every((k) => !/name|given|sur/i.test(k))), true);
ok("the sky's paths hold no text", sky.paths.every((p) => /^[Mhm0-9 \-.]+$/.test(p.d)));
eq("generations: a is 0, b is 1, c is 2", Object.fromEntries(sky.stars.filter((s) => "abc".includes(s.id)).map((s) => [s.id, s.g])), { a: 0, b: 1, c: 2 });
eq("score counts a source, a recorded birth, a recorded death, a read parent link", [H.skyScore(person("q", { srcs: [{}], father: "x" })), H.skyScore(person("q", { gaps: [{ k: "birth_year" }, { k: "death_year" }] })), H.skyScore(person("q", { father: "x", gaps: [{ k: "parent_index" }] }))], [4, 0, 2]);
const withBad = (extra) => ({ ...tree, people: [...tree.people, extra] });
throws("a drawn person born after 1920 with no death year stops the build", () => H.buildSky(withBad(person("young", { by: 1935, dy: null }))), /possibly living/);
throws("a star not in the tree file stops the build", () => H.assertSkySafe([{ id: "ghost" }], tree), /not in the tree file/);
throws("a living row cannot be a star", () => H.assertSkySafe([{ id: "liv1" }], tree), /living/);
throws("a placeholder cannot be a star", () => H.assertSkySafe([{ id: "ph1" }], tree), /placeholder/);
throws("a person on the archive's own living list cannot be a star", () => H.buildSky(tree, { livingIds: ["b"] }), /living list/);
eq("born 1920 with no death year is the line: allowed", (() => { try { H.buildSky(withBad(person("e", { by: 1920, dy: null }))); return "ok"; } catch (e) { return e.message; } })(), "ok");
eq("born 1921 with no death year is not", (() => { try { H.buildSky(withBad(person("e", { by: 1921, dy: null }))); return "ok"; } catch (e) { return "threw"; } })(), "threw");
/* a big sky stays small: 2,000 people, seven lines */
const big = { lines: Array.from({ length: 7 }, (_, i) => ({ sur: "L" + i })), people: Array.from({ length: 2000 }, (_, i) => person("p" + i, { line: i % 7, father: i > 5 ? "p" + (i % 5) : null, srcs: i % 3 ? [{}] : [] })) };
const bs = H.buildSky(big);
ok(`2,000 stars draw in under 20 KB of path (${bs.paths.reduce((a, p) => a + p.d.length + 70, 0)} bytes)`, bs.paths.reduce((a, p) => a + p.d.length + 70, 0) < 20000);
ok("every star lies inside the picture", bs.stars.every((s) => s.x >= 0 && s.x <= bs.W && s.y >= 0 && s.y <= bs.H));

/* ---- CANVAS ---- */
const cf = H.canvasFacts([{ gen: 1, born: "1750", place: "Mione", spouse: null, children: [{}], hisSiblings: [] }, { gen: 2, born: "1787", place: "Gologorica", spouse: "W", children: [], hisSiblings: [{}, {}], weak: true }, { gen: 3, living: true, born: "1990", place: "Brisbane", spouse: "V" }]);
eq("canvas caption", cf.caption, "The direct line, 3 generations; add cousins a click at a time.");
eq("a living generation has no year and no place", [cf.gens[2].born, cf.gens[2].place], ["", ""]);
eq("a year is taken out of a date", H.canvasFacts([{ gen: 1, born: "12 May 1863" }]).gens[0].born, "1863");

/* ---- PLAN ---- */
const qs = [
  { q: "Who was Koka, David's grandfather's second wife?", status: "open" },
  { q: "Where was this family between Senj and Johannesburg?", status: "open" },
  { q: "Is the Gračišće house the one at Gologorica?", status: "blocked" },
  { q: "Was Carlo born in 1809 or 1810?", status: "open" },
  { q: "Did the Dalmatian Franceschi relate to us?", status: "open" },
  { q: "Who built the chapel?", status: "answered" },
  { q: "What is in box 2?", status: "open" },
  { q: "Where are the charters?", status: "open" },
];
const pf = H.planFacts(qs);
eq("the first three open questions that name no author and no 'us'", pf.chosen.map((c) => c.q), ["Where was this family between Senj and Johannesburg?", "Was Carlo born in 1809 or 1810?", "What is in box 2?"]);
eq("plan counts", [pf.stillOpen, pf.blocked], [6, 1]);
eq("plan caption says what is open and what comes first", pf.caption, "Where to look next: 6 questions open and 1 blocked. First in line: Where was this family between Senj and Johannesburg?");
eq("no open questions: no claim", H.planFacts([]).caption, "No open questions are recorded.");
eq("wrapLines fills a line, then shortens what is left", H.wrapLines("one two three four five six", 12, 2), ["one two", "three four…"]);
ok("wrapLines never runs past its width", H.wrapLines("a very long question about the registers of a small parish nobody has opened", 20, 3).every((l) => l.length <= 20));

/* ---- the component ---- */
const comp = fs.readFileSync(path.join(kit, "components", "HomeViews.astro"), "utf8");
const [, front, body] = comp.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
const markup = body.replace(/<style>[\s\S]*<\/style>/, "").replace(/<script>[\s\S]*<\/script>/, "");
const css = (body.match(/<style>([\s\S]*)<\/style>/) || [, ""])[1];
const script = (body.match(/<script>([\s\S]*)<\/script>/) || [, ""])[1];
eq("four pictures, each an svg with role=img and an aria-label", [(markup.match(/<svg[^>]*role="img"[^>]*aria-label=/g) || []).length], [4]);
ok("each svg is built once per tile (no svg without a role=img outside the four)", (markup.match(/<svg /g) || []).length === 4);
ok("the three tool links open in a new tab, safely", /target: "_blank", rel: "noopener"/.test(markup));
ok("the plan link is the archive's own page and does not open a new tab", /k === "plan" \? \{\}/.test(markup));
ok("an unknown archive key stops the build", /throw new Error\(`HomeViews: "\$\{archive\}" is not an archive key/.test(front));
ok("a missing planHref stops the build", /throw new Error\("HomeViews: planHref is required/.test(front));
ok("the sky is built by buildSky, which checks it", /buildSky\(tree, \{ livingIds \}\)/.test(front));
ok("the coast comes from storymap.js (not copied)", /import \{ buildMap \} from "\.\.\/lib\/storymap\.js"/.test(front));
ok("nothing is fetched at run time", !/fetch\(|XMLHttpRequest|import\(/.test(comp));
ok("one script, and it does nothing but the slider", (comp.match(/<script/g) || []).length === 1 && /data-hv-slide/.test(script) && !/fetch|localStorage|innerHTML/.test(script));
ok("the slider is hidden until the script shows it, and steps by moves", /hidden data-hv-slide/.test(markup) && /type="range" min="0" max=\{cf\.n\} step="1" value=\{cf\.n\}/.test(markup));
ok("the slider sits after the link, not inside it", /<\/a>\s*\{k === "compass" && cf\.n > 1 && \(\s*<div class="hv-slide"/.test(markup));
ok("the words under the pictures are in a details", /<details class="hv-words">/.test(markup));
/* every class this component writes begins hv-, in the markup and in the style block */
const mclasses = [...markup.matchAll(/class(?:Name)?=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap((m) => (m[1] ?? m[2]).replace(/\$\{[^}]*\}/g, " ").split(/\s+/)).filter(Boolean);
ok(`every class in the markup begins hv- (${new Set(mclasses).size} classes)`, mclasses.every((c) => c.startsWith("hv-")));
const sel = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]);
ok(`every class selector in the style begins hv- (${new Set(sel).size} classes)`, sel.every((c) => c.startsWith("hv-")));
ok("no class is written bare for the page to clash with", !/\bclass="(?!hv-)/.test(markup));
ok("colour is tokens with a fallback, both themes", /var\(--ink, /.test(css) && /prefers-color-scheme: dark/.test(css) && /data-theme="dark"/.test(css));
ok("the row is a scroll-snap box of its own on a phone", /\.hv-scroll \{[^}]*overflow-x: auto[^}]*scroll-snap-type: x mandatory/.test(css));
ok("the scroll box and each tile are positioned, so the visually hidden text cannot widen the page", /\.hv-scroll \{ position: relative/.test(css) && /\.hv-tile \{[^}]*position: relative/.test(css));
ok("two by two on a tablet, four across on a desktop", /min-width: 620px[\s\S]*repeat\(2,/.test(css) && /min-width: 1000px[\s\S]*repeat\(4,/.test(css));
ok("a visible focus on the link, the scroller and the slider", /\.hv-a:focus-visible/.test(css) && /\.hv-scroll:focus-visible/.test(css) && /\.hv-sl input:focus-visible/.test(css));
ok("the slider does not animate", !/transition[^;]*;[^}]*hv-slide/.test(css) && /prefers-reduced-motion: no-preference/.test(css));

console.log(bad ? `${bad} of ${n} FAILED` : `homeviews: ${n} checks ok`);
process.exit(bad ? 1 : 0);
