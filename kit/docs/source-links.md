# Source links

`kit/tools/sourcelink.py` links the sources a built page names: a record number in a heading, "Births 1851 act 8" under a correction, a
newspaper's title above a notice. It reads the finished HTML, so no page has to be edited.

## Run it

After the build, and after `autolink.py`:

```
python3 kit/tools/sourcelink.py --dist dist --root ..
```

`--check` changes nothing. `--report FILE` lists, page by page, what was linked and what had no address; keep that file private.
`--base /path/` if the site is not served from the root. A second run changes nothing. Self-test: `python3 kit/tools/sourcelink_selftest.py`.

The same run also reaches the **older days of `/whats-new/`**: the rows that are not in the page but in `whats-new-older/<day>.json` (What's new v3). It reads each file the page lists in its `#wn-data` block (and any `whats-new*older*/*.json` that no page lists), links the file's `html` by the same rules, and writes the file back, compact, only when a link was added; the summary line counts them («and 3 older-day files»). Without this a source name was a link on the page and plain text once its day moved into a file. No archive needs a change beyond re-pinning the Kit (`kit/docs/whats-new.md`, "Follow-ups").

## Where an address comes from

Nowhere else than these four. Nothing is guessed or assembled from a pattern the source does not publish.

1. An identifier with a public resolver: a FamilySearch or Antenati ark, a FamilySearch film number, a Trove id, a Queensland State
   Archives item number, an address already printed as text.
2. `site/src/data/records.json`: a row's `key` (or list of keys). A key needs five characters and either a digit or three words.
3. `site/src/data/source-links.json`, below.
4. Otherwise the citation stays plain text and the report lists it.

## What a link says it is

| grade | shown as | leads to |
|---|---|---|
| `record` | ↗ | the record or article itself |
| `register` | register ↗ | the volume or film, not the page |
| `collection` | collection ↗ | the set it belongs to |
| `search` | search ↗, dashed | a search form: the reader still has to look |
| `own` | | a page of this archive |
| `link` | | an address that was printed on the page |

Only `record`, `register` and `own` carry `data-cite`, so only they count for the linking standard. A search page never counts.

## What is never linked

A records row flagged `living` or `hold` (by its key, id, address or any identifier in the address); text already inside a link; `<h1>`,
navigation, buttons, code, and anything inside `data-no-sourcelink` or `data-cite-exempt`; a second mention of the same address in one
paragraph. A printed address is left as text when it is signed for a limited time (it stops working) or is cut off inside a bracket.

## `source-links.json`

```json
{
  "tables": { "act": { "Place|Births|1851|8": "https://…" }, "vol": { "Place|Births|1851": ["https://…"] } },
  "patterns": [
    { "re": "(?:(?P<c>Place),\\s+)?(?P<k>Births)\\s+(?P<y>\\d{4})(?:,?\\s+act\\s+(?P<a>\\d+))?",
      "carry": { "c": "\\b(Place)\\b" },
      "alias": { "k": { "Born": "Births" } },
      "lookup": [ { "table": "act", "key": "{c}|{k}|{y}|{a}", "grade": "record" },
                  { "table": "vol", "key": "{c}|{k}|{y}", "grade": "register" } ] }
  ],
  "waypoints": [ "site/src/data/searched.json", "site/src/data/*.json" ],
  "names": [ { "name": "Morning Post", "also": [], "url": "https://…", "grade": "search", "title": "What the reader will find" },
             { "name": "A Register", "url": "" } ]
}
```

- `lookup` entries are tried in order; the first hit wins. A key with an empty part is skipped. A list with two or more addresses is
  ambiguous and gives no link. `url` may wrap the table's value: `"https://example.org/ark/{0}"`.
- `carry` fills a missing group from the nearest earlier mention in the same passage, never from another one. As
  `{"re": "…", "stop": "…"}` it gives up when `stop` finds a different name between that mention and the citation. `need` lists groups
  that must be filled for the pattern to link at all ("item 12345" only where the passage names the archive it belongs to).
- A table may be one the archive already holds, so there is no second copy: `{"file": "site/src/data/records.json", "at": "vol"}`, or a
  tab-separated file: `{"file": "data/x.tsv", "key": "Place|{kind}|{year}", "value": "{ark}"}`. Paths are from the archive's root.
- A `title` may name groups: `"Antenati: {c}, {k} {y}"`.
- `waypoints` lists data files to read for FamilySearch addresses that carry `wc=<volume id>`. A volume id printed on a page is then
  linked, as a `register`, to an address the archive already holds for that volume; files listed first are preferred. An image the data
  puts under two volumes is used for neither.
- A name with an empty `url` records that no address is held. It is reported, never linked.
- A title preceded by another capitalised word is taken to be a different title ("Sydney Morning Herald" is not the "Morning Herald").
- Apostrophes match either way, straight or curly.

## Wrong links

A wrong link is worse than none. Check a sample of each grade before publishing; make the pattern narrower or remove the table row.
