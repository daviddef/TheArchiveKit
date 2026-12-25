// lib/lookedfor.js (a looked.json and a person -> the input of PersonLooked), tested without a build.
//   node kit/tools/lookedfor_logic.mjs
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
const L = await import(pathToFileURL(path.join(here, "..", "lib", "lookedfor.js")).href);

let n = 0, bad = 0;
const eq = (label, got, want) => { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`  FAIL  ${label}\n        got  ${JSON.stringify(got)}\n        want ${JSON.stringify(want)}`); } };

const looked = {
  surnameKey: { fox: "fox", foks: "fox", wolf: "wolf" }, labels: { fox: "Fox", wolf: "Wolf" },
  places: { aville: { name: "Aville", volumes: [{ id: "v1", t: "Births", u: "u", f: 1800, to: 1850 }], catalogued: 0, held: null }, bton: { name: "Bton", volumes: [], held: { books: "x" } }, cton: { name: "Cton", volumes: [] } },
  rows: [
    { id: 1, src: "A", surnames: ["fox"], places: ["aville"], outcome: "yield", volumes: ["v1"] },
    { id: 2, src: "B", surnames: ["fox", "wolf"], places: ["aville"], outcome: "nothing", nil: { fox: ["covered"], wolf: ["missed", "Wolfe"] } },
    { id: 3, src: "C", surnames: ["wolf"], places: ["aville"], outcome: "yield" },
    { id: 4, src: "D", placeOnly: true, surnames: [], places: ["bton"], outcome: "pending" },
  ],
};
const { lookedFor, personPlaceKeys } = L.makeLookedFor(looked);

/* the surname keys come from the catalogue's key, a spelling variant reaches the same rows */
eq("a spelling variant reaches the family's rows", lookedFor({ surname: "Foks", bornPlace: "Aville" }).rows.map((r) => r.id), [1, 2]);
eq("a surname no row names, at a place with no books held, gets no section", lookedFor({ surname: "Zed", bornPlace: "Aville" }), null);
/* no place the archive has -> null */
eq("a person at no known place gets no section", lookedFor({ surname: "Fox", bornPlace: "Nowhere" }), null);
/* a place held (books) shows even when no row matched; a place with nothing and no match does not */
eq("a held place with no matching row still shows", lookedFor({ surname: "Zed", bornPlace: "Bton" }).places.map((p) => p.key), ["bton"]);
eq("an unheld place with no matching row is dropped", lookedFor({ surname: "Zed", bornPlace: "Cton" }), null);
/* the worst verdict among the person's keys */
eq("the worst nil verdict wins", lookedFor({ surname: "Fox", family: "Wolf", bornPlace: "Aville" }).rows.find((r) => r.id === 2).nil, { status: "missed", missed: ["Wolfe"] });
eq("one key covered stays covered", lookedFor({ surname: "Fox", bornPlace: "Aville" }).rows.find((r) => r.id === 2).nil, { status: "covered", missed: [] });
/* a row wanted at a place is shown to anyone at the place and never as a search */
eq("a placeOnly row reaches anyone at its place", lookedFor({ surname: "Zed", bornPlace: "Bton" }).rows.map((r) => [r.id, r.placeOnly]), [[4, true]]);
/* places come from every field the default reads */
eq("place keys read birth, baptism, death, burial, event and marriage places", personPlaceKeys({ bornPlace: "Aville", burial: "Bton, Country", events: [{ place: "Cton 12" }], rel: { spouses: [{ marriedPlace: "Aville" }] } }), ["aville", "bton", "cton"]);
/* the accessors are replaceable */
const own = L.makeLookedFor(looked, { surnames: (p) => [p.nm], places: (p) => p.where, years: (p) => p.lived });
eq("own accessors", own.lookedFor({ nm: "Fox", where: ["Aville"], lived: [1801, 1850] }).span, [1801, 1850]);
/* years: the first year of a GEDCOM phrase, a living-length default when there is no death year */
eq("default years", lookedFor({ surname: "Fox", bornPlace: "Aville", born: "ABT 1801", died: "3 MAR 1850" }).span, [1801, 1850]);
eq("no death year assumes eighty", lookedFor({ surname: "Fox", bornPlace: "Aville", byear: 1900 }).span, [1900, 1980]);
eq("no birth year, no span", lookedFor({ surname: "Fox", bornPlace: "Aville" }).span, null);
eq("fold ignores accents, case and hyphens", L.fold("Šenj-Vodice"), "senjvodice");

console.log(bad ? `lookedfor_logic: ${bad} of ${n} FAILED` : `lookedfor_logic: ok (${n} checks)`);
process.exit(bad ? 1 : 0);
