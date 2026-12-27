// node kit/tools/pulse_logic.mjs : the pulse (lib/pulse.js, behind the ribbon and /whats-new/) held to cases written from the real shapes the
// eight archives keep their logs in (ISO dates, long month names, undated record years, a leading _note row, status for outcome), and the
// rules shown to bite: a copy of the library with one rule broken must fail the case that rule exists for.
import fs from "fs"; import os from "os"; import path from "path"; import { fileURLToPath, pathToFileURL } from "url";
const here = path.dirname(fileURLToPath(import.meta.url));
const libPath = path.join(here, "..", "lib", "pulse.js");
let bad = 0, n = 0;
const ok = (label, cond, detail) => { n++; if (!cond) { bad++; console.log("  FAIL  " + label + (detail ? "\n         " + detail : "")); } else console.log("  ok    " + label); };

const TODAY = "2026-11-11";
/* each case: the archive's rows, and what the pulse must show; `id` names the rule it guards */
const CASES = [
  { id: "iso-and-note", searched: [{ _note: "a note to the reader" }, { src: "A", what: "baptisms", when: "2026-11-10", outcome: "yield" }, { src: "B", what: "burials", when: "2026-11-10", outcome: "nothing" }],
    want: (p) => p.entries.length === 2 && p.days.length === 1 && p.days[0].research.length === 2 && p.days[0].found === 1 && p.counts.logged === 2 },
  { id: "long-month", searched: [{ src: "A", what: "x", when: "27 September 2026", outcome: "yield" }, { src: "A", what: "y", when: "Sept 2026", outcome: "partial" }],
    want: (p) => p.entries.length === 2 && p.days.length === 2 && p.days[0].exact === true && p.days[1].exact === false },
  { id: "record-year-is-not-a-date", searched: [{ when: "1814", what: "a record year", outcome: "found" }, { when: "2024", what: "a bare year", outcome: "found" }, { when: "Arienzo 1890–1900: the printed tavolae", what: "x", outcome: "found" }],
    want: (p) => p.entries.length === 0 && p.days.length === 0 },
  { id: "future-date", searched: [{ when: "2027-03-01", what: "typo", outcome: "yield" }], want: (p) => p.entries.length === 0 },
  /* a work date is the researcher's LOCAL day; the build day (`today`) is UTC. One day ahead is real (Australia is UTC+10/11), two is a typo (12 Nov 2026) */
  { id: "today-kept", searched: [{ when: "2026-11-11", what: "x", outcome: "yield" }], want: (p) => p.entries.length === 1 && p.latest === "2026-11-11" },
  { id: "one-day-ahead-kept", searched: [{ when: "2026-11-12", what: "x", outcome: "yield" }, { when: "12 Nov 2026", what: "y", outcome: "nothing" }],
    want: (p) => p.entries.length === 2 && p.latest === "2026-11-12" && p.days.length === 1 && p.days[0].iso === "2026-11-12" },
  { id: "two-days-ahead-dropped", searched: [{ when: "2026-11-13", what: "x", outcome: "yield" }, { when: "13 Nov 2026", what: "y", outcome: "yield" }],
    want: (p) => p.entries.length === 0 && p.latest === "" },
  { id: "invalid-date-dropped", searched: [{ when: "2026-13-01", what: "month 13", outcome: "yield" }, { when: "tomorrow", what: "a word", outcome: "yield" }, { when: "", what: "empty", outcome: "yield" }, { what: "no date", outcome: "yield" }, { when: "32 Nov 2026", what: "day 32", outcome: "yield" }],
    want: (p) => p.entries.length === 0 && p.counts.logged === 5 },
  { id: "corrections-one-day-ahead", searched: [], corrections: [{ date: "2026-11-12", what: "ahead by one" }, { date: "2026-11-13", what: "ahead by two" }, { date: "2026-11-11", what: "today" }],
    want: (p) => p.entries.length === 2 && !p.entries.some((e) => e.iso === "2026-11-13") && p.days[0].iso === "2026-11-12" && p.days[0].corrections.length === 1 },
  /* the seven days count back from `latest` (the newest work date), so a row a day ahead is the newest day and is in the week */
  { id: "week-window-with-day-ahead", searched: [{ when: "2026-11-12", what: "a", outcome: "yield" }, { when: "2026-11-06", what: "b", outcome: "yield" }, { when: "2026-11-05", what: "c", outcome: "yield" }, { when: "2026-11-12", what: "d", outcome: "nothing" }],
    want: (p) => p.latest === "2026-11-12" && p.weekFrom === "2026-11-06" && p.week.found === 2 && p.week.nil === 1 && p.total.found === 3 },
  /* o.today overrides the build day, and the day after it is computed across month, year and leap-day ends */
  { id: "today-override", today: "2026-11-30", searched: [{ when: "2026-12-01", what: "next month, one day ahead", outcome: "yield" }, { when: "2026-12-02", what: "two ahead", outcome: "yield" }, { when: "2026-11-11", what: "past", outcome: "yield" }],
    want: (p) => p.entries.length === 2 && p.latest === "2026-12-01" },
  { id: "today-override-year-end", today: "2026-12-31", searched: [{ when: "2027-01-01", what: "new year, one day ahead", outcome: "yield" }, { when: "2027-01-02", what: "two ahead", outcome: "yield" }],
    want: (p) => p.entries.length === 1 && p.latest === "2027-01-01" },
  { id: "today-override-leap-day", today: "2028-02-28", searched: [{ when: "2028-02-29", what: "leap day", outcome: "yield" }, { when: "2028-03-01", what: "two ahead", outcome: "yield" }],
    want: (p) => p.entries.length === 1 && p.latest === "2028-02-29" },
  { id: "status-for-outcome", searched: [{ when: "2026-11-01", scope: "a scope", status: "found" }, { when: "2026-11-01", scope: "b", outcome: "no Falco" }, { when: "2026-11-01", scope: "c", status: "outstanding" }],
    want: (p) => p.entries.length === 2 && p.entries.filter((e) => e.kind === "nil").length === 1 },
  { id: "corrections-by-date", searched: [], corrections: { rows: [{ date: "2026-11-09", what_was_said: "a claim withdrawn" }, { what: "undated" }] },
    want: (p) => p.entries.length === 1 && p.cards.length === 1 && p.cards[0].type === "corrected" && p.counts.corrections === 2 },
  { id: "source-name-link-group", searched: [
      { source: "Antenati — Linguaglossa, Nati 1887", scope: "annual index read", when: "2026-11-11", outcome: "done", status: "done", url: "https://antenati.cultura.gov.it/x", pages: "48-49" },
      { src: "Antenati — Nati 1888", what: "act 3", when: "2026-11-11", outcome: "nothing", href: "/searched/" },
      { src: "FamilySearch full text, Aguada", what: "burials", when: "2026-11-11", outcome: "nothing", urls: ["https://www.familysearch.org/ark:/61903/3:1:X"] }],
    outcomeMap: { done: "found" },
    want: (p) => { const d = p.days[0]; return d.groups.length === 2 && d.groups.find((g) => g.name === "Antenati").rows.length === 2
      && d.used === " — used FamilySearch full text and Antenati"
      && p.entries.find((e) => e.src.startsWith("Antenati — Ling")).ext === "https://antenati.cultura.gov.it/x"
      && p.entries.find((e) => e.src.startsWith("Antenati — Nati")).ext === ""
      && p.entries.find((e) => e.provider === "FamilySearch full text").ext.startsWith("https://www.familysearch.org/")
      && p.entries.find((e) => e.src.startsWith("Antenati — Ling")).title.startsWith("Antenati — Linguaglossa"); } },
  /* DEEP LINKS (22 November 2026): an ev entry's third item is a phrase from the page, sent as a text fragment so the link lands on the change, not the top of the page */
  { id: "deep-link-phrase", searched: [
      { src: "A", what: "w", when: "2026-11-10", outcome: "found", ev: [["/gologorica-line/", "Gologorica", "Škopljak, in Gračišće - 27 houses & 174"], ["/places/#vodnjan", "Vodnjan", "Domenica Manzin"], ["/places/", "Places", "ab"], ["/x/", "X", ""], ["/y/", "Y"]] },
      { src: "B", what: "w2", when: "2026-11-10", outcome: "found", ev: [["/p/", "P", "one phrase"], ["/p/", "P again", "another phrase"], ["/p/", "P dupe", "one phrase"]] }],
    want: (p) => {
      const a = p.entries.find((e) => e.src === "A"), b = p.entries.find((e) => e.src === "B");
      const enc = "%C5%A0kopljak%2C%20in%20Gra%C4%8Di%C5%A1%C4%87e%20%2D%2027%20houses%20%26%20174";
      return a.story === "/gologorica-line/#:~:text=" + enc && a.href === a.story
        && JSON.stringify(a.updated.pages.map((x) => x[0])) === JSON.stringify(["/gologorica-line/#:~:text=" + enc, "/places/#vodnjan:~:text=Domenica%20Manzin", "/places/", "/x/", "/y/"])
        && b.updated.pages.length === 2 && b.story === "/p/#:~:text=one%20phrase"; } },
  { id: "empty", searched: undefined, want: (p) => p.entries.length === 0 && p.days.length === 0 && p.latest === "" && p.cards.length === 0 },
];
const TILES = (lib) => lib.tiles({ counts: { people: 0, sources: 5, logged: 3, walked: 0, corrections: 0, done: 2, open: 1 } }).map((t) => t[1]).join(",");

