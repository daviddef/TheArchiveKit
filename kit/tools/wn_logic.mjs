// node kit/tools/wn_logic.mjs : What's new v3 (lib/wn.js, lib/wn.client.js, and what lib/pulse.js reads for them), held to cases, with the rules shown to bite:
// a copy of the library with one rule broken must fail the case that rule exists for. Docs: kit/docs/whats-new.md, "Version 3".
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url"; import { execFileSync } from "node:child_process";
const here = path.dirname(fileURLToPath(import.meta.url));
const lib = path.join(here, "..", "lib");
let n = 0, bad = 0;
const ok = (label, cond, detail) => { n++; if (!cond) { bad++; console.log("  FAIL  " + label + (detail ? "\n         " + detail : "")); } };
const J = (x) => JSON.stringify(x);

/* ---------- fixtures ---------- */
const TODAY = "2026-12-28";
const iso = (back) => new Date(Date.parse(TODAY + "T00:00:00Z") - back * 864e5).toISOString().slice(0, 10);
const row = (back, x = {}) => ({ src: "Antenati — Linguaglossa, Nati 1887", what: "read", when: iso(back), outcome: "found", ...x });
/* 120 days of work: 3 rows a day for the first 20 days back, then 2 a day (a log that grew) */
const BIG = []; for (let d = 0; d < 120; d++) for (let k = 0; k < (d < 20 ? 3 : 2); k++) BIG.push(row(d, { what: `r${d}-${k}`, src: `Source ${k} — vol ${d}` }));
const LIVING_PATH = "/person/jane-living-1962/", LIVING_NAME = "Jane Living", DEAD_PATH = "/person/old-man-1880/";
const LIVING = { paths: [LIVING_PATH], names: [LIVING_NAME], cutoffYear: 1946 };

