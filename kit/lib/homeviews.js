/* The four pictures on an archive's home page (components/HomeViews.astro), as data a component can draw. Build time only.

   Pure on purpose: it imports no JSON and no Astro, so kit/tools/homeviews_logic.mjs can run it under plain Node. The one thing
   that needs the base map (the Compass coast) is done in the component, through storymap.js; this file works out everything else:
   what the caption says, where each star goes, which three questions the Plan shows, and the address each tile opens.

   FOUR TILES, ONE EACH FOR THE TREE CANVAS'S FOUR TOOLS (Record Atlas, recordatlas.org/tree-canvas/):
     compass  the legs of the family's moves between dated places, on the coast
     orbit    one star per person: ring = generation, sector = research line, size = how well documented
     canvas   the direct line, generation by generation, a card for each, no names
     plan     the first three open questions, in the archive's own order

   LIVING PEOPLE. The sky is made from the people file that feeds the archive's own tree (data/tree-page/tree.json, which the
   /roots/ viewer is built from). It draws a point for each person and NO NAME. It takes only rows the tree file marks as drawn
   (they have a line), never a row marked `living`, never a placeholder, and assertSkySafe() stops the build if any star is not in
   that file, is flagged living, or looks possibly living (born after 1920 with no death year). The same rule as the kit's other
   living checks, and with a stricter cut-off than they use, because a star has no reason to be near the line. */
import { canvasHref } from "./canvaslink.js";

export const CURRENT_LINE = 1920; /* born after this with no death year: possibly living, so not in the sky */

export const TOOLS = {
  canvas: { name: "Canvas", to: null, blurb: "Draw and arrange the tree" },
  compass: { name: "Compass", to: "compass", blurb: "Watch the family move across the map" },
  orbit: { name: "Orbit", to: "orbit", blurb: "Every family as a sky of stars" },
  plan: { name: "Plan", to: null, blurb: "What to look for next, and where" },
};
export const ORDER = ["compass", "orbit", "canvas", "plan"];

/* The address a tile opens. The Tree Canvas reads ?archive=<key> and, for Compass and Orbit, &to=compass / &to=orbit (Record Atlas
   tree-canvas/app.js). It has no address for Plan on an archive's tree (its Plan reads a GEDCOM), so `plan` returns null and the
   component is given the archive's own page to open instead. An unknown archive key returns null. */
export function toolHref(archive, tool, keys) {
  const base = canvasHref(archive, null, keys);
  if (!base) return null;
  if (tool === "canvas") return base;
  const t = TOOLS[tool];
  if (!t || !t.to) return null;
  return `${base}&to=${t.to}`;
}

export const nf = (n) => Number(n).toLocaleString("en-GB");
const r1 = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const escapeXml = esc;

/* ---------- shared: a short label, wrapped ---------- */
export function shorten(s, n) {
  s = String(s ?? "").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  const sp = cut.lastIndexOf(" ");
  return (sp > n * 0.5 ? cut.slice(0, sp) : cut).replace(/[\s,;:.—-]+$/, "") + "…";
}
/* greedy wrap into at most `lines` lines of at most `width` characters; the last line is shortened if the text runs on */
export function wrapLines(s, width, lines) {
  const words = String(s ?? "").replace(/\s+/g, " ").trim().split(" ");
  const out = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= width) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
      if (out.length === lines - 1) { cur = words.slice(i).join(" "); break; }
    }
  }
  if (cur) out.push(shorten(cur, width));
  return out.slice(0, lines);
}

/* ============================== COMPASS ============================== */
export const yearsIn = (s) => (String(s ?? "").match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) || []).map(Number);

/* legs: [{from:{name,lat,lon}, to:{name,lat,lon}, when}]   `when` is "1711", "1787–1863" or "now".
   Returns the places in the order the legs reach them, the legs with a year to reveal them at, and the words. */
