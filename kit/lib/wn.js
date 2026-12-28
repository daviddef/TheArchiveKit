/* wn.js: the pure pieces behind What's new v3 (28 December 2026). No imports of archive data, no DOM, no locale: they run in the build, in the
   endpoint routes (lib/wn-routes.js) and in node (kit/tools/wn_logic.mjs). Docs: kit/docs/whats-new.md ("Version 3").

   WHAT IS HERE, by the nine improvements:
     1 load less up front   planDays, chunkDays, dayTable, DEFAULTS
     2 new since last visit (all in the browser: lib/wn.client.js; the pure rule is newSince here so node can hold it)
     3 was / now chips      chipOf, makeGuard().chip
     4 people this period   peopleOf, makeGuard().path
     5 research calendar    calendarOf
     6 pages read           parsePageRanges, unionLength, pagesRead
     7 facets               facetsOf
     8 feed                 feedEntries, atomFeed (lib/wn-routes.js is the Astro route around it)
     9 thumbnails           snapFor
   Everything is optional input: with none of the new options given, buildPulse and the components draw what they drew before. */

const DAY = 864e5;
export const nf = (n) => n.toLocaleString("en-GB");
export const plural = (n, one, many) => `${nf(n)} ${n === 1 ? one : many}`;
/* the number of the day (days since 1970-01-01, UTC) of an ISO "YYYY-MM-DD"; the same number the page's script computes */
export const dayNum = (iso) => Math.round(Date.parse(String(iso).slice(0, 10) + "T00:00:00Z") / DAY);
export const isoOf = (n) => new Date(n * DAY).toISOString().slice(0, 10);

/* THE KNOBS. The page and the older-days route both read these, so the chunks a page lists are the chunks the route writes. */
export const DEFAULTS = {
  windowDays: 30,     // the page opens on the last 30 days
  maxRows: 600,       // ... but never more than about this many rows inline (a day is never split)
  minOlder: 80,       // fewer older rows than this: put everything inline, as before (a request is dearer than 80 rows)
  chunkRows: 250,     // an older-days file holds about this many rows (a day is never split)
  chunkDays: 45,      //   ... or this many days, whichever comes first
  peopleCap: 60,      // the people strip names at most this many, the rest are a count
  feedLimit: 50,
  ribbonCards: 4,     // the header ribbon's panel links to this many of the newest cards (components/PulseRibbon.astro reads the same number)
};
/* THE RIBBON'S CARDS. components/PulseRibbon.astro lists the `RIBBON_CARDS` newest cards of pulse.cards, and a research card links to /whats-new/#d<day>. The page
   must hold those days itself, however quiet the log has been (see ribbonDays and planDays): the same number is read in both places. */
export const RIBBON_CARDS = DEFAULTS.ribbonCards;
const rowsIn = (d) => d.research.length + d.corrections.length;

/* how many of the newest days (pulse.days, newest first) hold the research cards among the `n` newest cards of pulse.cards, which is the day each of them links to
   with #d<key>. The cards go day by day, a day's corrections first and then its one research card (lib/pulse.js), so the count is read off the days the same way.
   A correction's card links to its own page, not to a day, and needs no day in the page. */
export function ribbonDays(days, n = RIBBON_CARDS) {
  let cards = 0, last = 0;
  for (let i = 0; i < days.length && cards < n; i++) {
    const d = days[i];
    if (d.research.length && cards + d.corrections.length < n) last = i + 1;
    cards += d.corrections.length + (d.research.length ? 1 : 0);
  }
  return last;
}

/* ---------------------------------------------------------------- 1. LOAD LESS UP FRONT */