/* ---------- the whole suite, run against a copy of the library; returns the ids of the cases that failed ---------- */
async function suite(dir) {
  const W = await import(pathToFileURL(path.join(dir, "wn.js")).href + "?" + Math.random());
  const P = await import(pathToFileURL(path.join(dir, "pulse.js")).href + "?" + Math.random());
  const fails = [];
  const t = (id, cond) => { if (!cond) fails.push(id); };

  /* 1. LOAD LESS UP FRONT */
  {
    const p = P.buildPulse({ searched: BIG, today: TODAY });
    const plan = W.planDays(p.days, { today: TODAY });
    const dn = (d) => W.dayNum(d.iso), top = W.dayNum(TODAY);
    t("plan-window", plan.inline.length > 0 && plan.inline.every((d) => dn(d) >= top - 29) && plan.older.every((d) => dn(d) < top - 29 || plan.trimmed) && plan.stale === null);
    t("plan-partition", plan.inline.length + plan.older.length === p.days.length && J([...plan.inline, ...plan.older].map((d) => d.key)) === J(p.days.map((d) => d.key)));
    /* never more than maxRows inline (a day is not split), but at least one day */
    const cap = W.planDays(p.days, { today: TODAY, maxRows: 40 });
    t("plan-max-rows", cap.inline.reduce((s, d) => s + d.research.length, 0) <= 40 + 3 && cap.inline.length >= 1 && cap.trimmed === true && cap.inline.length < plan.inline.length);
    t("plan-one-day-minimum", W.planDays(p.days, { today: TODAY, maxRows: 1, ribbonCards: 0 }).inline.length === 1);
    /* a small older part: everything inline, nothing to fetch */
    const small = P.buildPulse({ searched: [row(0), row(1), row(40), row(41)], today: TODAY });
    t("plan-small-older-inline", W.planDays(small.days, { today: TODAY, ribbonCards: 2 }).older.length === 0);
    /* a quiet archive (the newest entry is old): open on the 30 days that END at the newest entry, and say so */
    const quiet = P.buildPulse({ searched: BIG.map((r, i) => ({ ...r, when: iso(200 + Math.floor(i / 3)) })), today: TODAY });
    const q = W.planDays(quiet.days, { today: TODAY, minOlder: 0 });
    t("plan-stale-opens-on-newest-period", q.stale && q.stale.to === quiet.days[0].iso && q.inline.length > 0 && q.inline.every((d) => W.dayNum(d.iso) >= W.dayNum(quiet.days[0].iso) - 29) && q.older.length > 0);
    t("plan-not-stale-when-recent", plan.stale === null);
    /* THE RIBBON'S DAYS (28 December 2026, from the Blažević rollout): the header ribbon links to the 4 newest cards (#d<day> on /whats-new/); those days are inline whatever the window says */
    const links = (pp, pl) => pp.cards.slice(0, W.RIBBON_CARDS).filter((c) => c.type === "research").every((c) => pl.inline.some((d) => "d" + d.key === c.href.split("#")[1]));
    const old = (back, n = 1) => Array.from({ length: n }, (_, k) => row(back, { what: `o${back}-${k}`, src: `Src ${k} — v${back}` }));
    /* 4 newest cards spread over 40 days, all older than the window (a log quiet for three months), plus plenty of older work */
    const spread = P.buildPulse({ searched: [...old(100), ...old(112), ...old(125), ...old(140), ...BIG.map((r, i) => ({ ...r, when: iso(150 + Math.floor(i / 3)) }))], today: TODAY });
    const sp = W.planDays(spread.days, { today: TODAY });
    t("plan-ribbon-days-inline", links(spread, sp) && sp.inline.some((d) => d.iso === iso(140)) && sp.older.length > 0 && sp.stale !== null);
    /* the same in a log that is not quiet: today's work, then 4 weeks, 7 weeks and 10 weeks back */
    const mixed = P.buildPulse({ searched: [...old(1), ...old(28), ...old(50), ...old(75), ...BIG.map((r, i) => ({ ...r, when: iso(100 + Math.floor(i / 3)) }))], today: TODAY });
    const mp = W.planDays(mixed.days, { today: TODAY });
    t("plan-ribbon-days-inline-recent-log", links(mixed, mp) && mp.stale === null && mp.inline.some((d) => d.iso === iso(75)) && mp.older.length > 0);
    t("plan-ribbon-beats-max-rows", links(mixed, W.planDays(mixed.days, { today: TODAY, maxRows: 1 })) && W.planDays(mixed.days, { today: TODAY, maxRows: 1 }).inline.length === 4);
    t("plan-ribbon-only-what-it-needs", mp.inline.length === 4 && mp.older.every((d) => d.iso < iso(75)));
    /* a correction is a card of its own and links to its page, not to a day: the 4 newest cards are 4 corrections of one day, so no research day is wanted for the ribbon */
    const cc = P.buildPulse({ searched: [...old(90), ...old(95), ...BIG.map((r, i) => ({ ...r, when: iso(120 + Math.floor(i / 3)) }))], corrections: [1, 2, 3, 4].map((k) => ({ when: iso(1), what: "fix " + k })), today: TODAY });
    const cp = W.planDays(cc.days, { today: TODAY });
    t("plan-ribbon-counts-corrections-as-cards", cc.cards.slice(0, 4).every((c) => c.type === "corrected") && W.ribbonDays(cc.days) === 0 && cp.inline.length === 1 && cp.older.length > 0, J(cp.inline.map((d) => d.iso)));
    t("plan-ribbon-days-helper", W.ribbonDays(cc.days) === 0 && W.ribbonDays(mixed.days) === 4 && W.ribbonDays([]) === 0 && W.RIBBON_CARDS === 4 && W.DEFAULTS.ribbonCards === W.RIBBON_CARDS && W.ribbonDays(mixed.days, 2) === 2);
    t("plan-older-day-ids", J(W.olderDayIds(mp)) === J(mp.older.map((d) => "d" + d.key)) && W.olderDayIds(mp).length === mp.older.length && W.olderDayIds(null).length === 0 && W.olderDayIds({ older: [] }).length === 0);
    t("plan-ribbon-off", W.planDays(mixed.days, { today: TODAY, ribbonCards: 0 }).inline.length === 1 || W.planDays(mixed.days, { today: TODAY, ribbonCards: 0 }).inline.length === 2);
    const ch = W.chunkDays(plan.older, {});
    t("chunk-partition", ch.reduce((s, c) => s + c.days.length, 0) === plan.older.length && J(ch.flatMap((c) => c.days.map((d) => d.key))) === J(plan.older.map((d) => d.key)));
    t("chunk-sizes", ch.every((c) => c.rows <= W.DEFAULTS.chunkRows + 3 && c.days.length <= W.DEFAULTS.chunkDays) && ch.length > 1);
    t("chunk-name-is-newest-day", ch.every((c) => c.key === c.days[0].key) && ch.every((c) => c.newest >= c.oldest) && ch.every((c, i) => i === 0 || ch[i - 1].oldest > c.newest));
    t("chunk-never-splits-a-day", W.chunkDays(plan.older, { chunkRows: 1 }).every((c) => c.days.length === 1));
    /* the table has EVERY day and its totals are the whole log's, not the inline part's */
    const tb = W.dayTable(p.days);
    const sum = (i) => tb.t.reduce((s, r) => s + r[i], 0);
    t("table-every-day", tb.t.length === p.days.length && sum(1) === p.total.found + p.total.nil + p.total.partial + p.total.blocked && sum(3) === p.total.found);
    t("table-counts-exceed-inline", sum(1) > plan.inline.reduce((s, d) => s + d.research.length, 0));
  }

  /* 6. PAGES READ */
  {
    const pr = W.parsePageRanges;
    t("pages-parse", J(pr("1-47, 60-72")) === "[[1,47],[60,72]]" && J(pr("12")) === "[[12,12]]" && J(pr("pp. 48–49")) === "[[48,49]]" && J(pr("3-38, 3-27")) === "[[3,38],[3,27]]" && J(pr("9; 11")) === "[[9,9],[11,11]]" && J(pr("images 5-9")) === "[[5,9]]");
    t("pages-free-text-is-not-a-count", ["Read in full.", "Frames 3-31 of 40", "all pages of 12 volumes", "5 leaves of 161", "", null, undefined, "10-5", "1-2, read", "403 pages, text-extracted"].every((s) => pr(s) === null));
    t("pages-merge", J(W.mergeRanges([[3, 38], [3, 27], [40, 40], [39, 39]])) === "[[3,38],[39,40]]" || J(W.mergeRanges([[3, 38], [3, 27], [40, 40]])) === "[[3,38],[40,40]]");
    t("pages-union-length", W.unionLength([[3, 38], [3, 27]]) === 36 && W.unionLength([[1, 5], [4, 9]]) === 9 && W.unionLength([]) === 0);
    const rows = [
      row(1, { src: "Book A", pages: "1-47", walked: true, what: "a1" }),
      row(2, { src: "Book A", pages: "30-60, 100", walked: true, what: "a2" }),          // overlaps A's 30-47: must not count twice
      row(2, { src: "Book B", pages: "1-10", what: "b" }),                               // a different book: adds 10
      row(3, { src: "Book C", pages: "Read in full.", walked: true, what: "c" }),       // walked, no numbers: a book, no images
      row(3, { src: "Book D", what: "d" }),                                              // nothing
    ];
    const p = P.buildPulse({ searched: rows, today: TODAY });
    const r = W.pagesRead(p.entries);
    t("pages-no-double-count", r.images === 47 + 31 - 18 + 1 - 0 + 10 - 0 || r.images === 60 + 1 + 10, null);
    t("pages-images", r.images === 71);
    t("pages-books-walked-distinct", r.books === 2);
    t("pages-ignores-free-text", r.parsed === 3);
    t("pages-waypoint-field", W.pagesRead(P.buildPulse({ searched: [row(1, { src: "X", waypoint: "9RK1", pages: "1-5", walked: true }), row(2, { src: "Y", waypoint: "9RK1", pages: "3-8", walked: true })], today: TODAY }).entries).images === 8
      && W.pagesRead(P.buildPulse({ searched: [row(1, { src: "X", waypoint: "9RK1", pages: "1-5", walked: true }), row(2, { src: "Y", waypoint: "9RK1", pages: "3-8", walked: true })], today: TODAY }).entries).books === 1);
    t("pages-line", W.pagesLine({ books: 3, images: 1204 }) === "3 books walked, 1,204 images read" && W.pagesLine({ books: 1, images: 1 }) === "1 book walked, 1 image read" && W.pagesLine({ books: 0, images: 0 }) === "" && W.pagesLine({ books: 2, images: 0 }) === "2 books walked");
    /* the table gives the same answer as the entries (the script reads the table) */
    const tb = W.dayTable(p.days);
    const fromT = W.pagesFromTable(tb.t);
    t("pages-table-agrees", fromT.books === r.books && fromT.images === r.images);
  }

  /* 3 and 4. THE LIVING GUARD, was/now chips, the people strip */
  {
    const g = W.makeGuard(LIVING);
    t("guard-path", g.path(LIVING_PATH) && g.path("/person/jane-living-1962") && g.path(LIVING_PATH + "#x") && !g.path(DEAD_PATH));
    t("guard-name", g.text("seen with Jane Living in 1990") && g.text("JANE  LIVING") && !g.text("Jane Livingstone") && !g.text("nobody"));
    t("guard-empty-drops-nothing", W.NO_GUARD.empty && !W.NO_GUARD.path(LIVING_PATH) && !W.NO_GUARD.text(LIVING_NAME) && !W.NO_GUARD.chip("born 1990"));
    t("chip-plain", W.chipOf("the **tree** says [1887](/x/)", g) === "the tree says 1887" && W.chipOf("<b>1887</b>", g) === "1887");
    t("chip-clipped", W.chipOf("a ".repeat(80), g, 30).length <= 31 && W.chipOf("a ".repeat(80), g, 30).endsWith("…"));
    t("chip-names-living-dropped", W.chipOf("Jane Living, b. 1962", g) === "" && W.chipOf("daughter of Jane Living", g) === "");
    t("chip-living-year-dropped", W.chipOf("born 1987", g) === "" && W.chipOf("born 1946", g) === "" && W.chipOf("born 1945", g) === "born 1945" && W.chipOf("the tree says 1887", g) === "the tree says 1887");
    t("chip-empty", W.chipOf("", g) === "" && W.chipOf(null, g) === "" && W.chipOf("  ", g) === "");
    /* through buildPulse: rows, corrections, the strip */
    const searched = [
      row(1, { src: "A — one", what: "w1", for: [[LIVING_PATH, LIVING_NAME], [DEAD_PATH, "Old Man"]] }),
      row(2, { src: "A — two", what: "w2", for: [[DEAD_PATH, "Old Man"], ["/person/ann-1850/", "Ann"]] }),
      row(3, { src: "A — three", what: "w3", for: [["/person/zed-1970/", "Zed Zero"]] }),
      row(4, { src: "A — four", what: `saw ${LIVING_NAME}` }),
    ];
    const corrections = [{ when: iso(1), what: "a correction", wasChip: "the tree says 1887", nowChip: "the register says 1888" }, { when: iso(2), what: "another", wasChip: `Jane Living b. 1962`, nowChip: "x" }, { when: iso(3), what: "third", wasChip: "b. 1990", nowChip: "d. 1990" }];
    const withG = P.buildPulse({ searched, corrections, today: TODAY, living: { ...LIVING, paths: [LIVING_PATH, "/person/zed-1970/"] } });
    const without = P.buildPulse({ searched, corrections, today: TODAY });
    const allPeople = (pp) => pp.entries.flatMap((e) => e.people.list.map((x) => x[0]));
    t("living-rows-drop-person", !allPeople(withG).includes(LIVING_PATH) && !allPeople(withG).includes("/person/zed-1970/") && allPeople(withG).includes(DEAD_PATH));
    t("no-guard-keeps-what-the-archive-listed", allPeople(without).includes(LIVING_PATH));
    const strip = W.peopleOf(withG.entries, withG.guard);
    t("strip-excludes-living", !J(strip).includes("jane-living") && !J(strip).includes(LIVING_NAME) && !J(strip).includes("zed"));
    t("strip-once-each-newest-first", J(strip.map((x) => x[0])) === J([DEAD_PATH, "/person/ann-1850/"]));
    t("strip-asks-the-guard-again", J(W.peopleOf(without.entries, withG.guard).map((x) => x[0])) === J([DEAD_PATH, "/person/ann-1850/", "/person/zed-1970/"].filter((x) => x !== LIVING_PATH)) || !J(W.peopleOf(without.entries, W.makeGuard(LIVING)).map((x) => x[0])).includes("jane-living"));
    const cor = withG.entries.filter((e) => e.kind === "corrected");
    t("chips-through-pulse", cor.find((e) => e.head === "a correction").wasChip === "the tree says 1887" && cor.find((e) => e.head === "a correction").nowChip === "the register says 1888");
    t("chips-living-dropped-through-pulse", cor.find((e) => e.head === "another").wasChip === "" && cor.find((e) => e.head === "another").nowChip === "" && cor.find((e) => e.head === "third").wasChip === "" && cor.find((e) => e.head === "third").nowChip === "");
    t("chips-absent-by-default", P.buildPulse({ searched: [], corrections: [{ when: iso(1), what: "plain" }], today: TODAY }).entries[0].wasChip === "");
    /* 8. THE FEED, from the same filtered entries */
    const items = W.feedEntries(withG, { guard: withG.guard, at: (e) => "https://x.test/whats-new/#d" + e.iso });
    const xml = W.atomFeed(items, { site: "https://x.test/", title: "T & <Co>", self: "https://x.test/whats-new.atom", page: "https://x.test/whats-new/" });
    t("feed-no-living", !/jane|living-1962|zed-1970|zed zero/i.test(xml) && !xml.includes(LIVING_NAME));
    t("feed-living-text-withheld", !xml.includes(LIVING_NAME) && /A — four/.test(xml));
    t("feed-chips-in-summary", /was: the tree says 1887 · now: the register says 1888/.test(xml));
    t("feed-escapes", /<title>T &amp; &lt;Co&gt;<\/title>/.test(xml) && !/<Co>/.test(xml));
    t("feed-limit-and-order", W.feedEntries(P.buildPulse({ searched: BIG, today: TODAY }), { limit: 50 }).length === 50 && W.feedEntries(P.buildPulse({ searched: BIG, today: TODAY })).every((x, i, a) => i === 0 || a[i - 1].iso >= x.iso));
    t("feed-entry-shape", /<entry>[\s\S]*<id>tag:x\.test,[^<]+<\/id>[\s\S]*<updated>\d{4}-\d\d-\d\dT12:00:00Z<\/updated>[\s\S]*<link rel="alternate" type="text\/html" href="https:\/\/x\.test\/whats-new\/#d[^"]+"\/>[\s\S]*<summary type="text">/.test(xml));
    const ids = items.map((x) => x.id + x.iso); t("feed-ids-unique", new Set(ids).size === ids.length);
  }

  /* 5. THE CALENDAR */
  {
    const p = P.buildPulse({ searched: [row(0, { what: "a" }), row(0, { what: "b" }), row(0, { what: "c" }), row(0, { what: "d" }), row(3), row(3, { what: "x" }), row(40), { ...row(0), when: "Nov 2026", what: "month only" }], corrections: [{ when: iso(10), what: "c1" }], today: TODAY });
    const c = W.calendarOf(p.days);
    const flat = c.weeks.flat();
    t("cal-weeks-are-7-cells-monday-first", c.weeks.every((w) => w.length === 7) && c.weeks.every((w) => new Date(w[0].n * 864e5).getUTCDay() === 1) && c.weeks.length >= 13);
    t("cal-ends-on-the-newest-week", flat[flat.length - 1].n === flat.find((x) => x.iso === TODAY).n - ((new Date(TODAY + "T00:00:00Z").getUTCDay() + 6) % 7) + 6);
    const cell = (b) => flat.find((x) => x.iso === iso(b));
    t("cal-counts", cell(0).searches === 4 && cell(3).searches === 2 && cell(10).corrections === 1 && cell(10).searches === 0 && cell(5).searches === 0);
    t("cal-levels", cell(0).level === 4 && cell(3).level >= 1 && cell(3).level < cell(0).level && cell(5).level === 0 && cell(10).level >= 1);
    t("cal-month-only-days-are-not-squares", flat.every((x) => x.iso !== "2026-11-01" || x.searches === 0));
    t("cal-links-only-real-days", flat.filter((x) => x.key).every((x) => x.searches + x.corrections > 0) && cell(0).key === TODAY);
    t("cal-label", W.calLabel(cell(0)) === `${+TODAY.slice(8)} Dec: 4 searches` && W.calLabel({ iso: "2026-12-12", searches: 1, corrections: 1 }) === "12 Dec: 1 search, 1 correction" && W.calLabel({ iso: "2026-12-12", searches: 0, corrections: 2 }) === "12 Dec: 2 corrections");
    t("cal-counts-only", !/"(src|what|title|head|people)"/.test(J(c)));
    const blocks = W.calBlocks(c);
    t("cal-blocks", blocks.length >= 1 && blocks.every((b) => b.weeks.length <= 12 && b.months.length >= 1) && blocks.reduce((s, b) => s + b.weeks.length, 0) === c.weeks.length);
    const w52 = W.calBlocks({ weeks: Array.from({ length: 52 }, () => [{ iso: "2026-12-01" }]) }), w13 = W.calBlocks({ weeks: Array.from({ length: 13 }, () => [{ iso: "2026-12-01" }]) });
    t("cal-blocks-fit-a-phone-and-are-even", Math.max(...w52.map((b) => b.weeks.length)) <= 12 && Math.max(...w13.map((b) => b.weeks.length)) <= 12 && Math.max(...w52.map((b) => b.weeks.length)) - Math.min(...w52.map((b) => b.weeks.length)) <= 1 && w13.length === 2);
    t("cal-null-without-exact-days", W.calendarOf(P.buildPulse({ searched: [{ ...row(0), when: "Nov 2026" }], today: TODAY }).days) === null);
    t("cal-caps-at-52-weeks", W.calendarOf(P.buildPulse({ searched: [row(0), row(400)], today: TODAY }).days).weeks.length === 52);
  }

  /* 7. FACETS */
  {
    const p = P.buildPulse({ searched: [row(1, { src: "Antenati — a", dest: "Pula", tags: ["Pula", "hit", "baptism"] }), row(2, { src: "Antenati — b", dest: "Pula", tags: ["Pula", "nil"] }), row(3, { src: "FamilySearch — c", dest: "Pazin", tags: ["walked", "Pazin"] })], today: TODAY });
    const f = W.facetsOf(p.entries, {});
    const by = Object.fromEntries(f.map((x) => [x.id, x]));
    t("facet-source", J(by.source.options) === J([["Antenati", 2], ["FamilySearch", 1]]));
    t("facet-place", J(by.place.options) === J([["Pula", 2], ["Pazin", 1]]));
    t("facet-tag-skips-outcome-words", by.tag && by.tag.options.every(([v]) => !["hit", "nil", "walked"].includes(v)) && by.tag.options[0][0] === "Pula");
    const none = W.facetsOf(P.buildPulse({ searched: [row(1), row(2)], today: TODAY }).entries, {});
    t("facet-only-what-the-data-has", none.every((x) => x.id !== "tag" && x.id !== "place") && none.length === 0);
    t("facet-one-value-is-no-filter", W.facetsOf(P.buildPulse({ searched: [row(1, { dest: "Pula" }), row(2, { dest: "Pula" })], today: TODAY }).entries, {}).every((x) => x.id !== "place"));
    t("facet-tags-in-entries", J(p.entries.find((e) => e.src.startsWith("FamilySearch")).tags) === J(["walked", "Pazin"]) && P.buildPulse({ searched: [row(1, { tags: ["a|b", 5, "", "x".repeat(40)] })], today: TODAY }).entries[0].tags.join() === "a/b");
    t("facet-corrections-not-counted", W.facetsOf([{ kind: "corrected", provider: "X", place: "Y", tags: ["Z"] }], {}).length === 0);
  }

  /* 9. THUMBNAILS */
  {
    const snaps = [
      { id: "s1", entry: "s1-entry.jpg", page: "s1-page.jpg", title: "A <b>page</b>", people: [{ name: "Old Man", href: DEAD_PATH }], captured: iso(1), w: 800, h: 600 },
      { id: "s2", entry: "", page: "plates/s2.jpg", title: "Second", people: [], captured: "" },
      { id: "s3", entry: "s3.jpg", title: "Living one", people: [{ name: LIVING_NAME, href: LIVING_PATH }], captured: iso(1) },
      { id: "s4", entry: "", page: "", title: "No image", people: [], captured: "" },
    ];
    const g = W.makeGuard(LIVING);
    const one = (r, people, guard) => P.buildPulse({ searched: [row(1, r)], today: TODAY, snapshots: snaps, living: guard }).entries[0].snap;
    t("snap-by-day-and-person", one({ for: [[DEAD_PATH, "Old Man"]] }, null, null) && one({ for: [[DEAD_PATH, "Old Man"]] }).id === "s1" && one({ for: [[DEAD_PATH, "Old Man"]] }).file === "s1-entry.jpg" && one({ for: [[DEAD_PATH, "Old Man"]] }).w === 800);
    t("snap-no-match-no-thumb", one({}) === null && one({ for: [["/person/other/", "Other"]] }) === null);
    t("snap-explicit-id", one({ snap: "s2" }).file === "plates/s2.jpg" && one({ snap: ["s2"] }).id === "s2" && one({ snap: "nope" }) === null);
    t("snap-needs-an-image", one({ snap: "s4" }) === null);
    t("snap-alt-is-text", one({ snap: "s1" }).alt === "A page");
    t("snap-of-a-withheld-person-never", one({ snap: "s3" }, null, LIVING) === null && one({ for: [[LIVING_PATH, LIVING_NAME]] }, null, LIVING) === null);
    t("snap-absent-by-default", P.buildPulse({ searched: [row(1, { snap: "s1" })], today: TODAY }).entries[0].snap === null);
    t("snap-only-the-named-image", J(one({ snap: "s1" })).includes("http") === false);
  }

  /* 2. NEW SINCE YOUR LAST VISIT */
  {
    const T = [[20, 2, 1], [19, 3, 0], [18, 4, 0]].map(([d, a, b]) => [d, a, b, 0, 0, 0, 0]);
    t("new-first-visit-nothing", W.newSince(null, T).count === 0);
    t("new-days-after", W.newSince({ d: 18, n: 4 }, T).count === 3 + 3 && J(W.newSince({ d: 18, n: 4 }, T).byDay) === J({ 19: 3, 20: 3 }) && W.newSince({ d: 18, n: 4 }, T).firstDay === 20);
    t("new-same-day-gained", W.newSince({ d: 20, n: 1 }, T).count === 2 && J(W.newSince({ d: 20, n: 1 }, T).byDay) === J({ 20: 2 }));
    t("new-nothing-when-seen", W.newSince({ d: 20, n: 3 }, T).count === 0 && W.newSince({ d: 21, n: 9 }, T).count === 0);
  }
  return fails;
}