const ALL = (n) => ({ counts: { people: n, sources: n, logged: n, walked: n, corrections: n, done: n, open: 0 } });
const ONES = (lib) => lib.tiles(ALL(1)).map((t) => t[0] + " " + t[1]).join(",");
const TWOS = (lib) => lib.tiles(ALL(2)).map((t) => t[0] + " " + t[1]).join(",");

async function failing(lib) {
  const out = [];
  for (const c of CASES) {
    let p; try { p = lib.buildPulse({ searched: c.searched, corrections: c.corrections, outcomeMap: c.outcomeMap, today: c.today || TODAY }); } catch (e) { out.push(c.id); continue; }
    if (!c.want(p)) out.push(c.id);
  }
  if (TILES(lib) !== "searches,tasks done,sources") out.push("tiles-hide-zero");
  /* the name agrees with the figure: "1 books walked" was printed on /whats-new/ (28 December 2026) */
  if (ONES(lib) !== "1 person,1 search,1 book walked,1 correction,1 task done,1 source" || TWOS(lib) !== "2 people,2 searches,2 books walked,2 corrections,2 tasks done,2 sources") out.push("tiles-plural");
  return out;
}
const real = await import(pathToFileURL(libPath).href);
const fails = await failing(real);
ok("the real library passes every case (" + (CASES.length + 2) + ")", fails.length === 0, fails.join(", "));
for (const c of CASES) ok("case " + c.id, !fails.includes(c.id));

