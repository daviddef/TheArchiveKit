// The word-by-word search match (24 Dec 2026): both search components carry the same two helper functions, and the same rule.
// «Ivan 1951» must find a row that reads «ivan defranceski senj → harare … 1951 2026»; a phrase still wins; one word has no fallback.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));
const grab = (f) => {
  const s = readFileSync(join(here, "..", "components", f), "utf8");
  const a = s.match(/function words\(f\)[^\n]*\n/), b = s.match(/function inAll\(hay, ws\)[^\n]*\n/);
  if (!a || !b) throw new Error(f + ": words()/inAll() not found");
  return a[0] + b[0];
};
const pop = grab("SearchPop.astro"), full = grab("Search.astro");
let bad = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { bad++; console.error("FAIL", name, JSON.stringify(got), "!=", JSON.stringify(want)); } };
eq("both components carry the same helper text", pop, full);
const { words, inAll } = new Function(pop + "; return { words, inAll };")();
const fold = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const hit = (hay, v) => { const folded = fold(v), ws = words(folded); return hay.indexOf(v.toLowerCase()) > -1 || hay.indexOf(folded) > -1 || (ws.length > 1 && inAll(hay, ws)); };
const row = "ivan defranceski senj → harare → johannesburg → brisbane 1951 2026 generation 7 of the direct line";
eq("name + birth year, apart in the row", hit(row, "Ivan 1951"), true);
eq("any order", hit(row, "1951 ivan"), true);
eq("a phrase still matches", hit(row, "ivan defranceski"), true);
eq("a word that is not there still fails", hit(row, "Ivan 1952"), false);
eq("one word is a plain substring, no fallback", hit(row, "zzz"), false);
eq("one-character words are ignored", words("ivan s 1951"), ["ivan", "1951"]);
eq("accents fold before the split", words(fold("Gračišće 1841")), ["gracisce", "1841"]);
eq("a one-word query has no word list to fall back on", words("ivan").length > 1, false);
if (bad) { console.error(bad + " search-match checks failed"); process.exit(1); }
console.log("searchmatch_logic: ok");