/* ---------- a throwaway copy of the library, with a rule broken ---------- */
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wn-"));
const copy = (name, edits = {}) => {
  const d = path.join(tmp, name); fs.mkdirSync(d); fs.writeFileSync(path.join(d, "package.json"), '{"type":"module"}');
  for (const f of ["wn.js", "pulse.js", "receipts.js", "corrections.js", "when.js"]) {
    let s = fs.readFileSync(path.join(lib, f), "utf8");
    for (const [from, to] of edits[f] || []) { if (!s.includes(from)) throw new Error("fault line not found in " + f + ": " + from); s = s.replace(from, to); }
    fs.writeFileSync(path.join(d, f), s);
  }
  return d;
};
const real = await suite(copy("real"));
ok("every case passes on the real library" + (real.length ? " (failing: " + real.join(", ") + ")" : ""), real.length === 0);

const BREAK = [
  ["a day is split by the row cap", { "wn.js": [["if (n > 0 && rows + r > K.maxRows) break;", "if (rows + r > K.maxRows) break;"]] }, ["plan-one-day-minimum"]],
  ["the window is not the window", { "wn.js": [["let from = today - K.windowDays + 1, stale = null;", "let from = today - K.windowDays * 3, stale = null;"]] }, ["plan-window"]],
  ["a quiet archive keeps an empty window", { "wn.js": [["if (cut === 0) {", "if (cut === -5) {"]] }, ["plan-stale-opens-on-newest-period", "plan-window"]],
  ["the ribbon's days are forgotten", { "wn.js": [["n = Math.max(n, Math.min(days.length, ribbonDays(days, K.ribbonCards)));", ""]] }, ["plan-ribbon-days-inline", "plan-ribbon-days-inline-recent-log", "plan-ribbon-beats-max-rows"]],
  ["the ribbon counts a correction as a day", { "wn.js": [["if (d.research.length && cards + d.corrections.length < n) last = i + 1;", "if (d.research.length || d.corrections.length) last = i + 1;"]] }, ["plan-ribbon-counts-corrections-as-cards", "plan-ribbon-days-helper"]],
  ["the ribbon reads a different number than the panel", { "wn.js": [["export const RIBBON_CARDS = DEFAULTS.ribbonCards;", "export const RIBBON_CARDS = 3;"]] }, ["plan-ribbon-days-helper"]],
  ["a small older part still needs a file", { "wn.js": [["if (older.reduce((s, d) => s + rowsIn(d), 0) < K.minOlder) return", "if (false) return"]] }, ["plan-small-older-inline"]],
  ["a chunk splits a day", { "wn.js": [["&& cur.days.length) || cur.days.length >= K.chunkDays", "&& false) || cur.days.length >= K.chunkDays"]] }, ["chunk-sizes", "chunk-never-splits-a-day"]],
  ["the table counts only what is drawn", { "wn.js": [["const t = days.map((d) => {", "const t = days.slice(0, 20).map((d) => {"]] }, ["table-every-day", "table-counts-exceed-inline"]],
  ["overlapping ranges are added", { "wn.js": [["export const unionLength = (rs) => mergeRanges(rs).reduce(", "export const unionLength = (rs) => rs.map((r) => [r[0], r[1]]).reduce("]] }, ["pages-union-length", "pages-no-double-count", "pages-images", "pages-waypoint-field"]],
  ["free text is read as pages", { "wn.js": [["if (!m) return null;\n  const out = [];", "if (!m) return [[1, 1]];\n  const out = [];"]] }, ["pages-free-text-is-not-a-count"]],
  ["every row is its own book", { "wn.js": [['const k = e.wk || "row:" + e.order;', 'const k = "row:" + e.order;']] }, ["pages-books-walked-distinct", "pages-images", "pages-waypoint-field"]],
  ["the guard lets a withheld page through", { "wn.js": [["path: (p) => !empty && (paths.has(slashed(p))", "path: (p) => !empty && (false"]] }, ["guard-path", "living-rows-drop-person", "strip-excludes-living"]],
  ["a chip may name a living person", { "wn.js": [["return guard.chip(t) ? \"\" : t;", "return t;"]] }, ["chip-names-living-dropped", "chip-living-year-dropped", "chips-living-dropped-through-pulse"]],
  ["a chip may carry a living year", { "wn.js": [["(cut > 0 && (String(t).match", "(false && (String(t).match"]] }, ["chip-living-year-dropped", "chips-living-dropped-through-pulse"]],
  ["the strip does not ask the guard", { "wn.js": [["if (seen.has(h) || guard.path(h) || guard.text(n)) continue;", "if (seen.has(h)) continue;"]] }, ["strip-asks-the-guard-again"]],
  ["the feed prints text that names a living person", { "wn.js": [["const safe = (t) => (guard.text(t) ? \"\" : String(t || \"\"));", "const safe = (t) => String(t || \"\");"]] }, ["feed-living-text-withheld"]],
  ["the feed forgets to escape", { "wn.js": [['.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")', ""]] }, ["feed-escapes"]],
  ["pulse does not apply the guard to a row's people", { "pulse.js": [["if (guard.path(e[0]) || guard.text(name)) continue;", ""]] }, ["living-rows-drop-person"]],
  ["the calendar's week starts on Sunday", { "wn.js": [["const DOW = (n) => (new Date(n * DAY).getUTCDay() + 6) % 7;", "const DOW = (n) => new Date(n * DAY).getUTCDay();"]] }, ["cal-weeks-are-7-cells-monday-first", "cal-ends-on-the-newest-week"]],
  ["a month-only day is drawn as a square", { "wn.js": [["const exact = days.filter((d) => d.exact);", "const exact = days;"]] }, ["cal-month-only-days-are-not-squares", "cal-null-without-exact-days"]],
  ["a facet is offered for one value", { "wn.js": [["if (all.length < 2) continue;", "if (all.length < 1) continue;"]] }, ["facet-one-value-is-no-filter", "facet-only-what-the-data-has"]],
  ["outcome words are tags to filter on", { "wn.js": [['const TAG_SKIP = new Set(["hit", "nil", ', 'const TAG_SKIP = new Set(["zzz", "yyy", ']] }, ["facet-tag-skips-outcome-words"]],
  ["a snapshot of a withheld person is shown", { "wn.js": [["const ok = (s) => s && s.id && (s.entry || s.page) && !(s.people || []).some(", "const ok = (s) => s && s.id && (s.entry || s.page) && !([]).some("]] }, ["snap-of-a-withheld-person-never"]],
  ["a day is new when it is the same day", { "wn.js": [["const k = day > state.d ? held", "const k = day >= state.d ? held"]] }, ["new-same-day-gained", "new-days-after"]],
];
for (const [label, edits, expect] of BREAK) {
  let fails;
  try { fails = await suite(copy("b" + Math.random().toString(36).slice(2), edits)); } catch (e) { ok("fault: " + label + " (could not be applied: " + e.message.slice(0, 80) + ")", false); continue; }
  ok("fault: " + label + ": caught by " + expect.join(" / "), expect.some((id) => fails.includes(id)), "failing: " + fails.join(", "));
}

