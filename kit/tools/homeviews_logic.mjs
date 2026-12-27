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
eq("the legs are put in order by the year each begins, whatever order they were given in (and the steps and the places follow)", (() => { const f = H.compassFacts([{ from: B, to: C, when: "1900" }, { from: A, to: B, when: "1850" }]); return [f.legs.map((l) => l.when), f.legs.map((l) => l.step), f.names, f.caption]; })(), [["1850", "1900"], [1, 2], ["Aville", "Bton", "Cburg"], "Moved 2 times between 1850 and 1900: Aville, Bton, Cburg."]);
eq("a stable sort: legs of one year keep the order they were given in", H.compassFacts([{ from: C, to: D, when: "1800" }, { from: A, to: B, when: "1800" }, { from: B, to: C, when: "1700" }]).legs.map((l) => l.when + ":" + l.to), ["1700:p1", "1800:p2", "1800:p0"]);
eq("a leg with no year goes after every dated one, in the order given", H.compassOrder([{ from: A, to: B, when: "now" }, { from: B, to: C, when: "" }, { from: C, to: D, when: "1950" }, { from: D, to: A }, { from: A, to: C, when: "1700–1710" }]).map((L) => L.when ?? "(none)"), ["1700–1710", "1950", "now", "", "(none)"]);
eq("a range is placed by the year it begins", H.compassOrder([{ from: A, to: B, when: "1787–1863" }, { from: B, to: C, when: "1800" }]).map((L) => L.when), ["1787–1863", "1800"]);
eq("sorting does not change the caller's array", (() => { const g = [{ from: A, to: B, when: "1900" }, { from: B, to: C, when: "1800" }]; H.compassFacts(g); return g.map((l) => l.when); })(), ["1900", "1800"]);
eq("the grade travels with its leg through the sort", H.compassFacts([{ from: B, to: C, when: "1900", grade: "lore" }, { from: A, to: B, when: "1850" }]).legs.map((l) => l.grade), ["doc", "lore"]);
eq("a place's short name is kept, whichever leg gives it first", H.compassFacts([{ from: A, to: B, when: "1800" }, { from: B, to: { ...A, short: "Av" }, when: "1810" }]).places.map((p) => p.short ?? null), ["Av", null]);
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
eq("the first open questions that name no author and no 'us'; the first blocked one takes the last place", pf.chosen.map((c) => c.q), ["Where was this family between Senj and Johannesburg?", "Was Carlo born in 1809 or 1810?", "Is the Gračišće house the one at Gologorica?"]);
eq("plan counts", [pf.stillOpen, pf.blocked], [6, 1]);
eq("plan caption says what is open and what comes first", pf.caption, "Where to look next: 6 questions open and 1 blocked. First in line: Where was this family between Senj and Johannesburg?");
eq("no open questions: no claim", H.planFacts([]).caption, "No open questions are recorded.");
eq("wrapLines fills a line, then shortens what is left", H.wrapLines("one two three four five six", 12, 2), ["one two", "three four…"]);
ok("wrapLines never runs past its width", H.wrapLines("a very long question about the registers of a small parish nobody has opened", 20, 3).every((l) => l.length <= 20));

/* ============ 28 DECEMBER 2026: the fixes found when HomeViews and the denser What's new went to all eight archives ============ */