/* with no o.today the build day is now, in UTC: a row dated tomorrow-UTC is kept, one dated the day after that is not (this is the line the Falco rows hit) */
{
  const iso = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const p = real.buildPulse({ searched: [{ when: iso(1), what: "a", outcome: "yield" }, { when: iso(2), what: "b", outcome: "yield" }, { when: iso(0), what: "c", outcome: "yield" }] });
  /* (a build that straddles 00:00 UTC while this runs could move the day by one; the dates were taken a moment before the build) */
  ok("no o.today: the UTC day, tomorrow and the day after (kept, kept, dropped)", p.entries.length === 2 && p.latest === iso(1), p.entries.length + " entries, latest " + p.latest);
}
ok("dayAfter: month, year and leap-day ends", real.dayAfter("2026-11-30") === "2026-12-01" && real.dayAfter("2026-12-31") === "2027-01-01" && real.dayAfter("2028-02-28") === "2028-02-29" && real.dayAfter("2026-02-28") === "2026-03-01");

/* WHO a finding is for (14 November 2026): the row's `for` ["/path/", "Name"], once each in order, local paths only, a name each; `nobody: true` only when no person is listed */
{
  const T = "2026-11-13";
  const row = (x) => ({ when: "2026-11-13", what: "w", outcome: "found", ...x });
  const pe = (x) => real.buildPulse({ searched: [row(x)], today: T }).entries[0].people;
  const q = pe({ for: [["/person/a/", "Ann"], ["/person/b/", " Bea "], ["/person/a/", "Ann again"], ["//evil.example/", "X"], ["https://x.example/", "Y"], ["/person/c/", ""], ["/person/d/"], "junk", null] });
  ok("people: valid local entries, once each, in order, trimmed; external, nameless and malformed entries dropped", JSON.stringify(q.list) === JSON.stringify([["/person/a/", "Ann"], ["/person/b/", "Bea"]]) && q.nobody === false, JSON.stringify(q));
  ok("people: nobody:true is kept when no one is listed", pe({ nobody: true }).nobody === true && pe({ nobody: true }).list.length === 0);
  ok("people: a listed person beats nobody:true (never both)", pe({ for: [["/person/a/", "Ann"]], nobody: true }).nobody === false);
  ok("people: nobody must be exactly true", pe({ nobody: "yes" }).nobody === false && pe({}).list.length === 0 && pe({ for: "Ann" }).list.length === 0);
  const pc = real.buildPulse({ searched: [], corrections: [{ when: "2026-11-13", what: "fixed" }], today: T }).entries[0];
  ok("people: a correction entry carries an empty people (the component reads it)", pc.people && pc.people.list.length === 0 && pc.people.nobody === false);
}