/* the script's pure helpers are a copy of the library's (it is inlined as written, plain ES5): held to the same answers */
{
  const W = await import(pathToFileURL(path.join(lib, "wn.js")).href);
  const exp = {}; new Function("__WN_EXPORT", "document", fs.readFileSync(path.join(lib, "wn.client.js"), "utf8"))(exp, { getElementById: () => null });
  const C = exp.pure;
  ok("the script loads without a page and exports its helpers", !!C && typeof C.mergeRanges === "function");
  const rs = [[[3, 38], [3, 27], [40, 40]], [[1, 5], [4, 9]], [], [[5, 5]], [[10, 20], [1, 3], [2, 11]]];
  ok("the script's mergeRanges and unionLength equal the library's", rs.every((r) => J(C.mergeRanges(r)) === J(W.mergeRanges(r)) && C.unionLength(r) === W.unionLength(r)));
  const T = [[20, 2, 1, 1, 1, 0, 0, [0, 1], { 0: [[1, 9]], 1: [[3, 4]] }], [19, 3, 0, 3, 0, 0, 0, [1], { 0: [[5, 12]] }], [18, 1, 0, 1, 0, 0, 0]];
  ok("the script's pagesFromTable equals the library's", J(C.pagesFromTable(T)) === J(W.pagesFromTable(T)) && J(C.pagesFromTable([])) === J(W.pagesFromTable([])));
  ok("the script's pagesLine and plural equal the library's", [[3, 1204], [1, 1], [0, 0], [2, 0], [0, 5]].every(([b, i]) => C.pagesLine({ books: b, images: i }) === W.pagesLine({ books: b, images: i })) && C.plural(1, "a", "b") === W.plural(1, "a", "b") && C.plural(1204, "a", "b") === W.plural(1204, "a", "b"));
  const S = [null, { d: 18, n: 4 }, { d: 20, n: 1 }, { d: 20, n: 3 }, { d: 25, n: 1 }], T2 = [[20, 2, 1], [19, 3, 0], [18, 4, 0]];
  ok("the script's newSince equals the library's", S.every((s) => J(C.newSince(s, T2)) === J(W.newSince(s, T2))));
  const src = fs.readFileSync(path.join(lib, "wn.client.js"), "utf8");
  ok("the script keeps every access to localStorage in try/catch, sends nothing anywhere, and writes no address", (src.match(/localStorage\./g) || []).length === 2 && /function read\(\) \{ try \{[^}]*localStorage\.getItem[^}]*\} catch/.test(src) && /function write\(v\) \{ try \{[^}]*localStorage\.setItem[^}]*\} catch/.test(src) && !/XMLHttpRequest|sendBeacon|https?:\/\//.test(src));
  ok("the script fetches only the older-days files of this page (data.b + key, same origin)", (src.match(/fetch\(/g) || []).length === 1 && /fetch\(\(data\.b \|\| ""\) \+ c\[0\]/.test(src) && /credentials: "same-origin"/.test(src));
  ok("every element the script looks up by id is declared before it is used (a deleted `var pgp` threw in the browser and took the whole page script with it)", ["pgp", "ppl", "nl", "cal"].every((v) => new RegExp("var (?:[^;]*, )?" + v + " = ").test(src)) && src.indexOf("var pgp = ") < src.indexOf("function renderPages"));
  ok("the script never opens the calendar by itself after load (it pushed the page down 220px on every wide screen)", !/cal\.open\s*=\s*true/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")));
  ok("a jump to a loaded older day lands at once (the page glides, and 40,000px would take seconds), and one request is shared by two callers", /scrollIntoView\(\{ block: "start", behavior: "instant" \}\)/.test(src) && /if \(inflight\) return inflight;/.test(src));
  ok("a file of older days that does not match the page (version or wired) is refused", /j\.v !== 1 \|\| j\.w !== data\.w/.test(src));
  ok("on a phone the older days are never fetched by themselves (only a mouse-and-keyboard device auto-fires the button)", /hover:hover\) and \(pointer:fine\)/.test(src) && /moreBtn\.click\(\)/.test(src));
}

/* the feed is well-formed XML (python's parser, as a real reader would) */
{
  const W = await import(pathToFileURL(path.join(lib, "wn.js")).href), P = await import(pathToFileURL(path.join(lib, "pulse.js")).href);
  const p = P.buildPulse({ searched: [row(1, { what: "tab\there & <b>bold</b> \u0001 ‘quotes’", for: [[DEAD_PATH, "Old Man"]] })], corrections: [{ when: iso(1), what: "x < y & z", wasChip: "a & b", nowChip: "c" }], today: TODAY });
  const xml = W.atomFeed(W.feedEntries(p, { at: (e) => "https://x.test/#" + e.iso }), { site: "https://x.test/", title: "T", self: "https://x.test/f", page: "https://x.test/" });
  let parsed = true; try { execFileSync("python3", ["-I", "-c", "import sys, xml.dom.minidom as m; m.parseString(sys.stdin.buffer.read())"], { input: xml }); } catch (e) { parsed = false; }
  ok("the feed parses as XML (control characters, & and < in the text)", parsed);
  ok("the feed is Atom 1.0: feed id, title, updated, author; every entry has id, title, updated, link", /<feed xmlns="http:\/\/www\.w3\.org\/2005\/Atom">/.test(xml) && /<id>tag:x\.test,2026:whats-new<\/id>/.test(xml) && /<author><name>T<\/name><\/author>/.test(xml));
}

fs.rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} of ${n} FAILED` : `wn: ${n} checks ok`);
process.exit(bad ? 1 : 0);
