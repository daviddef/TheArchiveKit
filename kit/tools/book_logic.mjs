// node kit/tools/book_logic.mjs : the book's order and placement, held to the shared cases (kit/data/book-cases.json)
import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
import * as B from "../lib/book.js";
const here = path.dirname(fileURLToPath(import.meta.url));
const FIX = JSON.parse(fs.readFileSync(path.join(here, "..", "data", "book-cases.json"), "utf8"));
let bad = 0, n = 0;
const eq = (label, got, want) => { n++; const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.log("  FAIL  " + label + "\n         got  " + JSON.stringify(got) + "\n         want " + JSON.stringify(want)); } else console.log("  ok    " + label); };
const summarise = (r, want) => {
  if (want.nowhere) return { nowhere: r === null };
  if (want.outside) return { outside: !!(r && r.outside) };
  if (!r || r.outside) return { got: r };
  const o = { kind: r.entry.kind, n: r.n };
  for (const k of Object.keys(want)) {
    if (k === "kind" || k === "n") continue;
    if (k === "prev") o.prev = r.prev ? r.prev.path : null;
    else if (k === "next") o.next = r.next ? r.next.path : null;
    else if (k === "part") o.part = r.part ? r.part.id : null;
    else if (k === "inherited") o.inherited = r.inherited;
    else if (k === "via") o.via = r.via;
    else if (k === "ref") o.ref = r.entry.ref;
  }
  return o;
};
const runAll = (lib) => FIX.cases.map((c) => [c, summarise(lib.locate(FIX.book, c.path), c.want)]);
eq("the fixture book has the expected number of entries", B.flatten(FIX.book).length, FIX.total);
for (const [c, got] of runAll(B)) eq(c.id, got, c.want);
// planted faults: a copy of book.js with one rule broken must fail the shared cases
const src = fs.readFileSync(path.join(here, "..", "lib", "book.js"), "utf8");
const faults = [
  ["Previous/Next ignore the opener", "out.push({ path: openerPath(part), title: part.title, blurb: part.intro || \"\", kind: \"opener\", part: i, group: \"\", ref: num });", "", "opener-follows-front"],
  ["a path is not normalised", "if (!s.endsWith(\"/\") && !/\\.[a-z0-9]+$/i.test(s)) s += \"/\";", "", "data-without-slash-is-normalised"],
  ["inheritance matches the index itself", "if (p.startsWith(pre) && p !== pre) {", "if (p.startsWith(pre)) {", "an-index-itself-is-not-inherited"],
  ["an outside page is not outside", "if ((book.outside || []).map(norm).includes(p)) return { outside: true };", "", "outside-page"],
  ["outside is read after inherit", "  if ((book.outside || []).map(norm).includes(p)) return { outside: true };\n", "", "outside-beats-inherit",
    ["  return null;\n}\n\n/* Every page", "  if ((book.outside || []).map(norm).includes(p)) return { outside: true };\n  return null;\n}\n\n/* Every page"]],
  ["a chapter's reference ignores its part", "ref: `${num}.${k + 1}` });\n    });", "ref: `${k + 1}` });\n    });", "a-chapter-links-both-ways"],
  ["an inherited page gets a next link", "prev: null, next: null, part: partOf(e), inherited: true", "prev: null, next: entries[j + 1] || null, part: partOf(e), inherited: true", "who-page-inherits-another-chapter"],
];
const os = await import("os"), pu = await import("url");
for (const [label, from, to, must, extra] of faults) {
  if (!src.includes(from)) { n++; bad++; console.log("  FAIL  planted fault '" + label + "' could not be planted (the code changed)"); continue; }
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "book-fault-")); const f = path.join(d, "book.mjs");
  let broken = src.replace(from, to); if (extra) { if (!broken.includes(extra[0])) { n++; bad++; console.log("  FAIL  planted fault '" + label + "' could not be planted (the code changed)"); continue; } broken = broken.replace(extra[0], extra[1]); }
  fs.writeFileSync(f, broken);
  const M = await import(pu.pathToFileURL(f).href);
  const failed = runAll(M).filter(([c, got]) => JSON.stringify(got) !== JSON.stringify(c.want)).map(([c]) => c.id);
  n++; if (failed.includes(must)) console.log("  ok    planted fault '" + label + "' is caught (" + must + ")"); else { bad++; console.log("  FAIL  planted fault '" + label + "' was NOT caught"); }
  fs.rmSync(d, { recursive: true, force: true });
}
{
  /* the head's entry wraps whole (28 December 2026): its number and title are one unit, so a line that just fits in the web font and not in the size-adjusted fallback (capitals are ~3% wider there) does not send the number sideways when the font arrives */
  const head = fs.readFileSync(path.join(here, "..", "components", "BookHead.astro"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const r = (head.match(/\.bk-pos a\s*\{([^}]*)\}/) || [, ""])[1];
  n++; if (/display:\s*inline-block/.test(r) && /max-width:\s*100%/.test(r)) console.log("  ok    the head's entry (number and title) is one inline-block, held inside the line"); else { bad++; console.log("  FAIL  the head's entry must be an inline-block with max-width:100% (.bk-pos a)"); }
  /* on a phone the head is one line in every font (30 December 2026): the row does not wrap, the controls keep their room, the words are cut with an ellipsis */
  const phone = (head.match(/@media \(max-width:\s*640px\)\s*\{([\s\S]*?)\n  \}/) || [, ""])[1];
  const rule = (sel) => (phone.match(new RegExp(sel.replace(/[.*+?^${}()|[\]\\>]/g, "\\$&") + "\\s*\\{([^}]*)\\}")) || [, ""])[1];
  const t = (label, v) => { n++; if (v) console.log("  ok    " + label); else { bad++; console.log("  FAIL  " + label); } };
  t("below 641px the head's row does not wrap (!important: an archive's own .bk-row rules are more specific than a scoped one)", /flex-wrap:\s*nowrap\s*!important/.test(rule(".bk-head .bk-row")));
  t("below 641px the words (.bk-where) give way: they take the room left, may shrink to nothing, and do not wrap", /flex:\s*1 1 0/.test(rule(".bk-head .bk-where")) && /min-width:\s*0/.test(rule(".bk-head .bk-where")) && /white-space:\s*nowrap/.test(rule(".bk-head .bk-where")) && /overflow:\s*hidden/.test(rule(".bk-head .bk-where")));
  t("below 641px the part's label and the entry are each cut with an ellipsis, the label shrinking faster than the entry", /text-overflow:\s*ellipsis/.test(rule(".bk-head .bk-where > :first-child")) && /flex:\s*0 8 auto/.test(rule(".bk-head .bk-where > :first-child")) && /text-overflow:\s*ellipsis/.test(rule(".bk-head .bk-pos")) && /flex:\s*0 \.5 auto/.test(rule(".bk-head .bk-pos")));
  t("below 641px the controls (Prev, Next, Contents) never shrink or wrap, and nothing sets their size", /flex:\s*none/.test(rule(".bk-head .bk-nav")) && !/(font-size|padding|width|height)/.test(rule(".bk-head .bk-nav")));
}
console.log(bad ? "\n" + bad + " of " + n + " FAILED" : "\n  ok    " + n + " checks: the order of the book and where each page sits");
process.exit(bad ? 1 : 0);
