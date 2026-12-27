/* wn-routes.js: the two optional endpoints behind What's new v3, as one-line route files an archive adds (kit/docs/whats-new.md, "Version 3").
   Astro only (it renders a kit component and answers a request); the logic they carry is in ./wn.js and is tested in node (kit/tools/wn_logic.mjs).

   1. THE OLDER DAYS (load less up front).  src/pages/whats-new-older/[chunk].json.js:
        import { olderDaysRoute } from "@daviddef/archive-kit/lib/wn-routes.js";
        import WhatsNewDay from "@daviddef/archive-kit/components/WhatsNewDay.astro";
        import { pulse } from "../../lib/pulse.js";
        export const { getStaticPaths, GET } = olderDaysRoute(pulse, { Day: WhatsNewDay, atlasId: "luwinski" });
      (the component is passed in, not imported here: a .js file inside node_modules is loaded by Node as it stands and Node cannot read an .astro file; the archive's own
      file is built by Vite, which can. For the same reason this file takes the site's base from `o.base` and never imports lib/url.js.)
      and `older` on the page: <WhatsNew pulse={pulse} older atlasId="luwinski" ... />. The page then draws only the newest period; the rest of the days are
      written here as already-rendered fragments (the SAME WhatsNewDay component the page uses), a file per ~250 rows, fetched when the reader asks.
      `atlasId` and `logHref` must be what the page passes (the file says whether it was drawn «wired»; the page refuses a file that disagrees).
   2. THE FEED.  src/pages/whats-new.atom.js:
        import { atomRoute } from "@daviddef/archive-kit/lib/wn-routes.js";
        import { pulse } from "../lib/pulse.js";
        export const GET = atomRoute(pulse, { title: "Luwinski Archive: what's new" });
      and `feed="/whats-new.atom"` on the page (the footer link, and the <link rel="alternate">). The absolute addresses come from `site` in astro.config.mjs,
      the same value the sitemap reads. */
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { ARCHIVE_IDS } from "./receipts.js";
import { planDays, chunkDays, feedEntries, atomFeed, DEFAULTS } from "./wn.js";

/* the deployment base ("" for every archive today, which is served from its domain's root); the page's own links get theirs from lib/url.js inside the component */
const baseOf = (o) => ((o && o.base) || "").replace(/\/$/, "");
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

export function olderDaysRoute(pulse, o = {}) {
  if (!o.Day) throw new Error("olderDaysRoute: pass the day component, { Day: WhatsNewDay } (import it from @daviddef/archive-kit/components/WhatsNewDay.astro in the route file)");
  const wired = !!o.atlasId || !!pulse.atlas;
  if (wired && !ARCHIVE_IDS.includes(o.atlasId)) throw new Error(`olderDaysRoute: atlasId must be one of ${ARCHIVE_IDS.join(", ")} (got "${o.atlasId}"): the same one the page passes.`);
  const plan = planDays(pulse.days, { ...(o.plan || {}), today: pulse.today });
  const chunks = chunkDays(plan.older, o.plan || {});
  return {
    getStaticPaths: () => chunks.map((c) => ({ params: { chunk: c.key }, props: { chunk: c } })),
    GET: async ({ props }) => {
      const c = props.chunk;
      const container = await AstroContainer.create();
      let html = "";
      for (const d of c.days) html += await container.renderToString(o.Day, { props: { d, logHref: o.logHref || "/searched/", wired, snapHref: o.snapHref || "/snapshots/" } });
      return new Response(JSON.stringify({ v: 1, w: wired ? 1 : 0, key: c.key, rows: c.rows, html }), { headers: JSON_HEADERS });
    },
  };
}

export function atomRoute(pulse, o = {}) {
  return ({ site }) => {
    if (!site) throw new Error("atomRoute: astro.config.mjs has no `site`; the feed's addresses must be absolute (the sitemap reads the same value).");
    const base = baseOf(o), u = (p) => base + p;
    const pageUrl = new URL(u(o.page || "/whats-new/"), site).href;
    const items = feedEntries(pulse, {
      guard: pulse.guard, limit: o.limit || DEFAULTS.feedLimit,
      at: (e) => (e.kind === "corrected" ? new URL(e.href.startsWith("/") ? u(e.href) : e.href, site).href : pageUrl + "#d" + (e.exact ? e.iso : e.iso.slice(0, 7))),
    });
    const body = atomFeed(items, {
      site: site.href, title: o.title || "What's new", subtitle: o.subtitle || "The registers read and the corrections made, newest first.",
      self: new URL(u(o.self || "/whats-new.atom"), site).href, page: pageUrl, author: o.author,
    });
    return new Response(body, { headers: { "Content-Type": "application/atom+xml; charset=utf-8" } });
  };
}
