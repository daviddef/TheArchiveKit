# Snapshots: the record pages behind the readings

29 November 2026. David: "we need to be consistent across archives." Until then one archive of eight kept a page showing
the register page behind each reading. Every archive now has `/snapshots/`, drawn by the kit, listed in the Research menu
under **Sources & method** with the label **Snapshots**. The page's own title may stay the archive's voice
(default: "The Pages Themselves").

## What counts as a snapshot

A picture of a **record page, or of one entry on it**, that a statement on the site rests on: a register act, a civil
certificate, a printed list, an index leaf, a headstone. Not a portrait, not a family photograph, not a map.

- **Nothing about a living person.** No document that names one, whatever its age. The builder refuses a row that supports
  a person the archive marks as living; the person reading the page is still responsible for what is on the image.
- **Only images the archive may publish.** A reduced crop of a page that was read (about 800 px wide, about 200 KB). Never
  a copy from the private shared scan cache (`Family Projects/_scans/`), and never a whole volume.
- **Say what was actually seen** in `says`, and where it is in `film` and `where`.

## Adding one, when a page is read

1. Save the crop in `site/public/snaps/` (an entry crop, the whole page, or both).
2. Add a row to `sources/snapshots.psv`:

       id|entry|page|title|film|where|view|says|slugs|captured|note

   | field | what it is |
   |---|---|
   | `id` | unique, kebab-case; it is the anchor `/snapshots/#id` |
   | `entry`, `page` | file names in `site/public/snaps/`, or paths under `site/public/` (holding a `/`); at least one |
   | `title` | what the find is, in one line |
   | `film` | the book or holding; rows are grouped by it, so write it the same way each time |
   | `where` | image number, page, entry |
   | `view` | https link to the original in a viewer; blank only where there is none |
   | `says` | what the page says (light markdown) |
   | `slugs` | comma list of the people it supports (may be blank) |
   | `captured` | the day it was saved (may be blank) |
   | `note` | a working note's path in the repository (may be blank) |

3. `python3 site/node_modules/@daviddef/archive-kit/kit/tools/snapshots.py --root .` and commit the JSON.

## Wiring an archive

`sources/snapshots.config.json` (optional; these are the defaults):

```json
{
  "imageDir": "snaps",
  "people": [{ "file": "site/src/data/people.json", "slug": "slug", "name": "name",
               "route": "/people/{slug}/", "living": ["living"] }],
  "extra": [],
  "require": [],
  "repo": ""
}
```

- `people`: where the slugs come from, and which keys mean living. List every file that marks living people.
  A list may add `"via": {"key": "ahn", "file": "…", "route": "/people/{slug}/"}`: a row whose `key` matches a row in
  that other file is sent to that person's page instead (a reading about somebody who has their own page).
- `require`: fields this archive insists on beyond the usual ones, e.g. `["view", "captured"]`.
- `extra`: JSON files of rows (same field names; `slugs` a list) made by the archive's own adapter from picture data it
  already keeps, so a gallery that exists is not typed out a second time. The adapter picks record images only.

`site/src/pages/snapshots.astro`:

```astro
---
import Base from "../layouts/Base.astro";
import Snapshots from "@daviddef/archive-kit/components/Snapshots.astro";
import { u } from "../lib/url.js";
import S from "../data/snapshots.json";
---
<Base title="The Pages Themselves" noautolink={true} dek="The record pages behind this archive's readings.">
  <Snapshots rows={S.rows} u={u} credit="…who holds the originals…" links={[["/sources/", "Sources"], ["/searched/", "What has been read"]]} />
</Base>
```

Then: the menu (`lib/research-menu.js`, Sources & method, `{ href: "/snapshots/", label: "Snapshots", asks: "What does the
page behind a reading look like?" }`), the same entry in `site/menu-canon.json`'s `core`, and in `package.json`:

    "check:snapshots": "python3 node_modules/@daviddef/archive-kit/kit/tools/snapshots.py --root .. --check"

An archive with nothing to show still has the page; it says so.

On a person's page, the same figure:

```astro
import Snapshot from "@daviddef/archive-kit/components/Snapshot.astro";
{(S.bySlug[slug] || []).map((id) => <Snapshot s={S.rows.find((r) => r.id === id)} u={u} compact />)}
```

## Gate

`python3 kit/tools/snapshots.py --selftest` shows every refusal firing, on invented people.
