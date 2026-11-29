/* Snapshots: the one shape every archive's /snapshots/ page is drawn from.
 *
 * The data is data/snapshots.json, written by kit/tools/snapshots.py (see kit/docs/snapshots.md). A row:
 *   { id, entry, page, title, film, where, view, says, people:[{ name, href }], captured, noteUrl, w, h }
 * `w` and `h` are the size of the picture shown first (0 when it cannot be read).
 * `entry` (a close crop) and `page` (the whole page) are file names in the archive's image folder
 * (site/public/snaps/ unless the page says otherwise), or paths under site/public/ when they hold a "/",
 * so an archive that already publishes its plates does not keep a second copy of them. */

/** The address of one image. `u` prefixes the deployment base. */
export function imageHref(name, u = (p) => p, dir = "snaps") {
  if (!name) return "";
  if (/^https:\/\//.test(name)) return name;
  const path = name.includes("/") ? name.replace(/^\/+/, "") : `${dir}/${name}`;
  return u("/" + path.split("/").map((s) => encodeURIComponent(decodeURIComponent(s))).join("/"));
}

/** A person a snapshot supports, as a link. Older rows say `kind` ("people" / "found") and no href. */
export function personHref(p) {
  if (p.href) return p.href;
  return p.kind === "found" ? `/found/${p.slug}/` : `/people/${p.slug}/`;
}

export const anchorOf = (text) =>
  "book-" + (String(text || "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
    .slice(0, 60) || "other");

/** Rows grouped by the book (or the holding) they come from, in the order the books first appear. */
export function byBook(rows = []) {
  const books = [];
  const seen = new Map();
  for (const r of rows) {
    const film = r.film || "Other holdings";
    let b = seen.get(film);
    if (!b) {
      let id = anchorOf(film), n = 2;
      while (books.some((x) => x.id === id)) id = `${anchorOf(film)}-${n++}`;
      b = { film, id, rows: [] };
      seen.set(film, b);
      books.push(b);
    }
    b.rows.push(r);
  }
  return books;
}

/** Finds and images, counted from the rows themselves so a page can never print a stale total. */
export function totals(rows = []) {
  const images = new Set();
  for (const r of rows) for (const f of [r.entry, r.page]) if (f) images.add(f);
  return { finds: rows.length, images: images.size };
}