export function compassFacts(legs) {
  const places = [];
  const idOf = (p) => {
    let i = places.findIndex((q) => q.name === p.name);
    if (i < 0) { places.push({ id: `p${places.length}`, name: p.name, lat: p.lat, lon: p.lon }); i = places.length - 1; }
    return places[i].id;
  };
  const out = (legs || []).map((L, i) => {
    const ys = yearsIn(L.when);
    const open = /now|present|today/i.test(String(L.when ?? ""));
    return { id: `l${i}`, from: idOf(L.from), to: idOf(L.to), when: String(L.when ?? ""), y0: ys.length ? Math.min(...ys) : null, y1: ys.length ? Math.max(...ys) : null, open, km: L.km ?? null };
  });
  const starts = out.map((L) => L.y0).filter((y) => y != null);
  const ends = out.map((L) => L.y1).filter((y) => y != null);
  const first = starts.length ? Math.min(...starts) : null;
  const last = ends.length ? Math.max(...ends) : null;
  const anyOpen = out.some((L) => L.open);
  /* a leg with no year of its own ("now") is revealed after every dated one */
  const reveal = out.map((L, i) => ({ i, y: L.y0 ?? (L.open ? Infinity : last ?? 0) })).sort((a, b) => a.y - b.y || a.i - b.i);
  reveal.forEach((r, k) => { out[r.i].step = k + 1; });
  const names = places.map((p) => p.name);
  const shown = names.length <= 5 ? names.join(", ") : `${names.slice(0, 4).join(", ")} … ${names[names.length - 1]}`;
  const n = out.length;
  const span = first == null ? "" : ` between ${first} and ${anyOpen ? "now" : last}`;
  const caption = n ? `Moved ${n} ${n === 1 ? "time" : "times"}${span}: ${shown}.` : "No moves are recorded yet.";
  return { places, legs: out, first, last: anyOpen ? "now" : last, n, names, caption };
}

/* The frame for the map: the box round the places, widened to the tile's shape (aspect = width / height) and padded, in
   degrees, with the same arithmetic as the equirectangular projection (x is scaled by the cosine of the middle latitude). */