/**
 * Which days are drawn in the page and which wait in files. `days` is pulse.days (newest first).
 *   inline   the days drawn in the page: the last `windowDays` counted back from the build day `today`; if there are none (a quiet archive),
 *            the `windowDays` ending at the newest day with an entry (`stale: {from, to}` says so, so the page can say which period it opened on);
 *            then cut to `maxRows` rows (whole days, newest first, at least one day)
 *            AND never fewer days than the header ribbon links to (`ribbonDays`, `ribbonCards` = 4 newest cards): a log quiet for months still draws the four days its
 *            ribbon points at, even when they lie beyond the window or beyond `maxRows`
 *   older    the rest, newest first (empty = nothing to load: the page is drawn whole, as it always was)
 * An archive whose older part is small (`minOlder` rows) is drawn whole: the page then needs no file at all.
 */
export function planDays(days, o = {}) {
  const K = { ...DEFAULTS, ...o };
  const none = { inline: days, older: [], stale: null, trimmed: false };
  if (!days.length) return none;
  const today = dayNum(K.today || isoOf(Math.floor(Date.now() / DAY)));
  let from = today - K.windowDays + 1, stale = null;
  let cut = days.findIndex((d) => dayNum(d.iso) < from);
  if (cut === 0) {
    /* nothing inside the window: open on the most recent period that has any entry */
    const top = dayNum(days[0].iso);
    from = top - K.windowDays + 1;
    cut = days.findIndex((d) => dayNum(d.iso) < from);
    stale = { from: isoOf(Math.max(from, dayNum(days[days.length - 1].iso))), to: days[0].iso };
  }
  if (cut < 0) cut = days.length;
  let rows = 0, n = 0;
  for (; n < cut; n++) { const r = rowsIn(days[n]); if (n > 0 && rows + r > K.maxRows) break; rows += r; }
  /* the days the ribbon links to are inline whatever the window says (the ribbon's #d<day> must be an id on /whats-new/ itself) */
  n = Math.max(n, Math.min(days.length, ribbonDays(days, K.ribbonCards)));
  const trimmed = n < cut;
  const older = days.slice(n);
  if (older.reduce((s, d) => s + rowsIn(d), 0) < K.minOlder) return { ...none, stale: null };
  return { inline: days.slice(0, n), older, stale, trimmed };
}

/* the id of every day that is in a file and not in the page (`planDays(...).older`): "d2026-10-01". A link to `/whats-new/#<one of these>` is not broken (the page loads the file
   and scrolls to the day); a tool that reads the built page's HTML will not find the id there. In a build that has the files, kit/tools/wnolder.py reads the same ids off them. */
export const olderDayIds = (plan) => (plan && plan.older ? plan.older.map((d) => "d" + d.key) : []);

/* the older days cut into files: about `chunkRows` rows or `chunkDays` days each, a day never split; a file is named by its NEWEST day's key
   (the file for the days from 2026-11-03 back is `2026-11-03.json`), so the name does not change when an older day is added */
export function chunkDays(older, o = {}) {
  const K = { ...DEFAULTS, ...o };
  const out = []; let cur = null;
  for (const d of older) {
    const r = rowsIn(d);
    if (!cur || (cur.rows + r > K.chunkRows && cur.days.length) || cur.days.length >= K.chunkDays) { cur = { key: d.key, days: [], rows: 0 }; out.push(cur); }
    cur.days.push(d); cur.rows += r;
  }
  return out.map((c) => ({ key: c.key, days: c.days, rows: c.rows, newest: dayNum(c.days[0].iso), oldest: dayNum(c.days[c.days.length - 1].iso) }));
}

/* the figures of EVERY day (so the period buttons and the chips stay true for the whole log although most days are not in the page):
   [dayNumber, searches, corrections, found, nil, partial, blocked, walkedWaypoints[], pageRangesByWaypoint{}], waypoint names as indexes into W */