/* VERSION 3 (28 December 2026): the fields the new What's new parts read: chips, tags, pages, snapshots, and the living guard */
{
  const T = "2026-12-20";
  const bp = (o) => real.buildPulse({ today: T, ...o });
  const liv = { paths: ["/people/ada/"], slugs: ["ada"], names: ["Jane Living"], cutoffYear: 1946 };
  const R = (x) => ({ when: "2026-12-19", what: "w", outcome: "found", ...x });
  const e0 = (o) => bp(o).entries[0];
  ok("v3: a correction row's wasChip and nowChip reach the entry, plain and clipped to 70", (() => { const e = e0({ corrections: [{ when: "2026-12-19", what: "x", wasChip: "the tree says 1887", nowChip: "r".repeat(120) }] }); return e.wasChip === "the tree says 1887" && e.nowChip.length <= 71; })());
  ok("v3: no chips when the row has none (the card stays as it was)", e0({ corrections: [{ when: "2026-12-19", what: "x" }] }).wasChip === "" && e0({ corrections: [{ when: "2026-12-19", what: "x" }] }).nowChip === "");
  ok("v3: a chip with a year on or after the living line is dropped when `living` is given, kept when it is not", e0({ corrections: [{ when: "2026-12-19", what: "x", wasChip: "born 1962", nowChip: "born 1963" }], living: liv }).wasChip === "" && e0({ corrections: [{ when: "2026-12-19", what: "x", wasChip: "born 1962", nowChip: "born 1963" }] }).wasChip === "born 1962");
  ok("v3: a chip that names a withheld person is dropped, and so is its partner (say both, or neither)", (() => { const e = e0({ corrections: [{ when: "2026-12-19", what: "x", wasChip: "Jane Living", nowChip: "the register says Ada" }], living: liv }); return e.wasChip === "" && e.nowChip === ""; })());
  ok("v3: a row that gives only one chip keeps it (the author chose that)", (() => { const e = e0({ corrections: [{ when: "2026-12-19", what: "x", nowChip: "the register says Ada" }], living: liv }); return e.wasChip === "" && e.nowChip === "the register says Ada"; })());
  ok("v3: tags are sanitised (| to /, 28 characters, 16 at most)", (() => { const t = e0({ searched: [R({ tags: ["a|b", "x".repeat(40), ...Array.from({ length: 30 }, (_, i) => "t" + i)] })] }).tags; return t[0] === "a/b" && t[1].length <= 28 && t.length <= 16; })());
  ok("v3: pages and the waypoint reach the entry for the pages line", (() => { const e = e0({ searched: [R({ pages: "1-47, 60-72", waypoint: "W1" })] }); return !!e.pg && typeof e.wk === "string" && e.wk.length > 0; })());
  ok("v3: a person on a withheld page is dropped from a found row's people when `living` is given", (() => { const q = e0({ searched: [R({ for: [["/people/ada/", "Ada"], ["/people/bob/", "Bob"]] })], living: liv }).people; return q.list.length === 1 && q.list[0][0] === "/people/bob/"; })() && e0({ searched: [R({ for: [["/people/ada/", "Ada"]] })] }).people.list.length === 1);
  ok("v3: a snapshot named by `snap` reaches the row only from the archive's own snapshot rows", e0({ searched: [R({ snap: "s1" })], snapshots: [{ id: "s1", page: "/p.jpg", people: [] }] }).snap && !e0({ searched: [R({ snap: "s1" })] }).snap && !e0({ searched: [R({ snap: "s2" })], snapshots: [{ id: "s1", page: "/p.jpg", people: [] }] }).snap);
  ok("v3: pulse carries today and a guard for the strip and the feed", bp({ searched: [R({})] }).today === T && typeof bp({ searched: [R({})], living: liv }).guard.path === "function");
}

