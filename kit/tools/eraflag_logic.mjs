// Which flag goes over a place in a year (kit/lib/personstory.js eraFlag).
// A fixture, so it runs in the kit without any archive's data. Run: node kit/tools/eraflag_logic.mjs
import { eraFlag } from "../lib/personstory.js";
const E = (from, to, polity) => ({ from, to, dates: from + " – " + to, polity, vb: "0 0 3 2", svg: "<rect/>", pills: [], why: "", rep: "", caption: "" });
const eras = {
  "austria-flags--era-1867": E(1867, 1918, "Austria-Hungary (Cisleithania)"),
  "italy-flags--era-1861": E(1861, 1922, "Kingdom of Italy"),
  "italy-flags--era-1922": E(1922, 1943, "Kingdom of Italy under Fascism"),
  "germany-flags--era-1933": E(1933, 1945, "Nazi Germany"),
  "serbia-flags--era-1944": E(1944, 1991, "Yugoslavia (filed under Serbia)"),
  "croatia-flags--era-1868": E(1868, 1918, "Kingdom of Croatia-Slavonia-Dalmatia"),
  "croatia-flags--era-1947": E(1947, 1990, "Socialist Republic of Croatia"),
  "croatia-flags--era-1991": E(1991, 2999, "Republic of Croatia"),
  "wales-flags--era-1959": E(1959, 2999, "Wales"),
  "zimbabwe-flags--era-1923": E(1923, 1965, "Southern Rhodesia (self-governing colony)"),
};
const fid = ["austria-flags--era-1867", "italy-flags--era-1861", "italy-flags--era-1922", "germany-flags--era-1933", "serbia-flags--era-1944", "croatia-flags--era-1991", "croatia-flags--era-1868", "croatia-flags--era-1947", "wales-flags--era-1959"];
const slice = { fid, flags: fid.map(() => ["0 0 3 2", "<rect/>"]), places: [
  { n: "Medulin", cn: "Croatia", reg: "istria-south", fl: [[1867, 0], [1918, 1], [1922, 2], [1943, 3], [1945, 4], [1991, 5]] },
  { n: "Senj", cn: "Croatia", reg: "vojna-krajina", fl: [[1868, 6], [1918, 4], [1945, 4], [1991, 5]] },
  { n: "Bare", cn: "Croatia" },
  { n: "Harare", cn: "Zimbabwe", reg: "mashonaland", fl: [[1959, 8]] },
] };
let fails = 0;
const t = (name, year, want) => { const f = eraFlag(slice, eras, name, year); const got = f ? f.polity : null; if (got !== want) { fails++; console.log(`FAIL ${name} ${year}: wanted ${want}, got ${got}`); } };
t("Medulin", 1885, "Austria-Hungary (Cisleithania)");   // the case that was Croatia-Slavonia-Dalmatia
t("Medulin", 1930, "Kingdom of Italy under Fascism");
t("Medulin", 1943, "Nazi Germany");
t("Medulin", 1965, "Socialist Republic of Croatia");    // Yugoslav flag filed under Serbia: the country's own era stands
t("Medulin", 2010, "Republic of Croatia");
t("Senj", 1885, "Kingdom of Croatia-Slavonia-Dalmatia"); // Senj really was in Croatia-Slavonia then
t("Senj", 1951, "Socialist Republic of Croatia");
t("Bare", 1885, "Kingdom of Croatia-Slavonia-Dalmatia"); // no timeline: the country's era, as before
t("Harare", 1960, "Southern Rhodesia (self-governing colony)"); // a colony filed under Wales: not a region we trust a timeline for
t("Medulin", 1750, null);   // before 1797 the timelines are not trusted; the country page has nothing for it
t("Nowhere", 1885, null);
t("Medulin", 0, null);
if (fails) { console.log(fails + " eraflag case(s) failed"); process.exit(1); }
console.log("eraflag_logic: ok (12 cases)");