export function dayTable(days) {
  const W = [], at = new Map();
  const wi = (k) => { if (!at.has(k)) { at.set(k, W.length); W.push(k); } return at.get(k); };
  const t = days.map((d) => {
    const c = { found: 0, nil: 0, partial: 0, blocked: 0 };
    for (const e of d.research) if (e.kind in c) c[e.kind]++;
    const walked = [...new Set(d.research.filter((e) => e.walked && e.wk).map((e) => wi(e.wk)))];
    const pg = {};
    for (const e of d.research) if (e.pg && e.wk) { const i = wi(e.wk); (pg[i] = pg[i] || []).push(...e.pg); }
    for (const i of Object.keys(pg)) pg[i] = mergeRanges(pg[i]);
    const row = [dayNum(d.iso), d.research.length, d.corrections.length, c.found, c.nil, c.partial, c.blocked];
    if (walked.length || Object.keys(pg).length) row.push(walked, pg);
    return row;
  });
  return { t, W };
}

/* ---------------------------------------------------------------- 6. PAGES READ */

/* "1-47, 60-72" → [[1,47],[60,72]]; "12" → [[12,12]]. ONLY a field that is wholly page numbers (an optional "p." / "pp." / "images" in front, ranges
   joined by commas or semicolons, an en dash as good as a hyphen). Free text ("Read in full", "Frames 3-31 of 40", "all pages of 12 volumes") is not
   a count of anything and returns null. A backwards range ("10-5") is a typo, not a count: null for the whole field. */
export function parsePageRanges(s) {
  const t = String(s == null ? "" : s).trim();
  if (!t || t.length > 240) return null;
  const m = /^(?:(?:pp?|images?|img|frames?|pages?)\.?\s*)?(\d+(?:\s*[-–—]\s*\d+)?(?:\s*[,;]\s*\d+(?:\s*[-–—]\s*\d+)?)*)$/i.exec(t);
  if (!m) return null;
  const out = [];
  for (const tok of m[1].split(/\s*[,;]\s*/)) {
    const [a, b] = tok.split(/\s*[-–—]\s*/).map(Number);
    const hi = b === undefined ? a : b;
    if (hi < a || hi > 1e6) return null;
    out.push([a, hi]);
  }
  return out;
}
/* ranges sorted and merged: [[3,38],[3,27],[40,40]] → [[3,38],[40,40]] (touching ranges stay apart: 1-5 and 6-9 are 9 images either way) */
export function mergeRanges(rs) {
  const a = rs.map((r) => [r[0], r[1]]).sort((x, y) => x[0] - y[0] || x[1] - y[1]), out = [];
  for (const r of a) { const l = out[out.length - 1]; if (l && r[0] <= l[1]) { if (r[1] > l[1]) l[1] = r[1]; } else out.push(r); }
  return out;
}
export const unionLength = (rs) => mergeRanges(rs).reduce((n, r) => n + (r[1] - r[0] + 1), 0);
/* the waypoint of a row (the book or volume it read): its `waypoint`, else its `film`, else its source line; lower case, one space, no punctuation noise.
   Two rows of the same waypoint share their ranges, so an image read twice is one image. */