/* the rules shown to bite: break one in a copy, and the case it guards must fail */
const src = fs.readFileSync(libPath, "utf8");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pulse-"));
/* pulse.js imports ./receipts.js (12 November 2026): the copies need it beside them, as an ES module */
fs.copyFileSync(path.join(here, "..", "lib", "receipts.js"), path.join(tmp, "receipts.js")); fs.copyFileSync(path.join(here, "..", "lib", "corrections.js"), path.join(tmp, "corrections.js")); fs.copyFileSync(path.join(here, "..", "lib", "wn.js"), path.join(tmp, "wn.js")); fs.copyFileSync(path.join(here, "..", "lib", "when.js"), path.join(tmp, "when.js")); fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
const BREAK = [
  ["future-date", "&& w.iso <= tomorrow", ""],
  ["one-day-ahead-kept", "const tomorrow = dayAfter(today);", "const tomorrow = today;"],
  ["two-days-ahead-dropped", "const tomorrow = dayAfter(today);", "const tomorrow = dayAfter(dayAfter(today));"],
  ["today-override", "const today = o.today ||", "const today = "],
  ["record-year-is-not-a-date", "if (!m) return null;\n  const mo = MON", "if (!m) return { iso: t.slice(0,4)+'-01-01', exact: false };\n  const mo = MON", "when"],
  ["iso-and-note", '!("_note" in r)', "true"],
  ["source-name-link-group", "/^https?:\\/\\//i.test(x.trim())", "true"],
  ["deep-link-phrase", 'return t.length >= 3 && t.length <= 120 ? t : "";', 'return "";'],
  ["tiles-hide-zero", ".filter(([n]) => n > 0)", ""],
  ["tiles-plural", "n === 1 ? one : many", "many"],
];
for (const [id, from, to, where] of BREAK) {
  /* a rule that lives in lib/when.js (the date reading, shared with the corrections page) is broken there, in a copy of the folder */
  const text = where === "when" ? fs.readFileSync(path.join(here, "..", "lib", "when.js"), "utf8") : src;
  if (!text.includes(from)) { ok("fault " + id + ": the line to break is still in the library", false, from); continue; }
  let f = path.join(tmp, id + ".mjs");
  if (where === "when") {
    const dir = path.join(tmp, id); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, "package.json"), '{"type":"module"}');
    for (const n2 of ["receipts.js", "corrections.js", "wn.js"]) fs.copyFileSync(path.join(here, "..", "lib", n2), path.join(dir, n2));
    fs.writeFileSync(path.join(dir, "when.js"), text.replace(from, to)); f = path.join(dir, "pulse.js"); fs.writeFileSync(f, src);
  } else fs.writeFileSync(f, src.replace(from, to));
  const lib = await import(pathToFileURL(f).href);
  ok("fault " + id + ": the broken copy is caught", (await failing(lib)).includes(id));
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `\n${bad} of ${n} FAILED` : `\npulse_logic: ${n} checks ok`);
process.exit(bad ? 1 : 0);