/* ---- 1. plurals ---- */
eq("a line label agrees with its count: Surname family -> surname families", H.pluralize("surname family", 8), "surname families");
eq("Branch -> branches", H.pluralize("branch", 3), "branches");
eq("Line -> lines", H.pluralize("line", 7), "lines");
eq("a word that ends in a vowel and y just gains s", H.pluralize("survey", 2), "surveys");
eq("x, s and sh gain es", [H.pluralize("box", 2), H.pluralize("class", 2), H.pluralize("clash", 2)], ["boxes", "classes", "clashes"]);
eq("a count of one is the word as given", [H.pluralize("surname family", 1), H.pluralize("branch", 1)], ["surname family", "branch"]);
eq("the archive's own plural wins, for a count that is not one", [H.pluralize("sept", 4, "septs of the clan"), H.pluralize("sept", 1, "septs of the clan")], ["septs of the clan", "sept"]);
const labelled1 = (meta, nLines) => H.buildSky({ meta, lines: Array.from({ length: nLines }, (_, i) => ({ sur: "L" + i })), people: Array.from({ length: nLines }, (_, i) => person("q" + i, { line: i })) });
eq("the Orbit caption: 8 surname families, not 'familys'", labelled1({ lineLabel: "Surname family" }, 8).caption, "8 people in 8 surname families; the brightest are the best documented.");
eq("the Orbit caption: one line is singular", labelled1({ lineLabel: "Surname family" }, 1).caption, "1 person in 1 surname family; the brightest are the best documented.");
eq("the Orbit caption honours meta.lineLabelPlural", labelled1({ lineLabel: "Sept", lineLabelPlural: "Septs of the clan" }, 3).caption, "3 people in 3 septs of the clan; the brightest are the best documented.");
eq("the Orbit caption: Branch -> branches, Line -> lines", [labelled1({ lineLabel: "Branch" }, 2).caption.match(/in 2 (\w+);/)[1], labelled1({ lineLabel: "Line" }, 2).caption.match(/in 2 (\w+);/)[1]], ["branches", "lines"]);

/* ---- 5/6. the Plan ---- */
const Q = (q, status) => ({ q, ...(status ? { status } : {}) });
const many = [Q("o1", "open"), Q("o2", "open"), Q("o3", "open"), Q("o4", "open"), Q("b1", "blocked"), Q("b2", "blocked"), Q("o5", "open")];
eq("with three or more open, the first blocked question takes the third place", H.planFacts(many).chosen.map((c) => c.q + ":" + c.status), ["o1:open", "o2:open", "b1:blocked"]);
eq("the oldest blocked question is reachable behind any number of open ones", H.planFacts(Array.from({ length: 19 }, (_, i) => Q("o" + i, "open")).concat([Q("late", "blocked")])).chosen.map((c) => c.q), ["o0", "o1", "late"]);
eq("no blocked question: the first three open ones, as before", H.planFacts([Q("o1", "open"), Q("o2", "open"), Q("o3", "open"), Q("o4", "open")]).chosen.map((c) => c.q), ["o1", "o2", "o3"]);
eq("fewer than three open: open and blocked in the archive's own order", H.planFacts([Q("b1", "blocked"), Q("o1", "open"), Q("o2", "open"), Q("o3", "open")].slice(0, 3)).chosen.map((c) => c.q), ["b1", "o1", "o2"]);
eq("a blocked question that is skipped (names the owner) is not brought in", H.planFacts([Q("o1", "open"), Q("o2", "open"), Q("o3", "open"), Q("Did we ask David?", "blocked")]).chosen.map((c) => c.q), ["o1", "o2", "o3"]);
eq("a question with no status counts as open (Luwinski keeps no grades)", [H.planFacts([Q("a"), Q("b"), Q("c")]).chosen.map((c) => c.status), H.planFacts([Q("a"), Q("b")]).stillOpen], [["open", "open", "open"], 2]);
eq("a question with an empty status or only a `state` counts too", H.planFacts([{ q: "a", status: "" }, { q: "b", state: "open" }, { q: "c", state: "blocked" }, { q: "d", status: "answered" }]).caption, "Where to look next: 2 questions open and 1 blocked. First in line: a");
eq("the caption drops a blocked clause that is 0", H.planFacts([Q("a", "open"), Q("b", "open")]).caption, "Where to look next: 2 questions open. First in line: a");
eq("the caption drops an open clause that is 0", H.planFacts([Q("a", "blocked"), Q("b", "blocked")]).caption, "Where to look next: 2 questions blocked. First in line: a");
eq("one of each reads in the singular", H.planFacts([Q("a", "open"), Q("b", "blocked")]).caption, "Where to look next: 1 question open and 1 blocked. First in line: a");
eq("19 open and none blocked never prints 'and 0 blocked'", H.planFacts(Array.from({ length: 19 }, (_, i) => Q("q" + i, "open"))).caption, "Where to look next: 19 questions open. First in line: q0");
eq("the words list's tally drops a zero too", [H.planFacts([Q("a", "open")]).tally, H.planFacts([Q("a", "blocked")]).tally, H.planFacts([Q("a", "open"), Q("b", "blocked")]).tally], ["1 open", "1 blocked", "1 open and 1 blocked"]);
eq("every open question skipped: the counts are still told", H.planFacts([Q("David's mother", "open")]).caption, "Where to look next: 1 question open.");

