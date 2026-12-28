/* THE PULSE: what is new in an archive, and the archive in numbers. Kit version of the Defranceschi prototype (11 November 2026).
 *
 * Nothing here is written by hand and nothing is generated into a file that can go stale: it is computed at BUILD time from the logs the
 * archive already keeps (the search log, the corrections list, the work list) plus the few counts the archive passes in. A finding that
 * is logged shows up by the next build.
 *
 * PURE FUNCTIONS, no imports of archive data: the archive's own src/lib/pulse.js imports its JSON and calls buildPulse(); see
 * kit/docs/whats-new.md. The kit's own test is kit/tools/pulse_logic.mjs.
 *
 * Counts only, and the text of entries that the archive's own log and corrections pages already print (clipped, never rewritten):
 * nothing about a living person that those pages do not already hold, and no person is counted by name.
 *
 * RECEIPTS (12 November 2026, kit/lib/receipts.js): every search entry also carries `key` (the row's identity), `updated` (the archive's pages the
 * finding went into, from the row's `ev`, or logOnly) and, when the archive passes `receipts` ({live, main, asOf} from loadReceipts), `atlas`
 * (whether the Record Atlas has the row). Without `receipts` the entries are as they were and `atlas` is null.
 */
import { rowkey, stateOf } from "./receipts.js";
/* What's new v3 (28 December 2026): the pure pieces behind the nine improvements live in ./wn.js; this file only reads the extra row fields with them */
import { makeGuard, NO_GUARD, chipOf, parsePageRanges, waypointOf, snapFor } from "./wn.js";

/* the card kinds of the timeline (Record Atlas's vocabulary): a day's searches fold into ONE research card, each correction is its own */
import { corrIdMap } from "./corrections.js";
import { parseWhen } from "./when.js";
export { parseWhen };

export const CARD = {
  research: { label: "Research", glyph: "⚑", note: "registers and sources read that day, with what each gave" },
  corrected: { label: "Corrected", glyph: "✓", note: "an earlier claim was withdrawn or fixed" },
};
export const KIND = {
  found: { label: "Found", glyph: "✦", note: "a register or source gave something" },
  corrected: { label: "Corrected", glyph: "✓", note: "an earlier claim was withdrawn or fixed" },
  nil: { label: "Nothing found", glyph: "○", note: "searched, in the terms named, and nothing" },
  partial: { label: "Partly", glyph: "◐", note: "some of it read, some not" },
  blocked: { label: "Blocked", glyph: "■", note: "could not be read (a block, a restriction, not on the film)" },
};

/* the archives have written the same five outcomes with a dozen words (Searched.astro's ALIAS has the same list); a word not here is
   not guessed at: the row is left out of the timeline (it stays on the archive's own log page) */
export const OUTCOME = {
  hit: "found", yield: "found", found: "found",
  nothing: "nil", nil: "nil", miss: "nil", clean: "nil", null: "nil", empty: "nil",
  partial: "partial", part: "partial", mixed: "partial",
  blocked: "blocked", correction: "corrected",
};
const outcomeOf = (word, map) => {
  const w = String(word == null ? "" : word).trim().toLowerCase();
  if (map[w]) return map[w];
  if (/^(no |not there|nothing)/.test(w)) return "nil";
  return null;
};

