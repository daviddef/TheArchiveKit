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
import { legCurve } from "./mapgeom.js";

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

/* A noun that agrees with its count (28 December 2026: "8 surname familys"). `plural` is the archive's own plural when it gives one
   (meta.lineLabelPlural); else y after a consonant becomes ies, s x z ch sh gain es, anything else gains s. One is the word as given. */
export function pluralize(word, n = 2, plural = "") {
  const w = String(word ?? "");
  if (n === 1) return w;
  if (plural && String(plural).trim()) return String(plural).trim();
  if (/[^aeiou]y$/i.test(w)) return w.slice(0, -1) + "ies";
  if (/(s|x|z|ch|sh)$/i.test(w)) return w + "es";
  return w + "s";
}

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

/* legs: [{from:{name,lat,lon,short?}, to:{name,lat,lon,short?}, when, grade?, km?}]   `when` is "1711", "1787–1863" or "now".
   Returns the places in the order the legs reach them, the legs with a year to reveal them at, and the words.
   THE LEGS ARE PUT IN ORDER HERE (28 December 2026): by the year each begins, earliest first; a stable sort, so legs of one year keep the
   order they were given in, and a leg with no year ("now", or none) goes after every dated one, in the order given. The places, the
   caption, the slider's steps and the drawing all follow that order, so an archive passes its legs in any order. */