export function compassFrame(places, aspect = 1.6, pad = 0.14) {
  if (!places.length) return null;
  const minSpan = 1.2;
  let w = Math.min(...places.map((p) => p.lon)), e = Math.max(...places.map((p) => p.lon));
  let s = Math.min(...places.map((p) => p.lat)), n = Math.max(...places.map((p) => p.lat));
  if (e - w < minSpan) { const m = (e + w) / 2; w = m - minSpan / 2; e = m + minSpan / 2; }
  if (n - s < minSpan) { const m = (n + s) / 2; s = m - minSpan / 2; n = m + minSpan / 2; }
  { const dw = (e - w) * pad, dh = (n - s) * pad; w -= dw; e += dw; s -= dh; n += dh; }
  for (let k = 0; k < 4; k++) {
    const mid = Math.max(-80, Math.min(80, (s + n) / 2));
    const c = Math.cos((mid * Math.PI) / 180);
    const wu = (e - w) * c, hu = n - s;
    if (wu / hu < aspect) { const need = hu * aspect / c - (e - w); w -= need / 2; e += need / 2; }
    else { const need = wu / aspect - hu; s -= need / 2; n += need / 2; }
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  /* a frame that runs off the world is slid back inside it rather than squeezed */
  if (w < -180) { e += -180 - w; w = -180; }
  if (e > 180) { w -= e - 180; e = 180; }
  if (s < -84) { n += -84 - s; s = -84; }
  if (n > 84) { s -= n - 84; n = 84; }
  return { west: r1(clamp(w, -180, 180)), east: r1(clamp(e, -180, 180)), south: r1(clamp(s, -84, 84)), north: r1(clamp(n, -84, 84)), projection: "equirectangular" };
}

/* A path as pathD() writes it ("M1.2 3.4L5.6 7.8…Z", rings one after another), as a small one: whole units, Douglas-Peucker at
   `eps` units, rings too small to see dropped, relative lines. A 640-wide picture shown 300 wide does not miss a tenth of a unit. */
export function compactPath(d, eps = 0.9, minArea = 3) {
  const rings = String(d || "").split(/(?=M)/).filter(Boolean);
  const out = [];
  for (const g of rings) {
    const closed = /Z\s*$/.test(g);
    const nums = (g.replace(/[MZ]/g, "").split("L").map((q) => q.trim().split(/\s+/).map(Number))).filter((p) => p.length === 2 && p.every(Number.isFinite));
    if (nums.length < 2) continue;
    let pts = rdp(nums, eps).map(([x, y]) => [Math.round(x), Math.round(y)]);
    pts = pts.filter((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]);
    if (closed) {
      let a = 0;
      for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; }
      if (pts.length < 3 || Math.abs(a / 2) < minArea) continue;
    } else if (pts.length < 2) continue;
    let s = `M${pts[0][0]} ${pts[0][1]}l`;
    let prev = pts[0];
    const parts = [];
    for (let i = 1; i < pts.length; i++) { parts.push(`${pts[i][0] - prev[0]} ${pts[i][1] - prev[1]}`); prev = pts[i]; }
    /* "3 4 -2 5": numbers after a first one need a space only when the next one is not negative */
    s += parts.join(" ").replace(/ -/g, "-");
    out.push(s + (closed ? "z" : ""));
  }
  return out.join("");
}
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const f = pts[0], l = pts[pts.length - 1];
  if (Math.hypot(f[0] - l[0], f[1] - l[1]) < 1e-9) {
    /* a closed ring has no chord to measure from: split it at the point farthest from its start */
    let m = 1, dm = -1;
    for (let i = 1; i < pts.length - 1; i++) { const d = Math.hypot(pts[i][0] - f[0], pts[i][1] - f[1]); if (d > dm) { dm = d; m = i; } }
    return [...rdp(pts.slice(0, m + 1), eps), ...rdp(pts.slice(m), eps).slice(1)];
  }
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let dmax = 0, idx = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + bx * ay - by * ax) / L;
      if (d > dmax) { dmax = d; idx = i; }
    }
    if (dmax > eps && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/* Which places get a name written beside the dot: the first, the last, and any other that is at least `gap` units from every
   name already placed. A dot with no name is still in the list under the picture. */
export function labelled(pts, gap = 64) {
  if (!pts.length) return new Set();
  const want = new Set([0, pts.length - 1]);
  const placed = [...want].map((i) => pts[i]);
  for (let i = 1; i < pts.length - 1; i++) {
    if (placed.every((q) => Math.hypot(q.x - pts[i].x, q.y - pts[i].y) >= gap)) { want.add(i); placed.push(pts[i]); }
  }
  return want;
}

/* ============================== ORBIT ============================== */
/* A star's brightness: how many of four things the archive can say about this person it has actually read.
     a source is cited for them        (srcs)
     their birth year is a recorded one, not an estimate        (no `birth_year` gap)
     their death year is a recorded one        (no `death_year` gap)
     their parents are linked, and the link was read from a register, not an index        (a parent, and no `parent_index` gap)
   0 to 4. The tree file carries no other grade, and these four are the ones its own "what is missing" panel is made of. */
export function skyScore(p) {
  const gaps = new Set((p.gaps || []).map((g) => g.k));
  let s = 0;
  if (Array.isArray(p.srcs) && p.srcs.length) s++;
  if (!gaps.has("birth_year")) s++;
  if (p.dy != null && !gaps.has("death_year")) s++;
  if ((p.father || p.mother) && !gaps.has("parent_index")) s++;
  return s;
}

const SIZE = [2.6, 3.4, 4.4, 5.6, 7]; /* star diameter in picture units, by score */

export function looksLiving(p) {
  if (p.living) return true;
  if (p.placeholder) return true;
  const by = Number(p.by), dy = p.dy;
  if (Number.isFinite(by) && by > CURRENT_LINE && (dy == null || dy === "")) return true;
  return false;
}

/* generation: 0 for a person with no recorded parent in the file, else one more than the older of the parents */
export function generations(people) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const memo = new Map();
  const gen = (id, seen = new Set()) => {
    if (memo.has(id)) return memo.get(id);
    const p = byId.get(id);
    if (!p || seen.has(id)) return 0;
    seen.add(id);
    const ps = [p.father, p.mother].filter((x) => x && byId.has(x));
    const g = ps.length ? 1 + Math.max(...ps.map((x) => gen(x, seen))) : 0;
    memo.set(id, g);
    return g;
  };
  for (const p of people) gen(p.id);
  return memo;
}