export const waypointOf = (r, srcText = "") => {
  const raw = [r.waypoint, r.film, srcText].find((x) => x != null && String(x).trim() !== "");
  return String(raw == null ? "" : raw).toLowerCase().replace(/[\s\u00a0]+/g, " ").replace(/[«»"'`*_]/g, "").trim();
};
/* the figures of a set of research entries: books walked (distinct waypoints with a walked row), images read (the union of the parsed ranges, per waypoint),
   and how many rows gave a parsable range */
export function pagesRead(entries) {
  const walked = new Set(), by = new Map(); let parsed = 0;
  for (const e of entries) {
    if (e.kind === "corrected") continue;
    const k = e.wk || "row:" + e.order;
    if (e.walked) walked.add(k);
    if (e.pg) { parsed++; if (!by.has(k)) by.set(k, []); by.get(k).push(...e.pg); }
  }
  let images = 0; for (const rs of by.values()) images += unionLength(rs);
  return { books: walked.size, images, parsed };
}
/* the same from the day table (what the page's script has): the days in `rows` (table rows) and the waypoint names W */
export function pagesFromTable(rows) {
  const walked = new Set(), by = {};
  for (const r of rows) { if (r[7]) for (const i of r[7]) walked.add(i); if (r[8]) for (const i of Object.keys(r[8])) (by[i] = by[i] || []).push(...r[8][i]); }
  let images = 0; for (const i of Object.keys(by)) images += unionLength(by[i]);
  return { books: walked.size, images };
}
/* "In this period: 3 books walked, 1,204 images read" ("" when there is neither) */
export function pagesLine(p) {
  const bits = [];
  if (p.books) bits.push(plural(p.books, "book walked", "books walked"));
  if (p.images) bits.push(plural(p.images, "image read", "images read"));
  return bits.join(", ");
}

/* ---------------------------------------------------------------- 3 and 4: THE LIVING GUARD */

/* what an archive withholds, as one object the whole page asks. `paths` are the pages of people the archive does not publish (a person link to one of them
   is dropped), `names` the names of those people (a chip or a feed summary that says one is dropped), `cutoffYear` the living line (lib/person.js
   cutoffYear(): 1946 in 2026): a chip that carries a year on or after it is dropped, because a person born on or after the line may be living.
   An empty guard drops nothing: an archive that passes none gets the page it had. */
const fold = (s) => String(s == null ? "" : s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const slashed = (p) => { const t = String(p || "").split(/[?#]/)[0].toLowerCase(); return t.endsWith("/") ? t : t + "/"; };
export function makeGuard(o = {}) {
  const paths = new Set((o.paths || []).map(slashed));
  const slugs = new Set((o.slugs || []).map((s) => String(s).toLowerCase()));
  const names = (o.names || []).map(fold).filter((n) => n.length >= 3);
  const cut = o.cutoffYear > 0 ? +o.cutoffYear : 0;
  const empty = !paths.size && !slugs.size && !names.length && !cut;
  const hasName = (t) => { const f = " " + fold(t).replace(/[^\p{L}\p{N}]+/gu, " ") + " "; return names.some((n) => f.includes(" " + n.replace(/[^\p{L}\p{N}]+/gu, " ") + " ")); };
  return {
    empty,
    /* is a person's page withheld? (the path itself, or a slug that is a segment of it) */
    path: (p) => !empty && (paths.has(slashed(p)) || (slugs.size > 0 && slashed(p).split("/").some((s) => s && slugs.has(s)))),
    /* does a text name a withheld person? */
    text: (t) => !empty && hasName(t),
    /* may this short text stand as a was / now chip? (see chipOf) */
    chip: (t) => !empty && (hasName(t) || (cut > 0 && (String(t).match(/\b(1[5-9]\d\d|20\d\d)\b/g) || []).some((y) => +y >= cut))),
  };
}
export const NO_GUARD = makeGuard();

/* A WAS / NOW CHIP (item 3): a short plain string, or "" (no chip). Markup, links and emphasis marks are stripped, spaces collapsed, at most `max` characters
   (cut at a word with an ellipsis); a chip the guard refuses (it names a withheld person, or carries a year on or after the living line) is "" so the row
   shows no chip rather than a chip that says a living person's name or date. */
export function chipOf(s, guard = NO_GUARD, max = 70) {
  let t = String(s == null ? "" : s).replace(/<[^>]*>/g, " ").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (t.length > max) { const c = t.slice(0, max), k = c.lastIndexOf(" "); t = c.slice(0, k > max * 0.6 ? k : max).replace(/[,;:(—\-\s]+$/, "") + "…"; }
  return guard.chip(t) ? "" : t;
}

/* ---------------------------------------------------------------- 4. PEOPLE THIS PERIOD */

/* the people the research rows of a set of entries were found for, once each (by page), newest first: [[path, name], ...]. The people are the rows' own
   `for` chips, which pulse.js has already put through the guard, and the guard is asked again here, so a withheld person is never in the strip. */
export function peopleOf(entries, guard = NO_GUARD) {
  const seen = new Set(), out = [];
  for (const e of entries) {
    if (e.kind === "corrected" || !e.people) continue;
    for (const [h, n] of e.people.list) { if (seen.has(h) || guard.path(h) || guard.text(n)) continue; seen.add(h); out.push([h, n]); }
  }
  return out;
}

/* ---------------------------------------------------------------- 5. RESEARCH CALENDAR */

const DOW = (n) => (new Date(n * DAY).getUTCDay() + 6) % 7;     // Monday = 0
/* the year strip: whole weeks (Monday first) ending with the week of the newest day, as many as there are days to show, at most `weeks` (52), at least
   `min` (13); each cell {n: day number, iso, searches, corrections, level 0-4, key (the day's id when it is an exact day of the log)}.
   Counts only: no names, no text. Level: 0 none; else 1 to 4 on a square-root scale of the busiest day, so one huge day does not turn every other day pale. */
export function calendarOf(days, o = {}) {
  const exact = days.filter((d) => d.exact);
  if (!exact.length) return null;
  const weeks = o.weeks || 52, min = o.min || 13;
  const by = new Map(exact.map((d) => [dayNum(d.iso), d]));
  const newest = Math.max(...by.keys()), oldest = Math.min(...by.keys());
  const endWeek = newest - DOW(newest) + 6;                       // the Sunday that ends the newest day's week
  let startWeek = oldest - DOW(oldest);
  const span = Math.round((endWeek - startWeek + 1) / 7);
  const nWeeks = Math.max(min, Math.min(weeks, span));
  startWeek = endWeek - nWeeks * 7 + 1;
  const max = Math.max(...[...by.values()].filter((d) => dayNum(d.iso) >= startWeek).map((d) => d.research.length), 1);
  const cols = [];
  let active = 0, total = 0, firstActive = "", lastActive = "";
  for (let w = 0; w < nWeeks; w++) {
    const col = [];
    for (let i = 0; i < 7; i++) {
      const n = startWeek + w * 7 + i, d = by.get(n);
      const s = d ? d.research.length : 0, c = d ? d.corrections.length : 0;
      const level = s + c === 0 ? 0 : Math.min(4, 1 + Math.floor(3 * Math.sqrt(Math.max(0, (s || 1) - 1) / Math.max(1, max - 1))) );
      if (s + c) { active++; total += s; if (!firstActive) firstActive = isoOf(n); lastActive = isoOf(n); }
      col.push({ n, iso: isoOf(n), searches: s, corrections: c, level, key: d ? d.key : "", future: n > newest });
    }
    cols.push(col);
  }
  return { weeks: cols, from: isoOf(startWeek), to: isoOf(endWeek), active, searches: total, max, firstActive, lastActive };
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/* the words of one cell, for the screen reader and the tooltip: "12 Dec: 4 searches" / "12 Dec: 4 searches, 1 correction" / "12 Dec: 1 correction" */
export function calLabel(c) {
  const d = `${+c.iso.slice(8, 10)} ${MONTHS[+c.iso.slice(5, 7) - 1]}`;
  const bits = [];
  if (c.searches) bits.push(plural(c.searches, "search", "searches"));
  if (c.corrections) bits.push(plural(c.corrections, "correction", "corrections"));
  return `${d}: ${bits.join(", ") || "nothing recorded"}`;
}
/* the weeks cut into blocks of `per` weeks (13 = a quarter), each with the month names at the weeks a month starts: the blocks wrap into lines on a phone */
export function calBlocks(cal, per = 12) {
  /* blocks of at most `per` weeks, as even as they can be (13 weeks are 7 and 6, not 12 and 1): 12 weeks of 24px squares and the weekday labels are 304px, which
     fits a 375px phone's box (313px); 13 were 328px and ran under its edge */
  const out = [], n = Math.max(1, Math.ceil(cal.weeks.length / per)), base = Math.floor(cal.weeks.length / n), extra = cal.weeks.length % n;
  for (let i = 0, k = 0; i < cal.weeks.length; k++) {
    const size = base + (k < extra ? 1 : 0), weeks = cal.weeks.slice(i, i + size);
    i += size;
    /* a month's name stands over the week that holds its 1st (and over the block's first week, so a block never starts unnamed) */
    const months = [];
    weeks.forEach((w, j) => {
      const first = w.find((c) => +c.iso.slice(8, 10) === 1);
      if (first) months.push([j, MONTHS[+first.iso.slice(5, 7) - 1]]);
      else if (j === 0) months.push([0, MONTHS[+w[0].iso.slice(5, 7) - 1]]);
    });
    out.push({ weeks, months });
  }
  return out;
}

/* ---------------------------------------------------------------- 7. FACETS */

const TAG_SKIP = new Set(["hit", "nil", "found", "nothing", "miss", "walked", "correction", "partial", "blocked", "yield", "already-held", "web", "index", "method"]);
/* the filters an archive's rows can offer: source (the provider), place and tag, each only when the rows give at least two different values; each
   option with its count over the WHOLE log. [{id, label, options: [[value, n], ...]}] */
export function facetsOf(entries, o = {}) {
  const cap = o.cap || 40, skip = new Set([...TAG_SKIP, ...(o.skipTags || [])].map((s) => s.toLowerCase()));
  const tally = (get) => { const m = new Map(); for (const e of entries) { if (e.kind === "corrected") continue; for (const v of get(e)) m.set(v, (m.get(v) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])); };
  const defs = [
    ["source", "Source", (e) => (e.provider && e.provider !== "Other sources" ? [e.provider] : [])],
    ["place", "Place", (e) => (e.place ? [e.place] : [])],
    ["tag", o.tagLabel || "Tag", (e) => (e.tags || []).filter((t) => !skip.has(t.toLowerCase()))],
  ];
  const out = [];
  for (const [id, label, get] of defs) {
    const all = tally(get);
    if (all.length < 2) continue;
    out.push({ id, label, options: all.slice(0, cap), more: Math.max(0, all.length - cap) });
  }
  return out;
}

/* ---------------------------------------------------------------- 9. THUMBNAILS */

/* the archive's own published snapshot for a research row, or null. `snaps` is the archive's data/snapshots.json rows ({id, entry, page, title, people:[{href}], captured}).
   A row says which with `snap: "<id>"`; failing that, a snapshot captured on the row's day that supports a person the row was found for. A snapshot that supports a
   withheld person is never used. Only an image the snapshot row names (its own `entry` crop, else its `page`) is ever drawn: nothing is fetched or copied. */
export function snapFor(raw, iso, people, snaps, guard = NO_GUARD) {
  if (!Array.isArray(snaps) || !snaps.length) return null;
  const ok = (s) => s && s.id && (s.entry || s.page) && !(s.people || []).some((p) => p && (guard.path(p.href || "") || guard.text(p.name || "")));
  const pick = (id) => snaps.find((s) => s.id === id);
  let s = null;
  const want = raw && raw.snap;
  if (typeof want === "string" && want) s = pick(want);
  else if (Array.isArray(want) && want.length) s = pick(String(want[0]));
  else if (people && people.length) {
    const paths = new Set(people.map(([h]) => slashed(h)));
    s = snaps.find((x) => x.captured && String(x.captured).slice(0, 10) === iso && (x.people || []).some((p) => p && p.href && paths.has(slashed(p.href))));
  }
  if (!ok(s)) return null;
  return { id: s.id, file: s.entry || s.page, w: +s.w || 0, h: +s.h || 0, alt: String(s.title || "").replace(/<[^>]*>/g, "").trim().slice(0, 140) };
}

/* ---------------------------------------------------------------- 8. FEED */

const clip = (t, n) => { t = String(t == null ? "" : t).replace(/\s+/g, " ").trim(); if (t.length <= n) return t; const c = t.slice(0, n), k = c.lastIndexOf(" "); return c.slice(0, k > n * 0.6 ? k : n).replace(/[,;:(—\-\s]+$/, "") + "…"; };
const OUT_WORD = { found: "Found something", nil: "Nothing found", partial: "Partly read", blocked: "Blocked", corrected: "Corrected" };
/* the newest `limit` entries as plain items {id, iso, title, summary, href}: the SAME entries the page draws (from pulse.entries, after the guard), their
   text the page's own text, and a text that names a withheld person is left out. `at(entry)` makes the address of an entry (the day's anchor, or the correction's). */
export function feedEntries(pulse, o = {}) {
  const guard = o.guard || NO_GUARD, limit = o.limit || DEFAULTS.feedLimit;
  const safe = (t) => (guard.text(t) ? "" : String(t || ""));
  return pulse.entries.slice(0, limit).map((e, i) => {
    const people = e.people && e.people.list.filter(([h, n]) => !guard.path(h) && !guard.text(n));
    let summary;
    if (e.kind === "corrected") {
      summary = [e.wasChip && `was: ${e.wasChip}`, e.nowChip && `now: ${e.nowChip}`].filter(Boolean).join(" · ");
    } else {
      summary = [OUT_WORD[e.kind], safe(e.place), e.pages && e.pages.length < 24 ? safe(e.pages) : "", safe(e.more)].filter(Boolean).join(" · ");
      if (people && people.length) summary += ` · found for ${plural(people.length, "person", "people")}`;
    }
    return { id: (e.key || "") || `${e.iso}-${e.order}`, iso: e.iso, title: safe(e.title) || safe(e.head) || "Entry", summary: clip(summary, 300), href: o.at ? o.at(e) : "", kind: e.kind, i };
  });
}
const esc = (s) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* an Atom 1.0 document (RFC 4287): required feed id, title, updated, author; each entry id, title, updated, link, summary */
export function atomFeed(items, o) {
  const host = new URL(o.site).hostname;
  const upd = (iso) => `${iso}T12:00:00Z`;
  const updated = items.length ? upd(items.reduce((m, x) => (x.iso > m ? x.iso : m), items[0].iso)) : "1970-01-01T00:00:00Z";
  const lines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom">',
    `  <title>${esc(o.title)}</title>`,
    `  <subtitle>${esc(o.subtitle || "")}</subtitle>`,
    `  <id>tag:${esc(host)},2026:whats-new</id>`,
    `  <updated>${updated}</updated>`,
    `  <link rel="self" type="application/atom+xml" href="${esc(o.self)}"/>`,
    `  <link rel="alternate" type="text/html" href="${esc(o.page)}"/>`,
    `  <author><name>${esc(o.author || o.title)}</name></author>`,
  ];
  for (const x of items) {
    lines.push("  <entry>",
      `    <title>${esc(x.title)}</title>`,
      `    <id>tag:${esc(host)},${esc(x.iso)}:whats-new/${esc(x.id)}</id>`,
      `    <updated>${upd(x.iso)}</updated>`,
      `    <link rel="alternate" type="text/html" href="${esc(x.href)}"/>`,
      `    <summary type="text">${esc(x.summary)}</summary>`,
      "  </entry>");
  }
  lines.push("</feed>", "");
  return lines.join("\n");
}

/* ---------------------------------------------------------------- 2. NEW SINCE YOUR LAST VISIT (the pure rule; the browser holds the state) */

/* `state` is {d: newest day number seen, n: the entries that day held when it was seen}; `table` the day table. New entries are those on a day after `d`, plus
   the ones a day `d` has gained since (entries come newest-first inside a day, so they are the first `now - n` of it). Returns {count, from: {day, take}} where
   `take` says how many entries of the first new day are new (all of them, for a day after `d`). */
export function newSince(state, table) {
  if (!state || !table.length) return { count: 0, firstDay: 0, byDay: {} };
  let count = 0, firstDay = 0; const byDay = {};
  for (const r of table) {
    const day = r[0], held = r[1] + r[2];
    const k = day > state.d ? held : day === state.d ? Math.max(0, held - state.n) : 0;
    if (k) { byDay[day] = k; count += k; if (!firstDay || day > firstDay) firstDay = day; }
  }
  return { count, firstDay, byDay };
}