/* ---- 9. skipNames ---- */
const sk = H.skipWith(["Zebediah", "Žarko", "A.B."]);
ok("skipNames: a made-up name is matched, any case, as a whole word", sk.test("Where did zebediah live?") && sk.test("ZEBEDIAH?") && !sk.test("Zebediahs farm") && !sk.test("the Zebediahville registers"));
ok("skipNames: a name with an accent or a dot works (Unicode word edges, escaped)", sk.test("Was Žarko born here?") && sk.test("The A.B. letters") && !sk.test("The AxB letters"));
ok("skipNames adds to the default skip, it does not replace it", sk.test("What did we find?") && sk.test("Is David the son?"));
eq("no names: the default skip itself", H.skipWith([]), H.SKIP_DEFAULT);
eq("a question naming a made-up living person is left out, and the rest keep their place", H.planFacts([Q("Who was Zebediah's wife?", "open"), Q("Where is the register?", "open")], 3, H.skipWith(["Zebediah"])).chosen.map((c) => c.q), ["Where is the register?"]);
eq("the default skip does not know the name", H.planFacts([Q("Who was Zebediah's wife?", "open")]).chosen.length, 1);
ok("the name is never printed: not in the plan's data", !JSON.stringify(H.planFacts([Q("Who was Zebediah's wife?", "open"), Q("Where is the register?", "open")], 3, H.skipWith(["Zebediah"]))).includes("Zebediah"));

/* ---- 7. compass order, 8. labels and the optional frame ---- */
ok("a label is cut at 22 characters, not 16", H.labelText({ name: "Smokvica Krmpotska (Bakar)" }).length <= 22 && H.labelText({ name: "Smokvica Krmpotska" }) === "Smokvica Krmpotska");
eq("a place's `short` name wins", H.labelText({ name: "Graaff-Reinet, Eastern Cape, South Africa", short: "Graaff-Reinet" }), "Graaff-Reinet");
eq("' di ' still cuts a name when there is no short one", H.labelText({ name: "Mione di Ovaro" }), "Mione");
eq("a short name is itself kept within 22", H.labelText({ name: "x", short: "A very long short name indeed" }).length <= 22, true);
const W640 = 640, H400 = 400;
const itemsAt = (pts) => pts.map(([x, y, text]) => ({ x, y, text }));
const box = (l, text) => { const w = text.length * 11.5; return l.anchor === "end" ? [l.x - w, l.y - 19, l.x, l.y + 6] : [l.x, l.y - 19, l.x + w, l.y + 6]; };
const overlaps = (a, b) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
eq("a name with nothing near it goes where it always did (above and to the right; to the left near the right-hand edge)", H.placeLabels(itemsAt([[100, 200, "Aville"], [560, 200, "Bton"]]), W640, H400), [{ x: 111, y: 191, anchor: "start" }, { x: 549, y: 191, anchor: "end" }]);
const near = H.placeLabels(itemsAt([[300, 200, "Fremantle"], [320, 205, "Brisbane"]]), W640, H400);
ok("two names that would overlap are pushed apart (Fremantle / Brisbane)", !overlaps(box(near[0], "Fremantle"), box(near[1], "Brisbane")));
ok("the first keeps its place; the later one moves", near[0].x === 311 && near[0].y === 191 && (near[1].x !== 331 || near[1].y !== 196));
const crowd = H.placeLabels(itemsAt([[200, 100, "Fremantle"], [215, 104, "Lady Grey"], [230, 100, "Graaff-Reinet"], [245, 106, "Smokvica Krmpotska"], [260, 102, "Gologorica"]]), W640, H400);
ok("five crowded European-style names: every box stays inside the picture", crowd.every((l, i) => { const b = box(l, ["Fremantle", "Lady Grey", "Graaff-Reinet", "Smokvica Krmpotska", "Gologorica"][i]); return b[0] >= 2 && b[2] <= W640 - 2 && b[1] >= 2 && b[3] <= H400 - 2; }));
ok("a name at the very edge is slid back inside", (() => { const l = H.placeLabels(itemsAt([[5, 4, "Smokvica Krmpotska"]]), W640, H400)[0]; const b = box(l, "Smokvica Krmpotska"); return b[0] >= 2 && b[1] >= 2; })());
eq("deterministic: the same places give the same labels", JSON.stringify(H.placeLabels(itemsAt([[300, 200, "Fremantle"], [320, 205, "Brisbane"]]), W640, H400)), JSON.stringify(near));