/* The sky's people: the drawn rows of the tree file (the ones with a research line). A row the tree file itself marks `living` (name and
   relationship only) or a placeholder is not a person with a record and is left out. A drawn row that merely LOOKS living (born after
   1920, no death year) is not left out quietly: it reaches assertSkySafe(), which stops the build, because the tree file should never
   have drawn it. */
export function skyPeople(tree) {
  return (tree.people || []).filter((p) => p.line != null && !p.living && !p.placeholder);
}

/* The build stops here if a star is not in the tree file, or the person might be alive. `livingIds` is optional: ids an archive
   keeps in its own ledger of living people. */
export function assertSkySafe(stars, tree, livingIds = []) {
  const ids = new Set((tree.people || []).map((p) => p.id));
  const live = new Set(livingIds);
  const rows = new Map((tree.people || []).map((p) => [p.id, p]));
  for (const s of stars) {
    if (!ids.has(s.id)) throw new Error(`HomeViews: a star (${s.id}) is not in the tree file that feeds the archive's own tree. The sky draws only people that tree already includes.`);
    const p = rows.get(s.id);
    if (live.has(s.id)) throw new Error(`HomeViews: ${s.id} is on the archive's living list and cannot be a star.`);
    if (p.living) throw new Error(`HomeViews: ${s.id} is a living person in the tree file (living: true) and cannot be a star.`);
    if (p.placeholder) throw new Error(`HomeViews: ${s.id} is a placeholder row in the tree file and cannot be a star.`);
    if (Number(p.by) > CURRENT_LINE && (p.dy == null || p.dy === "")) throw new Error(`HomeViews: ${s.id} was born ${p.by} and has no death year: possibly living, so not a star.`);
  }
  return true;
}

const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

/* The sky. tree = the tree file's object ({meta, lines, people}); returns the star paths, the rings and the facts. */
export function buildSky(tree, opts = {}) {
  const W = opts.W ?? 640, H = opts.H ?? 400, cx = W / 2, cy = H / 2;
  const livingIds = opts.livingIds || [];
  const all = tree.people || [];
  const people = skyPeople(tree);
  assertSkySafe(people, tree, livingIds);
  const gmap = generations(all);
  const maxGen = Math.max(0, ...people.map((p) => gmap.get(p.id) || 0));
  const lines = (tree.lines || []).map((l, i) => ({ i, name: l.sur ?? l.name ?? `Line ${i + 1}`, n: 0, good: 0 }));
  for (const p of people) {
    const L = lines[p.line] || (lines[p.line] = { i: p.line, name: `Line ${p.line + 1}`, n: 0, good: 0 });
    L.n++;
    if (skyScore(p) >= 3) L.good++;
  }
  const used = lines.filter((l) => l.n > 0);
  /* sectors: width follows the square root of the count, so a line of eight people is still a sliver you can see */
  const gap = 5 * (Math.PI / 180);
  const wsum = used.reduce((a, l) => a + Math.sqrt(l.n), 0);
  const room = 2 * Math.PI - gap * used.length;
  let a = -Math.PI / 2;
  for (const l of used) { l.span = (Math.sqrt(l.n) / wsum) * room; l.a0 = a; a += l.span + gap; }
  const rMin = 12, rMax = Math.min(cy, cx / 1.6) - 6;
  /* the first generations are the crowded ones, so the rings crowd towards the middle less than an even step would */
  /* generation g fills the band between its ring and the next one out, so the sky is a disc, not a hoop */
  const perGen = Array.from({ length: maxGen + 1 }, () => 0);
  for (const p of people) perGen[gmap.get(p.id) || 0]++;
  const cum = [0];
  perGen.forEach((c, g) => cum.push(cum[g] + c));
  const edge = (g) => rMin + Math.sqrt(Math.pow(Math.min(1, cum[Math.min(g, maxGen + 1)] / Math.max(1, cum[maxGen + 1])), 0.7)) * (rMax - rMin);
  const rOf = edge;
  const sq = 0.618033988749895;
  const seen = new Map();
  const stars = [];
  for (const p of people) {
    const L = lines[p.line];
    const k = (seen.get(p.line) || 0) + 1; seen.set(p.line, k);
    const g = gmap.get(p.id) || 0;
    const t = (k * sq) % 1;
    const ang = L.a0 + t * L.span;
    const rad = edge(g) + (0.08 + 0.84 * hash(p.id)) * (edge(g + 1) - edge(g));
    const x = Math.round(cx + Math.cos(ang) * rad * 1.55), y = Math.round(cy + Math.sin(ang) * rad);
    stars.push({ id: p.id, line: p.line, score: skyScore(p), g, x: Math.max(3, Math.min(W - 3, x)), y: Math.max(3, Math.min(H - 3, y)), ang, rad });
  }
  /* one path per line and brightness; stars in one path are drawn as zero-length round-capped segments, relative to each other */
  const paths = [];
  for (const l of used) {
    for (let sc = 0; sc <= 4; sc++) {
      const grp = stars.filter((s) => s.line === l.i && s.score === sc).sort((p, q) => p.g - q.g || p.ang - q.ang);
      if (!grp.length) continue;
      let d = `M${grp[0].x} ${grp[0].y}h0`;
      let px = grp[0].x, py = grp[0].y;
      for (let i = 1; i < grp.length; i++) { const dx = grp[i].x - px, dy = grp[i].y - py; d += `m${dx}${dy < 0 ? "" : " "}${dy}h0`; px = grp[i].x; py = grp[i].y; }
      paths.push({ line: l.i, score: sc, w: SIZE[sc], n: grp.length, d });
    }
  }
  const rings = Array.from({ length: maxGen + 1 }, (_, g) => ({ g, rx: r1(edge(g + 1) * 1.55), ry: r1(edge(g + 1)) }));
  const good = stars.filter((s) => s.score >= 3).length;
  const n = stars.length;
  const label = String(tree.meta?.lineLabel || "research line").toLowerCase();
  const caption = `${nf(n)} people in ${used.length} ${label}s; the brightest are the best documented.`;
  return { W, H, cx, cy, stars, paths, rings, lines: used, n, good, maxGen, label, caption };
}