/* the calendar day after an ISO day ("2026-11-12" → "2026-11-13"), by UTC arithmetic: no locale, no local time zone, and month and year ends roll over */
export const dayAfter = (iso) => new Date(Date.parse(iso + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);

const clean = (s) => String(s == null ? "" : s).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
export const clip = (s, n) => {
  s = clean(s);
  if (s.length <= n) return s;
  const c = s.slice(0, n), k = c.lastIndexOf(" ");
  return c.slice(0, k > n * 0.6 ? k : n).replace(/[,;:(—\-\s]+$/, "") + "…";
};
/* A DEEP LINK (22 November 2026): the row's `ev` entry may be ["/path/", "label", "a phrase from the page"]. The path may carry an anchor
   ("/page/#id"); the phrase, when given, is added as a TEXT FRAGMENT (#:~:text=...), which a browser scrolls to and highlights on any page, with no id in
   the page. Browsers without text fragments open the page at the anchor (or the top), so the link never breaks. The phrase is plain text as the reader
   sees it (no markup), 3 to 120 characters; anything else is left off. Encoded as the spec asks: encodeURIComponent plus "-", which text= uses as a separator. */
export const fragmentPhrase = (p) => {
  const t = clean(p);
  return t.length >= 3 && t.length <= 120 ? t : "";
};
export const deepHref = (path, phrase) => {
  const ph = fragmentPhrase(phrase);
  if (!ph || path.includes(":~:")) return path;
  return path + (path.includes("#") ? "" : "#") + ":~:text=" + encodeURIComponent(ph).replace(/-/g, "%2D");
};
/* the pages a finding went into: the row's `ev` entries ["/path/", "label", "phrase"?], once each, in order; `logOnly` = the row says the finding stays in the log */
const updatedOf = (r) => {
  const seen = new Set(), pages = [];
  for (const e of Array.isArray(r.ev) ? r.ev : []) {
    if (!Array.isArray(e) || typeof e[0] !== "string" || !e[0].startsWith("/") || e[0].startsWith("//")) continue;
    const href = deepHref(e[0], e[2]);
    if (seen.has(href)) continue;
    seen.add(href);
    pages.push([href, clean(e[1]) || e[0]]);
  }
  return { pages, logOnly: r.logOnly === true };
};
/* WHO a finding is for: the row's `for` entries ["/path/", "Name"] (the archive's own pages for the people, once each, in order), or `nobody: true`
   ("read, and no new person"). The names are the labels the archive gives its OWN pages for them, so a person the archive does not publish is never here. */
const peopleOf = (r, guard = NO_GUARD) => {
  const seen = new Set(), list = [];
  for (const e of Array.isArray(r.for) ? r.for : []) {
    if (!Array.isArray(e) || typeof e[0] !== "string" || !e[0].startsWith("/") || e[0].startsWith("//") || seen.has(e[0])) continue;
    const name = clean(e[1]);
    if (!name) continue;
    /* the archive's withheld people (o.living): a person link to one of them is dropped, as if the archive had no page for them */
    if (guard.path(e[0]) || guard.text(name)) continue;
    seen.add(e[0]);
    list.push([e[0], name]);
  }
  return { list, nobody: r.nobody === true && list.length === 0 };
};
const first = (r, keys) => { for (const k of keys) if (r[k] != null && r[k] !== "") return r[k]; return ""; };
/* the PROVIDER a source line belongs to ("Antenati — Linguaglossa, Nati 1887" → "Antenati"; "FamilySearch full text, Aguada" → "FamilySearch full text"):
   the text before the first dash, comma, colon, semicolon or bracket; a line with none, or a long one, is "Other sources". Rows of a day group under it. */
export const providerOf = (src) => {
  const t = clean(src).split(/\s[—–-]\s|[,:;(]/)[0].trim();
  return t && t.length <= 28 ? t : "Other sources";
};
/* where a row's own record is: an http(s) address in the row (url, href, or the first of urls); a site-internal path is not "the record" */
const extUrl = (r, keys) => {
  const c = [first(r, keys), ...(Array.isArray(r.urls) ? r.urls : [])];
  for (const x of c) if (typeof x === "string" && /^https?:\/\//i.test(x.trim())) return x.trim();
  return "";
};
/* "48-49" → "pp. 48-49", "12" → "p. 12"; free text stays as written */
export const pagesLabel = (s) => {
  const t = String(s == null ? "" : s).trim();
  if (/^\d+$/.test(t)) return "p. " + t;
  if (/^\d+\s*[–-]\s*\d+$/.test(t)) return "pp. " + t.replace(/\s+/g, "");
  return t;
};

/* the log files come as an array, as {rows:[]}, or as {searched:[]}; underscore rows (notes to the reader) are not entries */
export const rowsOf = (x) => {
  const a = Array.isArray(x) ? x : x && Array.isArray(x.rows) ? x.rows : x && Array.isArray(x.searched) ? x.searched : [];
  return a.filter((r) => r && typeof r === "object" && !("_note" in r));
};

/* the field names each archive has used, tried in order; an archive may override any of them in `fields` */
const FIELDS = {
  when: ["when", "date"],
  outcome: ["outcome", "status"],
  what: ["what", "scope", "result", "got"],
  src: ["src", "source"],
  place: ["dest", "where"],
  pages: ["pages"],
  url: ["url", "href"],
  cwhen: ["when", "date"],
  cwhat: ["what", "what_was_said", "was"],
  /* v3: the short «was» / «now» chips of a correction, and the tags of a search row (all optional) */
  cwas: ["wasChip"],
  cnow: ["nowChip"],
  tags: ["tags"],
};

/* the was / now chips of a correction: SAY BOTH. If the guard withholds either (it names a withheld person or carries a year on or after the living line) neither shows, so a
   card never says only what the register says and hides what the tree said; the card then shows its sentence alone, as it always did. */
function bothChips(was, now, guard) {
  const w = chipOf(was, guard), n = chipOf(now, guard);
  return w && n ? { wasChip: w, nowChip: n } : (w || n) && !(was && now) ? { wasChip: w, nowChip: n } : { wasChip: "", nowChip: "" };
}

/**
 * buildPulse({ searched, corrections, worklist, counts, fields, outcomeMap, logHref, correctionsHref, today })
 *   searched / corrections / worklist: the archive's JSON, whatever its shape (see rowsOf)
 *   counts: { people, sources } the archive passes in (the one thing it knows that no log holds); logged, walked, corrections, done, open are computed
 *   logHref / correctionsHref: where the archive's own pages are ("/searched/", "/corrections/")
 *   today: "YYYY-MM-DD", the build's UTC day (default: now). A work date up to ONE DAY after it is kept (the researcher's local day can be ahead of UTC); later is dropped.
 *   receipts: { live, main, asOf } from loadReceipts() (kit/lib/receipts.js), or null/absent: the entries then carry no Atlas state and nothing else changes
 *   living: { paths, slugs, names, cutoffYear } (optional, 28 December 2026): the people the archive withholds. A `for` person on one of those pages (or with one of those
 *           names) is dropped from every row, a was / now chip that names one, or carries a year on or after cutoffYear, is dropped, and so the people strip and the feed
 *           (built from these entries) never show them. Absent: nothing is dropped beyond what the archive's own `for` lists already leave out.
 *   snapshots: the archive's data/snapshots.json rows (optional): a row with `snap: "<id>"`, or a snapshot captured on the row's day that supports a person the row was
 *           found for, gets `snap` {id, file, w, h, alt}: the thumbnail beside it. Absent: no row has one.
 */
export function buildPulse(o = {}) {
  const F = { ...FIELDS, ...(o.fields || {}) };
  const OUT = { ...OUTCOME, ...(o.outcomeMap || {}) };
  const logHref = o.logHref || "/searched/", corHref = o.correctionsHref || "/corrections/";
  const today = o.today || new Date().toISOString().slice(0, 10);
  /* a work date is the researcher's LOCAL day, and the build's `today` is UTC: a researcher in Australia (UTC+10/11) writes tomorrow's date for up to
     ~11 hours, and one at UTC+14 for 14. So a date up to ONE DAY after `today` is a real date (kept); two days or more after is a typo (left out).
     Every date check below (the log's rows and the corrections') goes through okDate, so the two cannot disagree. */
  const tomorrow = dayAfter(today);
  const okDate = (w) => w && +w.iso.slice(0, 4) >= 2020 && w.iso <= tomorrow;

  const guard = o.living ? (typeof o.living.chip === "function" ? o.living : makeGuard(o.living)) : NO_GUARD;
  const log = rowsOf(o.searched), cor = rowsOf(o.corrections);
  const rc = o.receipts && (o.receipts.live || o.receipts.main) ? o.receipts : null;
  const entries = [];
  log.forEach((r, i) => {
    const w = parseWhen(first(r, F.when));
    const kind = outcomeOf(first(r, F.outcome), OUT);
    if (!okDate(w) || !kind) return;
    const ev = Array.isArray(r.ev) ? r.ev.find((e) => Array.isArray(e) && typeof e[0] === "string" && e[0].startsWith("/") && e[1]) : null;
    const place = String(first(r, F.place));
    const pages = String(first(r, F.pages));
    const srcText = clip(first(r, F.src), 120);
    const key = rowkey(r);
    const people = peopleOf(r, guard);
    const rawTags = first(r, F.tags);
    const tags = Array.isArray(rawTags) ? [...new Set(rawTags.filter((t) => typeof t === "string").map((t) => clean(t).replace(/\|/g, "/")).filter((t) => t && t.length <= 28))].slice(0, 16) : [];
    entries.push({
      iso: w.iso, exact: w.exact, kind, order: i,
      head: ev ? clean(ev[1]) : clip(first(r, F.what) || first(r, F.src), 120),
      /* what a row shows: the SOURCE'S NAME as its title (linked to the record itself when the row has an address), the sentence beneath */
      title: srcText || clip(first(r, F.what), 120) || (ev ? clean(ev[1]) : ""),
      more: srcText ? clip(first(r, F.what), 260) : "",
      src: clip(first(r, F.src), 110),
      provider: providerOf(first(r, F.src)),
      ext: extUrl(r, F.url),
      story: ev ? deepHref(ev[0], ev[2]) : "",
      href: ev ? deepHref(ev[0], ev[2]) : logHref,
      walked: r.walked === true,
      place: place.length > 0 && place.length <= 32 && !/[·;]/.test(place) ? place.trim() : "",
      pages: pages.length > 0 && pages.length <= 24 ? pages.trim() : "",
      key, atlas: rc ? stateOf(key, rc.live, rc.main) : null, updated: updatedOf(r), people,
      /* v3: the tags, the page ranges the row read (null unless the field is wholly page numbers), the waypoint they belong to, the thumbnail */
      tags, pg: parsePageRanges(first(r, F.pages)), wk: waypointOf(r, String(first(r, F.src))),
      snap: snapFor(r, w.iso, people.list, o.snapshots, guard),
    });
  });
  /* each correction links to ITS OWN entry on the corrections page (the anchor lib/corrections.js makes from the row), and names who it is about
     when the row says (`for`, the same ["/path/", "Name"] list a search row uses: the archive's own pages for the people, never one it does not publish) */
  const cids = corrIdMap(cor);
  cor.forEach((r, i) => {
    const w = parseWhen(first(r, F.cwhen));
    const what = first(r, F.cwhat);
    if (!okDate(w) || !what) return;
    entries.push({ iso: w.iso, exact: w.exact, kind: "corrected", order: 100000 + i, head: clip(what, 160), title: clip(what, 160), more: "", src: "", provider: "", ext: "", story: "", href: corHref.replace(/#.*$/, "") + "#" + cids.get(r), walked: false, place: "", pages: "", key: "", atlas: null, updated: { pages: [], logOnly: false }, people: peopleOf(r, guard), tags: [], pg: null, wk: "", snap: null,
      /* v3: the short chips «was: X · now: Y» (the archive's own words, already short; a long or guarded chip is "") */
      ...bothChips(first(r, F.cwas), first(r, F.cnow), guard) });
  });
  /* newest first; within a day, the later row of the log first */
  entries.sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : b.order - a.order));

  /* THE DAYS: entries of one day (month-only entries share their month); corrections are cards of their own, the day's searches fold into one */
  const days = [];
  for (const e of entries) {
    const key = e.exact ? e.iso : e.iso.slice(0, 7);
    let d = days[days.length - 1];
    if (!d || d.key !== key) days.push((d = { key, iso: e.iso, exact: e.exact, corrections: [], research: [] }));
    (e.kind === "corrected" ? d.corrections : d.research).push(e);
  }
  const listOf = (a, max) => (a.length <= 1 ? a.join("") : a.length <= max ? a.slice(0, -1).join(", ") + " and " + a[a.length - 1] : a.slice(0, max).join(", ") + " and " + (a.length - max) + " more");
  for (const d of days) {
    const r = d.research;
    d.found = r.filter((e) => e.kind === "found").length;
    const places = [...new Set(r.map((e) => e.place).filter(Boolean))];
    const provs = [...new Set(r.map((e) => e.provider).filter((p) => p && p !== "Other sources"))];
    d.used = provs.length ? " — used " + listOf(provs, 3) : "";
    const g = new Map();
    for (const e of r) { if (!g.has(e.provider)) g.set(e.provider, []); g.get(e.provider).push(e); }
    d.groups = [...g].map(([name, rows]) => ({ name, rows, found: rows.filter((e) => e.kind === "found").length, nil: rows.filter((e) => e.kind === "nil").length }));
    d.summary = r.length ? `Research: ${r.length} ${r.length === 1 ? "search" : "searches"}${places.length ? " at " + listOf(places, 3) : ""}` : "";
    d.tally = r.length ? ` · ${d.found} of ${r.length} found something` : "";
    /* "8 of 9 in the Atlas": of the rows that make a mark, those whose receipt is in the deployed Atlas. "Nothing to send" rows are not counted; a row whose state is unknown is in neither figure. */
    const n = { in: 0, going: 0, notSent: 0, nothing: 0 };
    for (const e of r) { const s = e.atlas && e.atlas.state; if (s === "in-atlas") n.in++; else if (s === "going-live") n.going++; else if (s === "not-sent") n.notSent++; else if (s === "nothing-to-send") n.nothing++; }
    const makes = n.in + n.going + n.notSent;
    d.atlas = rc ? { ...n, makes } : null;
    d.atlasTally = rc && makes ? ` · ${n.in} of ${makes} in the Atlas` : "";
  }
  /* the flat list of cards, newest first, as the header panel shows it */
  const cards = [];
  for (const d of days) {
    for (const c of d.corrections) cards.push({ type: "corrected", iso: d.iso, exact: d.exact, head: c.head, href: c.href });
    if (d.research.length) cards.push({ type: "research", iso: d.iso, exact: d.exact, head: d.summary + d.tally, href: "/whats-new/#d" + d.key });
  }
  /* `latest` is the newest WORK date in the log, which may be `today`'s tomorrow (see okDate); the seven days are counted back from it, not from `today`,
     so a row dated a day ahead is the newest day and is inside the week. The header says "to <latest>" and means the newest day the work was done. */
  const latest = entries.length ? entries[0].iso : "";
  const weekFrom = latest ? new Date(Date.parse(latest + "T00:00:00Z") - 6 * 864e5).toISOString().slice(0, 10) : "";
  const week = {}, total = {};
  for (const k of Object.keys(KIND)) { week[k] = 0; total[k] = 0; }
  for (const e of entries) { total[e.kind]++; if (e.iso >= weekFrom) week[e.kind]++; }

  const wl = rowsOf(o.worklist);
  const c = o.counts || {};
  return {
    entries, days, cards, latest, weekFrom, week, total,
    /* the build's UTC day: the page and the older-days route both cut the log at it, so they cannot disagree about which days are inline */
    today,
    /* the archive's withheld people (see `living`): the page, the strip and the feed ask it again before they print a name */
    guard,
    atlas: rc ? { asOf: rc.asOf || "", live: !!rc.live, main: !!rc.main } : null,
    counts: {
      people: c.people || 0,
      sources: c.sources || 0,
      logged: log.length,
      walked: log.filter((r) => r.walked === true).length,
      corrections: cor.length,
      done: wl.filter((r) => r.state === "done").length,
      open: wl.filter((r) => r.state === "next" || r.state === "running").length,
    },
  };
}

export const fmtDay = (iso, exact = true) => {
  const d = new Date(iso + "T00:00:00Z");
  return exact
    ? d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
};
export const nf = (n) => n.toLocaleString("en-GB");

/* the numbers of the panel and of the top of /whats-new/: [figure, name, what it counts]; a number the archive has none of is not shown.
   The name agrees with the figure (28 December 2026: "1 books walked" was printed): one has a singular, every other number the plural. */
export const tiles = (pulse) => {
  const c = pulse.counts;
  return [
    [c.people, "person", "people", "in the register"],
    [c.logged, "search", "searches", "of registers and sources logged"],
    [c.walked, "book walked", "books walked", "every entry of the book read"],
    [c.corrections, "correction", "corrections", "claims withdrawn or fixed, in the open"],
    [c.done, "task done", "tasks done", `${nf(c.open)} still open`],
    [c.sources, "source", "sources", "named and described"],
  ].filter(([n]) => n > 0).map(([n, one, many, d]) => [nf(n), n === 1 ? one : many, d]);
};