/* the optional frame="main" is OFF by default and the default frame is the one that was drawn before this change (numbers worked from the old code on the same input) */
const plc = (name, lat, lon) => ({ name, lat, lon });
const FAR = [plc("Mione di Ovaro", 46.4, 12.9), plc("Gologorica", 45.2, 13.9), plc("Trieste", 45.65, 13.77), plc("Senj", 44.99, 14.9), plc("Johannesburg", -26.2, 28.05), plc("Brisbane", -27.47, 153.03)].map((p, i) => ({ id: "p" + i, ...p }));
eq("the default frame, byte for byte as before (six places, one on the far side of the world)", H.compassFrame(FAR, 1.6), { west: -6.7, east: 172.6, south: -45.8, north: 64.8, projection: "equirectangular" });
eq("the default frame, byte for byte as before (four close places)", H.compassFrame(FAR.slice(0, 4), 1.6), { west: 11.8, east: 16, south: 44.8, north: 46.6, projection: "equirectangular" });
const split = H.compassSplit(FAR);
eq("frame=main: the main cluster is the four near places; the far two are Johannesburg and Brisbane", [split.main.map((p) => p.name), split.far.map((p) => p.name)], [["Mione di Ovaro", "Gologorica", "Trieste", "Senj"], ["Johannesburg", "Brisbane"]]);
eq("frame=main with no far place changes nothing: the split is every place", H.compassSplit(FAR.slice(0, 4)).far.length, 0);
eq("frame=main with two places never splits", H.compassSplit(FAR.slice(3, 5)).far.length, 0);
eq("a long chain of ordinary links is not cut (each link is near the median)", H.compassSplit([0, 1, 2, 3, 4, 5].map((i) => ({ id: "c" + i, ...plc("C" + i, 40 + i * 3, 10 + i * 4) }))).far.length, 0);
{
  /* the scene: what the Compass svg draws, as data. Without the prop it is what the component drew before. */
  const mg = await import(pathToFileURL(path.join(kit, "lib", "mapgeom.js")).href);
  const legsIn = [[FAR[0], FAR[1], "1711"], [FAR[1], FAR[2], "1787–1863"], [FAR[2], FAR[3], "1860"], [FAR[3], FAR[4], "1890"], [FAR[4], FAR[5], "1926"]].map(([from, to, when]) => ({ from: { name: from.name, lat: from.lat, lon: from.lon }, to: { name: to.name, lat: to.lat, lon: to.lon }, when }));
  const cfx = H.compassFacts(legsIn);
  const frameAll = H.compassFrame(cfx.places, 1.6), P = mg.makeProjection(frameAll, 640);
  const a0 = H.compassScene(cfx, P), a1 = H.compassScene(cfx, P, {}), a2 = H.compassScene(cfx, P, { frame: "all" }), a3 = H.compassScene(cfx, P, { frame: undefined });
  eq("frame prop absent, undefined or 'all': the same scene, byte for byte", [JSON.stringify(a1), JSON.stringify(a2), JSON.stringify(a3)], [JSON.stringify(a0), JSON.stringify(a0), JSON.stringify(a0)]);
  /* the old component's arithmetic, written out here: the curve of legCurve at bend 0.13 between the projected places, a dot at the projected place rounded to a tenth */
  const old = cfx.places.map((p) => ({ ...p, x: P.X(p.lon), y: P.Y(p.lat) })), at = (id) => old.find((p) => p.id === id);
  eq("the default legs are the old curves", a0.legs.map((L) => L.d), cfx.legs.map((L) => mg.legCurve(at(L.from), at(L.to), 0.13).d));
  eq("the default dots are the old dots", a0.dots.map((d) => [d.x, d.y, d.step]), cfx.places.map((p) => [Math.round(at(p.id).x * 10) / 10, Math.round(at(p.id).y * 10) / 10, Math.min(...cfx.legs.filter((L) => L.to === p.id).map((L) => L.step), 99) === 99 ? 0 : Math.min(...cfx.legs.filter((L) => L.to === p.id).map((L) => L.step))]));
  eq("the default draws no arrow and has no far place", [a0.arrows.length, a0.far.length, a0.mode], [0, 0, "all"]);
  const mainFrame = H.compassFrame(H.compassSplit(cfx.places).main, 1.6), Pm = mg.makeProjection(mainFrame, 640);
  const m = H.compassScene(cfx, Pm, { frame: "main" });
  eq("frame=main: the far places are not drawn as dots", m.dots.map((d) => d.id), ["p0", "p1", "p2", "p3"]);
  eq("frame=main: the leg to Johannesburg is one arrow, the leg Johannesburg to Brisbane is not drawn, three legs stay curves", [m.arrows.length, m.legs.length, m.far], [1, 3, ["Johannesburg", "Brisbane"]]);
  ok("frame=main: the arrow ends on the picture's edge and names the far place", m.arrows[0].text === "Johannesburg" && m.arrows[0].ex >= 11.9 && m.arrows[0].ex <= 628.1 && m.arrows[0].ey >= 11.9 && m.arrows[0].ey <= Pm.H - 11.9 && (m.arrows[0].ex > 600 || m.arrows[0].ex < 40 || m.arrows[0].ey < 40 || m.arrows[0].ey > Pm.H - 40));
  ok("frame=main: the arrow's name is inside the picture", (() => { const l = m.arrows[0].label, b = box(l, l.text); return b[0] >= 2 && b[2] <= 638 && b[1] >= 2 && b[3] <= Pm.H - 2; })());
  eq("frame=main, no far place: the scene is the default scene", JSON.stringify(H.compassScene(H.compassFacts(legsIn.slice(0, 3)), mg.makeProjection(H.compassFrame(H.compassFacts(legsIn.slice(0, 3)).places, 1.6), 640), { frame: "main" })), JSON.stringify(H.compassScene(H.compassFacts(legsIn.slice(0, 3)), mg.makeProjection(H.compassFrame(H.compassFacts(legsIn.slice(0, 3)).places, 1.6), 640))).replace('"mode":"all"', '"mode":"main"'));
}