/* ============================== CANVAS ============================== */
/* rows: the descent's rows as Descent.astro takes them ({gen, born, died, living, weak, spouse, children, place, hisSiblings}). Nobody is named. */
export function canvasFacts(rows) {
  const gens = (rows || []).map((r, i) => ({
    gen: r.gen ?? i + 1,
    living: !!r.living,
    weak: !!r.weak,
    born: r.living ? "" : String(r.born ?? "").match(/\d{4}/)?.[0] || "",
    hasSpouse: !!r.spouse,
    kids: (r.children || []).length,
    sibs: (r.hisSiblings || []).length,
    place: r.living ? "" : String(r.place ?? ""),
  }));
  const n = gens.length;
  const caption = n ? `The direct line, ${n} generations; add cousins a click at a time.` : "The direct line is not drawn yet.";
  return { gens, n, caption };
}

/* ============================== PLAN ============================== */
export const SKIP_DEFAULT = /\b(David|living|my|our|us|we)\b/i;
/* the first `n` questions that are still open (or blocked), in the archive's own order, that name nobody who may be living */
export function planFacts(rows, n = 3, skip = SKIP_DEFAULT) {
  const pick = (rows || []).filter((r) => (r.status === "open" || r.status === "blocked") && r.q && !skip.test(r.q));
  const open = pick.filter((r) => r.status === "open");
  const chosen = (open.length >= n ? open : pick).slice(0, n).map((r) => ({ q: String(r.q).replace(/\s+/g, " ").trim(), status: r.status }));
  const stillOpen = (rows || []).filter((r) => r.status === "open").length;
  const blocked = (rows || []).filter((r) => r.status === "blocked").length;
  const caption = chosen.length
    ? `Where to look next: ${nf(stillOpen)} questions open and ${nf(blocked)} blocked. First in line: ${chosen[0].q}`
    : "No open questions are recorded.";
  return { chosen, stillOpen, blocked, caption };
}

/* ============================== the whole band ============================== */
export const LABELS = {
  compass: (c) => `Compass: ${c.caption}`,
  orbit: (o) => `Orbit: ${o.caption}`,
  canvas: (c) => `Canvas: ${c.caption}`,
  plan: (p) => `Plan: ${p.caption}`,
};