export function compassOrder(legs) {
  return (legs || []).map((L, i) => { const ys = yearsIn(L.when); return { L, i, y: ys.length ? Math.min(...ys) : null }; })
    .sort((a, b) => (a.y == null) - (b.y == null) || (a.y != null && a.y - b.y) || a.i - b.i).map((x) => x.L);
}
export function compassFacts(given) {
  const legs = compassOrder(given);
  const places = [];
  const idOf = (p) => {
    let i = places.findIndex((q) => q.name === p.name);
    if (i < 0) { places.push({ id: `p${places.length}`, name: p.name, lat: p.lat, lon: p.lon, ...(p.short ? { short: p.short } : {}) }); i = places.length - 1; }
    else if (p.short && !places[i].short) places[i].short = p.short;
    return places[i].id;
  };
  const out = legs.map((L, i) => {
    const ys = yearsIn(L.when);
    const open = /now|present|today/i.test(String(L.when ?? ""));
    return { id: `l${i}`, from: idOf(L.from), to: idOf(L.to), when: String(L.when ?? ""), y0: ys.length ? Math.min(...ys) : null, y1: ys.length ? Math.max(...ys) : null, open, km: L.km ?? null, grade: L.grade || "doc", step: i + 1 };
  });
  const ends = out.map((L) => L.y1).filter((y) => y != null);
  const starts = out.map((L) => L.y0).filter((y) => y != null);
  const first = starts.length ? Math.min(...starts) : null;
  const last = ends.length ? Math.max(...ends) : null;
  const anyOpen = out.some((L) => L.open);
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

/* ---- the map's labels (28 December 2026) ----
   A place's label: the archive's own `short` name when it gives one, else the name before " di " ("Mione di Ovaro" is "Mione"), cut at 22
   characters (it was 16, which printed "Smokvica Krmpot…"). */
export const LABEL_MAX = 22;
export const labelText = (p, max = LABEL_MAX) => shorten(String(p.short || "").trim() || String(p.name ?? "").split(" di ")[0], max);

const LBL = { char: 11.5, up: 19, down: 6, dx: 11, flip: 150 };
const boxOf = (x, y, anchor, w) => (anchor === "end" ? [x - w, y - LBL.up, x, y + LBL.down] : [x, y - LBL.up, x + w, y + LBL.down]);
const overlapArea = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/* Where each name is written. items: [{x, y, text}] in the order they are placed; `fixed` are boxes already taken ([x0,y0,x1,y1]). A name goes
   beside its dot, above and to the right (to the left near the right-hand edge), as it always has. If that would lie over a name already
   placed, or run off the picture, the later name is tried on the other side, then below on one side, then below on the other; the first
   place that is clear wins; if none is clear, the one with the least overlap; and a name is always slid back inside the picture.
   Deterministic: the same places give the same labels. Returns [{x, y, anchor}] in the order given. */
export function placeLabels(items, W, H, fixed = []) {
  const placed = fixed.slice();
  const inside = (b) => b[0] >= 2 && b[2] <= W - 2 && b[1] >= 2 && b[3] <= H - 2;
  return items.map((it) => {
    const w = it.text.length * LBL.char, def = it.x > W - LBL.flip ? "end" : "start";
    const other = def === "end" ? "start" : "end", sg = (a) => (a === "end" ? -1 : 1);
    const cands = [[def, it.y - 9], [other, it.y - 9], [def, it.y + 25], [other, it.y + 25]].map(([anchor, y]) => ({ anchor, x: Math.round(it.x) + sg(anchor) * LBL.dx, y: Math.round(y) }));
    let best = null;
    for (const c of cands) {
      const b = boxOf(c.x, c.y, c.anchor, w);
      const hit = placed.reduce((a, q) => a + overlapArea(b, q), 0);
      const score = (inside(b) ? 0 : 1e6) + hit;
      if (!best || score < best.score) best = { ...c, b, score };
      if (score === 0) break;
    }
    /* none is wholly inside the picture: slide the best one in */
    let { x, y, anchor, b } = best;
    if (!inside(b)) {
      const dx = b[0] < 2 ? 2 - b[0] : b[2] > W - 2 ? W - 2 - b[2] : 0;
      const dy = b[1] < 2 ? 2 - b[1] : b[3] > H - 2 ? H - 2 - b[3] : 0;
      x += dx; y += dy; b = boxOf(x, y, anchor, w);
    }
    placed.push(b);
    return { x, y, anchor };
  });
}

/* ---- the frame, optionally on the main cluster (prop frame="main"; DEFAULT OFF, 28 December 2026) ----
   David has not decided how far legs should be handled, so the default frame is the one HomeViews has always drawn: the box round every place.
   With frame="main", when one place (or a few) lies far from the rest, the frame is put on the main cluster and each leg that runs to a far place
   is drawn as an arrow to the edge of the picture, with the far place's name; the far place is not drawn. A place is far when the shortest link
   joining it to the others is longer than 1,500 km and more than five times the median link (single-linkage clusters, the largest is the main
   one; with no such gap, or no cluster of two or more, nothing is far and the frame is the default one). */
const rad = (d) => (d * Math.PI) / 180;
export function distKm(a, b) {
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function compassSplit(places, farKm = 1500, times = 5) {
  const n = places.length, all = { main: places.slice(), far: [] };
  if (n < 3) return all;
  /* Prim's minimum spanning tree */
  const inTree = [true, ...Array(n - 1).fill(false)], edges = [];
  const best = places.map((p, i) => ({ d: i ? distKm(places[0], p) : 0, from: 0 }));
  for (let k = 1; k < n; k++) {
    let j = -1;
    for (let i = 0; i < n; i++) if (!inTree[i] && (j < 0 || best[i].d < best[j].d)) j = i;
    inTree[j] = true; edges.push([best[j].from, j, best[j].d]);
    for (let i = 0; i < n; i++) if (!inTree[i]) { const d = distKm(places[j], places[i]); if (d < best[i].d) best[i] = { d, from: j }; }
  }
  const ds = edges.map((e) => e[2]).sort((a, b) => a - b);
  const median = ds.length % 2 ? ds[(ds.length - 1) / 2] : (ds[ds.length / 2 - 1] + ds[ds.length / 2]) / 2;
  const cut = Math.max(farKm, times * median);
  const comp = places.map((_, i) => i);
  const root = (i) => { while (comp[i] !== i) i = comp[i] = comp[comp[i]]; return i; };
  for (const [a, b, d] of edges) if (d <= cut) comp[root(a)] = root(b);
  const groups = new Map();
  places.forEach((p, i) => { const r = root(i); (groups.get(r) || groups.set(r, []).get(r)).push(p); });
  if (groups.size < 2) return all;
  const list = [...groups.values()];
  const main = list.reduce((m, g) => (g.length > m.length ? g : m), list[0]);
  if (main.length < 2) return all;
  return { main, far: places.filter((p) => !main.includes(p)) };
}

/* Everything the Compass svg draws, as plain data (so the Kit's test can compare it): the legs as curves, the dots with their names,
   and, with frame="main", the arrows to the edge. `P` is the picture's projection (mapgeom.makeProjection: X, Y, W, H). Without `frame`
   (or with "all") the legs and dots are exactly what the component drew before: the curve of legCurve at bend 0.13, a dot at the projected
   place, rounded to a tenth. */
export const LEG_CLASS = { doc: "solid", inf: "dashed", lore: "dotted" };
export function compassScene(cf, P, opts = {}) {
  const W = P.W, H = P.H, mode = opts.frame === "main" ? "main" : "all";
  const bend = opts.bend ?? 0.13;
  const split = mode === "main" ? compassSplit(cf.places) : { main: cf.places, far: [] };
  const far = new Set(split.far.map((p) => p.id));
  const at = {};
  for (const p of cf.places) at[p.id] = { ...p, x: P.X(p.lon), y: P.Y(p.lat) };
  const dotStep = {};
  cf.places.forEach((p) => { dotStep[p.id] = 0; });
  cf.legs.forEach((L) => { dotStep[L.to] = dotStep[L.to] ? Math.min(dotStep[L.to], L.step) : L.step; });
  const legs = [], arrows = [];
  const M = 12;
  for (const L of cf.legs) {
    const a = at[L.from], b = at[L.to], fa = far.has(L.from), fb = far.has(L.to);
    if (!fa && !fb) { legs.push({ id: L.id, d: legCurve(a, b, bend).d, cls: LEG_CLASS[L.grade] || "dotted", step: L.step }); continue; }
    if (fa && fb) continue; /* both ends far: it stays in the list under the picture */
    /* one end far: a straight arrow from the near dot towards the far place, stopping at the edge of the picture */
    const near = fa ? b : a, away = fa ? a : b, out = fa ? a : b;
    const dx = out.x - near.x, dy = out.y - near.y;
    let t = Infinity;
    if (dx > 0) t = Math.min(t, (W - M - near.x) / dx); else if (dx < 0) t = Math.min(t, (M - near.x) / dx);
    if (dy > 0) t = Math.min(t, (H - M - near.y) / dy); else if (dy < 0) t = Math.min(t, (M - near.y) / dy);
    t = Math.max(0, Math.min(1, t));
    const ex = near.x + dx * t, ey = near.y + dy * t;
    const d = fa ? `M${r1(ex)} ${r1(ey)}L${r1(near.x)} ${r1(near.y)}` : `M${r1(near.x)} ${r1(near.y)}L${r1(ex)} ${r1(ey)}`;
    arrows.push({ id: L.id, d, cls: LEG_CLASS[L.grade] || "dotted", step: L.step, far: away.name, text: labelText(away), ex: r1(ex), ey: r1(ey) });
  }
  /* the arrows' own names sit at the edge, and the dots' names keep clear of them */
  const edgeItems = arrows.map((A) => ({ x: A.ex, y: Math.max(26, Math.min(H - 8, A.ey)), text: A.text }));
  const edgeLbl = edgeItems.map((it) => {
    const anchor = it.x > W / 2 ? "end" : "start";
    return { x: Math.round(it.x) + (anchor === "end" ? -8 : 8), y: Math.round(it.y) - 9, anchor };
  });
  arrows.forEach((A, i) => { A.label = { ...edgeLbl[i], text: A.text }; });
  const fixed = arrows.map((A) => boxOf(A.label.x, A.label.y, A.label.anchor, A.label.text.length * LBL.char));
  const shownPlaces = cf.places.filter((p) => !far.has(p.id));
  const pts = shownPlaces.map((p) => at[p.id]);
  const named = opts.named || labelled(pts, 70);
  const idx = [...named].sort((x, y) => x - y);
  const texts = idx.map((i) => labelText(shownPlaces[i]));
  const placedL = placeLabels(idx.map((i, k) => ({ x: pts[i].x, y: pts[i].y, text: texts[k] })), W, H, fixed);
  const labelOf = new Map(idx.map((i, k) => [i, { ...placedL[k], text: texts[k] }]));
  const dots = shownPlaces.map((p, i) => ({ id: p.id, x: r1(at[p.id].x), y: r1(at[p.id].y), step: dotStep[p.id], label: labelOf.get(i) || null }));
  return { mode, legs, arrows, dots, far: split.far.map((p) => p.name) };
}

/* ============================== ORBIT ============================== */
/* A star's brightness: how many of four things the archive can say about this person it has actually read.
     a source is cited for them        (srcs)
     their birth year is a recorded one, not an estimate        (no `birth_year` gap)
     their death year is a recorded one        (no `death_year` gap)
     their parents are linked, and the link was read from a register, not an index        (a parent, and no `parent_index` gap)
   0 to 4. The tree file carries no other grade, and these four are the ones its own "what is missing" panel is made of. */
export function skyScore(p, hasSrc = true) {
  const gaps = new Set((p.gaps || []).map((g) => g.k));
  let s = 0;
  if (Array.isArray(p.srcs) && p.srcs.length) s++;
  if (!gaps.has("birth_year")) s++;
  if (p.dy != null && !gaps.has("death_year")) s++;
  if ((p.father || p.mother) && !gaps.has("parent_index")) s++;
  /* A tree file that cites no source for ANYONE (Booyzen: 299 people, none) has only three things to score, so the sky ran 0 to 3 and its brightest
     stars sat a step short of the top. With no source anywhere the three that exist are rescaled over the same 0 to 4 (0, 1, 3, 4), so the best
     documented people still reach the brightest star. */
  if (!hasSrc) s = Math.round((s * 4) / 3);
  return s;
}
/* does any person in the tree file cite a source? (the sky is rescaled when nobody does) */
export const treeHasSources = (people) => (people || []).some((p) => Array.isArray(p.srcs) && p.srcs.length > 0);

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
  const hasSrc = treeHasSources(all);
  /* "well documented": three or four of four; with no source anywhere, all three of the three that exist (score 4 on the rescaled scale) */
  const goodAt = hasSrc ? 3 : 4;
  const gmap = generations(all);
  const maxGen = Math.max(0, ...people.map((p) => gmap.get(p.id) || 0));
  const lines = (tree.lines || []).map((l, i) => ({ i, name: l.sur ?? l.name ?? `Line ${i + 1}`, n: 0, good: 0 }));
  for (const p of people) {
    const L = lines[p.line] || (lines[p.line] = { i: p.line, name: `Line ${p.line + 1}`, n: 0, good: 0 });
    L.n++;
    if (skyScore(p, hasSrc) >= goodAt) L.good++;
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
    stars.push({ id: p.id, line: p.line, score: skyScore(p, hasSrc), g, x: Math.max(3, Math.min(W - 3, x)), y: Math.max(3, Math.min(H - 3, y)), ang, rad });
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
  const good = stars.filter((s) => s.score >= goodAt).length;
  const n = stars.length;
  const label = String(tree.meta?.lineLabel || "research line").toLowerCase();
  const labelPlural = String(tree.meta?.lineLabelPlural || "").toLowerCase();
  const caption = `${nf(n)} ${n === 1 ? "person" : "people"} in ${used.length} ${pluralize(label, used.length, labelPlural)}; the brightest are the best documented.`;
  return { W, H, cx, cy, stars, paths, rings, lines: used, n, good, maxGen, label, labelPlural, hasSrc, caption };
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
/* A skip made of names (the `skipNames` prop): an archive passes the first names of a living person WITHOUT writing them into a pattern on its
   page. Case does not matter and a name is a whole word (Unicode letters, so "Žarko" works). The names are matched and never printed: nothing
   this returns, and nothing the component writes, holds one. `base` (default SKIP_DEFAULT) is kept: a name adds to the default, never replaces it. */
export function skipWith(names, base = SKIP_DEFAULT) {
  const ws = (names || []).map((x) => String(x ?? "").trim()).filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!ws.length) return base;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${ws.join("|")})(?![\\p{L}\\p{N}])`, "iu");
  return { test: (q) => (base ? base.test(q) : false) || re.test(q) };
}
/* A question's status: a row with none (Luwinski keeps no grades) is open. */
const statusOf = (r) => String(r.status ?? r.state ?? "").trim().toLowerCase() || "open";
/* The first `n` questions to show, in the archive's own order, that name nobody who may be living.
   - a row with no status or state is open;
   - with n or more open ones the first n open ones show, EXCEPT that the first blocked one always takes the last place: the oldest blocked
     question used to be unreachable behind three open ones (n of 2 or more);
   - with fewer open ones, open and blocked show in the archive's order;
   - the caption drops a clause that is 0 ("19 questions open", not "19 questions open and 0 blocked") and agrees with its numbers. */
export function planFacts(rows, n = 3, skip = SKIP_DEFAULT) {
  const all = (rows || []).map((r) => ({ q: r.q, st: statusOf(r) }));
  const pick = all.filter((r) => (r.st === "open" || r.st === "blocked") && r.q && !skip.test(r.q));
  const open = pick.filter((r) => r.st === "open");
  let list = open.length >= n ? open.slice(0, n) : pick.slice(0, n);
  const firstBlocked = pick.find((r) => r.st === "blocked");
  if (n >= 2 && firstBlocked && !list.includes(firstBlocked)) list = [...list.slice(0, n - 1), firstBlocked];
  const chosen = list.map((r) => ({ q: String(r.q).replace(/\s+/g, " ").trim(), status: r.st }));
  const stillOpen = all.filter((r) => r.st === "open").length;
  const blocked = all.filter((r) => r.st === "blocked").length;
  const qs = (k) => `${nf(k)} ${k === 1 ? "question" : "questions"}`;
  const bits = [];
  if (stillOpen) bits.push(`${qs(stillOpen)} open`);
  if (blocked) bits.push(stillOpen ? `${nf(blocked)} blocked` : `${qs(blocked)} blocked`);
  const said = bits.join(" and ");
  const caption = chosen.length
    ? `Where to look next: ${said}. First in line: ${chosen[0].q}`
    : said ? `Where to look next: ${said}.` : "No open questions are recorded.";
  const tally = [stillOpen ? `${nf(stillOpen)} open` : "", blocked ? `${nf(blocked)} blocked` : ""].filter(Boolean).join(" and ");
  return { chosen, stillOpen, blocked, tally, caption };
}

/* ============================== the whole band ============================== */
export const LABELS = {
  compass: (c) => `Compass: ${c.caption}`,
  orbit: (o) => `Orbit: ${o.caption}`,
  canvas: (c) => `Canvas: ${c.caption}`,
  plan: (p) => `Plan: ${p.caption}`,
};