/* ---- 10. the Orbit of a tree file that cites no source ---- */
const noSrc = (id, o = {}) => person(id, { srcs: [], ...o });
const bare = { meta: { lineLabel: "Line" }, lines: [{ sur: "A" }], people: [
  noSrc("r", { by: 1700, dy: 1760 }),
  noSrc("s", { father: "r", by: 1730, dy: 1790 }),                                         /* birth, death, parent: all three */
  noSrc("t", { father: "s", by: 1760, dy: null, gaps: [{ k: "death_year" }] }),             /* birth and parent */
  noSrc("u", { father: "t", by: 1790, dy: null, gaps: [{ k: "death_year" }, { k: "parent_index" }] }), /* birth only */
  noSrc("v", { by: null, dy: null, gaps: [{ k: "birth_year" }, { k: "death_year" }] }),     /* nothing */
] };
eq("a file with no source for anyone is known as one", H.treeHasSources(bare.people), false);
eq("one cited source anywhere and the file is not", H.treeHasSources([...bare.people, person("w", { srcs: [{ t: "x" }] })]), true);
const bsky = H.buildSky(bare);
eq("srcs empty everywhere: the best documented person reaches the top of the 0 to 4 scale", Math.max(...bsky.stars.map((s) => s.score)), 4);
eq("srcs empty everywhere: three things, rescaled to 0, 1, 3, 4", Object.fromEntries(bsky.stars.map((s) => [s.id, s.score])), { r: 3, s: 4, t: 3, u: 1, v: 0 });
eq("with sources cited somewhere the old four-point score is untouched", Object.fromEntries(H.buildSky({ ...bare, people: [...bare.people, person("w", { line: 0, srcs: [{ t: "x" }] })] }).stars.filter((s) => "rstuv".includes(s.id)).map((s) => [s.id, s.score])), { r: 2, s: 3, t: 2, u: 1, v: 0 });
eq("the rescale needs no change to the single-person score used elsewhere", [H.skyScore(noSrc("q", { father: "x" })), H.skyScore(noSrc("q", { father: "x" }), false)], [3, 4]);
eq("srcs empty: 'well documented' is all three of the three that exist (a score of 4), not two", [bsky.good, bsky.hasSrc, bsky.lines[0].good], [1, false, 1]);
ok("srcs empty: the brightest stars are drawn (a path of score 4 exists)", bsky.paths.some((p) => p.score === 4));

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
ok("the frame prop is off by default and the Kit's own split decides what is far", /frame: frameMode = "all"/.test(front) && /frameMode === "main" \? compassSplit\(cf\.places\) : null/.test(front));
ok("skipNames reaches the plan through skipWith, and is never written into the markup", /planFacts\(questions, 3, skipWith\(skipNames, skip\)\)/.test(front) && !/skipNames/.test(markup));
ok("the Compass is drawn from the scene (legs, arrows, dots), in the order the Kit sorted them", /compassScene\(cf, cmap\.P/.test(front) && /scene\.legs\.map/.test(markup) && /scene\.dots\.map/.test(markup));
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
ok("a paper fallback steps through --panel and --bg: no bare #fff (the Canvas and Plan tiles were white in a dark archive with no --paper)", /var\(--paper, var\(--panel, var\(--bg, #fff\)\)\)/.test(css) && !/var\(--paper, #fff\)/.test(css) && (css.match(/var\(--paper,/g) || []).length === (css.match(/var\(--paper, var\(--panel, var\(--bg, #fff\)\)\)/g) || []).length);
ok("no literal colour is a fallback that reads in one theme only: every hex in the style block is a theme pair (--hv-*), the last step of the paper chain, or a tool colour", (() => {
  const body = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const hexes = [...body.matchAll(/(var\([^()]*?,\s*)?(#[0-9A-Fa-f]{3,8})/g)];
  return hexes.every((m) => { const ctx = body.slice(Math.max(0, m.index - 40), m.index + 20); return !m[1] || /--bg, #fff/.test(ctx) ; });
})());
ok("a name of the sky's line colours falls back to a light and a dark value", /--hv-s0: #1F5C6B/.test(css) && /--hv-s0: #6FB8C8/.test(css) && /\.hv-star0 \{ stroke: var\(--accent, var\(--hv-s0\)\)/.test(css));
ok("colour is tokens with a fallback, both themes", /var\(--ink, /.test(css) && /prefers-color-scheme: dark/.test(css) && /data-theme="dark"/.test(css));
ok("the row is a scroll-snap box of its own on a phone", /\.hv-scroll \{[^}]*overflow-x: auto[^}]*scroll-snap-type: x mandatory/.test(css));
ok("the scroll box and each tile are positioned, so the visually hidden text cannot widen the page", /\.hv-scroll \{ position: relative/.test(css) && /\.hv-tile \{[^}]*position: relative/.test(css));
ok("two by two on a tablet, four across on a desktop", /min-width: 620px[\s\S]*repeat\(2,/.test(css) && /min-width: 1000px[\s\S]*repeat\(4,/.test(css));
ok("a visible focus on the link, the scroller and the slider", /\.hv-a:focus-visible/.test(css) && /\.hv-scroll:focus-visible/.test(css) && /\.hv-sl input:focus-visible/.test(css));
ok("the slider does not animate", !/transition[^;]*;[^}]*hv-slide/.test(css) && /prefers-reduced-motion: no-preference/.test(css));

console.log(bad ? `${bad} of ${n} FAILED` : `homeviews: ${n} checks ok`);
process.exit(bad ? 1 : 0);
