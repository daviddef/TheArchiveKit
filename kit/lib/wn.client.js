/* THE PAGE SCRIPT of /whats-new/ (inlined by WhatsNew.astro, as lib/receipts.client.js is; moved here from the component on 28 December 2026 so node can hold it).
   Plain ES5 on purpose: it is inlined as written. It reads one JSON block, #wn-data, which the component writes at build time:
     v  a short version of the data (the older-days files are asked for with ?v=<v>, so a new deploy never reads an old file)
     w  1 when the days were drawn «wired» (with the Atlas lines); a file of older days that disagrees is refused
     t  the table of EVERY day, newest first: [dayNumber, searches, corrections, found, nil, partial, blocked, walkedWaypoints?, pageRangesByWaypoint?]
        (so the period buttons, the chips and the counts stay true for the whole log although most days may not be in the page)
     W  the waypoint names the table's indexes point to
     c  the older-days files, newest first: [key, newestDay, oldestDay, rows]; b their folder; o the oldest day number drawn in the page; []/absent = everything is in the page
     p  [[href, name], ...] the people this log has found rows for (capped), pn how many in all
     n  1 = show «new since your last visit»
   WHAT IT DOES, in order: period buttons, outcome chips, word box and the Source / Place / Tag filters (AND); loads the older days when a view needs them (a button,
   «Show earlier days»; on a mouse-and-keyboard device also when the button scrolls into view; never by itself on a phone); the people strip; the «in this period»
   pages line; the calendar's jumps; «new since your last visit» (localStorage only, every access in try/catch); the toolbar's geometry; a link to a day.
   Everything that can fail (no JSON, no fetch, no localStorage) leaves the page as the server drew it. */
(function () {
  var NS = {};
  /* ---- pure helpers: held to lib/wn.js by kit/tools/wn_logic.mjs ---- */
  function mergeRanges(rs) {
    var a = rs.map(function (r) { return [r[0], r[1]]; }).sort(function (x, y) { return x[0] - y[0] || x[1] - y[1]; }), out = [];
    for (var i = 0; i < a.length; i++) { var l = out[out.length - 1]; if (l && a[i][0] <= l[1]) { if (a[i][1] > l[1]) l[1] = a[i][1]; } else out.push(a[i]); }
    return out;
  }
  function unionLength(rs) { var n = 0, m = mergeRanges(rs); for (var i = 0; i < m.length; i++) n += m[i][1] - m[i][0] + 1; return n; }
  function pagesFromTable(rows) {
    var walked = {}, by = {}, books = 0, images = 0, i, k;
    for (i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r[7]) for (k = 0; k < r[7].length; k++) walked[r[7][k]] = 1;
      if (r[8]) for (k in r[8]) if (Object.prototype.hasOwnProperty.call(r[8], k)) by[k] = (by[k] || []).concat(r[8][k]);
    }
    for (k in walked) books++;
    for (k in by) images += unionLength(by[k]);
    return { books: books, images: images };
  }
  function nf(n) { return n.toLocaleString("en-GB"); }
  function plural(n, one, many) { return nf(n) + " " + (n === 1 ? one : many); }
  function pagesLine(p) {
    var bits = [];
    if (p.books) bits.push(plural(p.books, "book walked", "books walked"));
    if (p.images) bits.push(plural(p.images, "image read", "images read"));
    return bits.join(", ");
  }
  function newSince(state, table) {
    var count = 0, firstDay = 0, byDay = {};
    if (!state || !table.length) return { count: 0, firstDay: 0, byDay: byDay };
    for (var i = 0; i < table.length; i++) {
      var r = table[i], day = r[0], held = r[1] + r[2];
      var k = day > state.d ? held : day === state.d ? Math.max(0, held - state.n) : 0;
      if (k) { byDay[day] = k; count += k; if (!firstDay || day > firstDay) firstDay = day; }
    }
    return { count: count, firstDay: firstDay, byDay: byDay };
  }
  NS.pure = { mergeRanges: mergeRanges, unionLength: unionLength, pagesFromTable: pagesFromTable, pagesLine: pagesLine, newSince: newSince, plural: plural };
  if (typeof __WN_EXPORT === "object" && __WN_EXPORT) __WN_EXPORT.pure = NS.pure;

  var dataEl = document.getElementById("wn-data");
  if (!dataEl) return;
  var data = {};
  try { data = JSON.parse(dataEl.textContent) || {}; } catch (e) { data = {}; }
  var table = data.t || [], chunks = data.c || [], plan = chunks.length > 0;
  var type = "all", outcome = "", per = 0, kept = 0, searching = false, fx = { source: "", place: "", tag: "" };
  var q = document.getElementById("wn-q"), out = document.getElementById("wn-count"), older = document.getElementById("wn-older2"), list = document.getElementById("wn-list");
  function qsa(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  var items = [], days = [], chips = qsa(".wn-chip");
  var box = document.getElementById("wn-periods"), pers = qsa(".wn-per", box), total = document.getElementById("wn-total"), span = document.getElementById("wn-span");
  var olderOpen = false;
  /* the toolbar sticks under the site header, so it needs the header's real height (0 where the header scrolls away), and a link to a day needs both to stop below them */
  var hdr = document.querySelector("header.site") || document.querySelector("body>header"), tb = document.querySelector(".wn-tally"), rootEl = document.documentElement;
  function geo() {
    var cs = hdr && getComputedStyle(hdr), top = cs && (cs.position === "sticky" || cs.position === "fixed") ? Math.round(hdr.getBoundingClientRect().height) : 0;
    rootEl.style.setProperty("--wn-top", top + "px");
    if (tb) { var h = Math.round(tb.getBoundingClientRect().height) + "px"; rootEl.style.setProperty("--wn-bar", h); rootEl.style.setProperty("--wn-tally-h", h); }
  }
  window.addEventListener("resize", geo);
  if (typeof ResizeObserver === "function") { var ro = new ResizeObserver(geo); if (hdr) ro.observe(hdr); if (tb) ro.observe(tb); }
  /* THE WORD BOX'S PLACEHOLDER: «Filter: Alpha, Beta, Gamma» (the archive's example words) when it fits the box, else «Filter». On a 375px phone the box shares the first line
     with the period buttons and the Filters button and is 37 to 83px wide, and the long text read «Filter: F». The text is measured with the box's own font (a canvas), so a
     wider phone or a tablet keeps the words and nothing is guessed from a screen width. */
  if (q && document.createElement) {
    var phFull = q.getAttribute("placeholder") || "", phCv = document.createElement("canvas"), phCx = phCv.getContext && phCv.getContext("2d");
    var phFit = function () {
      if (!phFull || !phCx || !q.clientWidth) return;
      var cs = getComputedStyle(q);
      phCx.font = cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      var room = q.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0), want = phCx.measureText(phFull).width <= room ? phFull : "Filter";
      if (q.getAttribute("placeholder") !== want) q.setAttribute("placeholder", want);
    };
    phFit();
    window.addEventListener("resize", phFit);
    if (typeof ResizeObserver === "function") new ResizeObserver(phFit).observe(q);       /* the box changes width when the period buttons are shown, with no resize of the window */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(phFit);
  }
  /* a day is counted from the reader's own date: «the last 7 days» is today and the six before it, however long ago the page was built */
  var now = new Date(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5;
  function dayNumOf(iso) { return Date.parse(iso + "T00:00:00Z") / 864e5; }
  function dayOf(el) { return dayNumOf(el.closest(".wn-day").getAttribute("data-date")); }
  function within(el, n) { return !n || dayOf(el) > today - n; }
  function collect() { items = qsa(".wn-item"); days = qsa(".wn-day"); }
  collect();
  function some(n) { for (var i = 0; i < table.length; i++) if (table[i][0] > today - n) return true; return false; }
  function fmtDay(n, withYear) { return new Date(n * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: withYear ? "numeric" : undefined, timeZone: "UTC" }); }
  function inPer(r) { return !per || r[0] > today - per; }

  /* ---- the figures of the chosen period, from the table of every day: a search is a row, a correction is a card ---- */
  var allRows = 0; table.forEach(function (r) { allRows += r[1]; });
  var cnt = { rowsBase: allRows, cards: 0 };
  function count() {
    var c = { research: 0, corrected: 0, found: 0, nil: 0, partial: 0, blocked: 0 }, cards = 0, rowsBase = 0, sel = [];
    table.forEach(function (r) {
      if (!inPer(r)) return;
      sel.push(r); c.research += r[1]; c.corrected += r[2]; c.found += r[3]; c.nil += r[4]; c.partial += r[5]; c.blocked += r[6]; rowsBase += r[1]; cards += r[2] + (r[1] ? 1 : 0);
    });
    cnt.rowsBase = rowsBase; cnt.cards = cards; cnt.sel = sel;
    var all = c.research + c.corrected;
    total.textContent = nf(all);
    span.textContent = (all === 1 ? "entry" : "entries") + (per ? " in the last " + per + " days" : " in all");
    chips.forEach(function (b) {
      var k = b.getAttribute("data-k"); if (k === "all") return;
      var n = c[k.replace("o:", "")] || 0, t = b.lastChild;
      t.textContent = t.textContent.replace(/[\d,]+/, nf(n));
      b.hidden = !n;
      if (!n && b.classList.contains("on")) { type = "all"; outcome = ""; chips.forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-k") === "all"); }); }
    });
    pers.forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-days") === per ? "true" : "false"); });
  }

  /* ---- the Source / Place / Tag filters ---- */
  function fxOn() { return !!(fx.source || fx.place || fx.tag); }
  function rowFx(r) {
    if (fx.source) { var g = r.closest(".wn-grp"), b = g && g.querySelector("summary b"); if (!b || b.textContent !== fx.source) return false; }
    if (fx.place) { var p = r.querySelector(".wn-rp"); if (!p || p.textContent !== fx.place) return false; }
    if (fx.tag) { if (("|" + (r.getAttribute("data-t") || "") + "|").indexOf("|" + fx.tag + "|") < 0) return false; }
    return true;
  }
  var fxPanel = document.getElementById("wn-fx"), fxBtn = document.getElementById("wn-fxb"), fxSel = qsa("select[data-f]", fxPanel || document);
  function fxLabel() {
    if (!fxBtn) return;
    var n = (fx.source ? 1 : 0) + (fx.place ? 1 : 0) + (fx.tag ? 1 : 0);
    fxBtn.querySelector(".wn-fxn").textContent = n ? " · " + n : "";
    fxBtn.classList.toggle("on", n > 0);
  }
  if (fxBtn && fxPanel) {
    fxBtn.addEventListener("click", function () { var open = fxPanel.hidden; fxPanel.hidden = !open; fxBtn.setAttribute("aria-expanded", open ? "true" : "false"); geo(); });
    fxSel.forEach(function (s) { s.addEventListener("change", function () { fx[s.getAttribute("data-f")] = s.value; fxLabel(); run(); }); });
    var clr = document.getElementById("wn-fxc");
    if (clr) clr.addEventListener("click", function () { fx = { source: "", place: "", tag: "" }; fxSel.forEach(function (s) { s.value = ""; }); fxLabel(); run(); });
  }

  /* ---- the older days: fetched when a view needs them ---- */
  var loaded = 0, loading = false, failed = false, oldestLoaded = data.o !== undefined ? data.o : (table.length ? table[table.length - 1][0] : 0), msg = "";
  var inflight = null;
  /* one file at a time: two callers (a calendar jump and a hash change, say) share the one request, and the second never draws the same days again */
  function loadNext() {
    if (inflight) return inflight;
    var c = chunks[loaded];
    if (!c || typeof fetch !== "function") return Promise.resolve(false);
    inflight = fetch((data.b || "") + c[0] + ".json?v=" + (data.v || ""), { credentials: "same-origin" })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) {
        if (!j || j.v !== 1 || j.w !== data.w || typeof j.html !== "string") throw 0;
        list.insertAdjacentHTML("beforeend", j.html);
        oldestLoaded = c[2]; loaded++; collect();
        try { document.dispatchEvent(new CustomEvent("wn:days", { detail: { root: list } })); } catch (e) { /* the Atlas lines of these days keep their build-time state */ }
        return true;
      })
      .catch(function () { return false; })
      .then(function (ok) { inflight = null; return ok; });
    return inflight;
  }
  /* load files until the page reaches back to day `need` (-Infinity = all of them), showing how far it is */
  function pump(need) {
    if (loading) return;
    loading = true; failed = false;
    (function step() {
      if (loaded >= chunks.length || oldestLoaded <= need) { loading = false; msg = ""; run(true); return; }
      msg = "Loading the earlier days" + (need === -Infinity ? " so that the filter covers the whole log" : "") + " (" + (loaded + 1) + " of " + chunks.length + ")…";
      out.textContent = msg; out.classList.add("wn-ldg");
      loadNext().then(function (ok) { if (!ok) { loading = false; failed = true; msg = ""; run(true); return; } run(true, true); step(); });
    })();
  }
  /* the oldest day this view must have in the page, or null when it needs nothing beyond what is drawn */
  function reach() {
    if (per) return today - per + 1;
    if (type !== "all" || ((q && q.value) || "").trim() || outcome || fxOn()) return -Infinity;
    return null;
  }
  var more = document.getElementById("wn-moreb"), moreBtn = more && more.querySelector("button"), moreTxt = more && more.querySelector(".wn-mt");
  function sentinel() {
    if (!more) return;
    var left = chunks.length - loaded, show = plan && left > 0 && per === 0 && !loading && reach() === null || (plan && left > 0 && failed);
    more.hidden = !show;
    if (!show) return;
    var n = 0; for (var i = 0; i < table.length; i++) if (table[i][0] < oldestLoaded) n++;
    var last = table.length ? table[table.length - 1][0] : 0;
    moreTxt.textContent = failed ? "The earlier days could not be loaded. " : plural(n, "earlier day", "earlier days") + " not shown, back to " + fmtDay(last, true) + ". ";
    moreBtn.textContent = failed ? "Try again" : "Show earlier days";
  }
  if (moreBtn) {
    moreBtn.addEventListener("click", function () { if (loading) return; loading = true; failed = false; more.setAttribute("aria-busy", "true"); loadNext().then(function (ok) { loading = false; failed = !ok; more.removeAttribute("aria-busy"); run(true); }); });
    /* on a device with a mouse and a keyboard the button also fires when it scrolls into view; on a phone it never does (the list under the reader's thumb would grow by itself) */
    try {
      if (typeof IntersectionObserver === "function" && window.matchMedia && matchMedia("(hover:hover) and (pointer:fine)").matches) {
        new IntersectionObserver(function (es) { if (es[0].isIntersecting && !more.hidden && !loading && !failed) moreBtn.click(); }, { rootMargin: "0px 0px 200px 0px" }).observe(more);
      }
    } catch (e) { /* the button stays */ }
  }

  /* ---- the people strip: the people the rows of the shown period were found for, once each, newest first ---- */
  var ppl = document.getElementById("wn-ppl"), PREVIEW = 6, PCAP = 60;
  function renderPeople() {
    if (!ppl) return;
    var list2 = [];
    if (per) {
      var seen = {};
      days.forEach(function (d) {
        if (!(dayNumOf(d.getAttribute("data-date")) > today - per)) return;
        qsa(".wn-for a.wn-pg", d).forEach(function (a) { var h = a.getAttribute("href"); if (!seen[h]) { seen[h] = 1; list2.push([h, a.textContent]); } });
      });
    } else list2 = (data.p || []).slice();
    var nAll = per ? list2.length : (data.pn || list2.length), open = ppl.open;
    while (ppl.firstChild) ppl.removeChild(ppl.firstChild);
    if (!list2.length) { ppl.hidden = true; return; }
    /* the same shape the page is built with: ONE fixed-height summary line, the links in a panel under it */
    var sm = document.createElement("summary"), lab = document.createElement("span"); lab.className = "wn-pl"; lab.textContent = per ? "People this period" : "People in the log"; sm.appendChild(lab);
    var cnum = document.createElement("b"); cnum.textContent = nf(nAll); sm.appendChild(cnum);
    var pv = document.createElement("span"); pv.className = "wn-pv"; pv.textContent = list2.slice(0, PREVIEW).map(function (p) { return p[1]; }).join(", "); sm.appendChild(pv);
    ppl.appendChild(sm);
    var pp = document.createElement("div"); pp.className = "wn-pp";
    list2.slice(0, PCAP).forEach(function (p) { var a = document.createElement("a"); a.className = "wn-pg"; a.href = p[0]; a.title = p[1]; a.textContent = p[1]; pp.appendChild(a); });
    if (nAll > PCAP) { var m = document.createElement("span"); m.className = "wn-pm"; m.textContent = "and " + nf(nAll - PCAP) + " more"; pp.appendChild(m); }
    ppl.appendChild(pp);
    ppl.open = open; ppl.hidden = false;
  }
  /* ---- «In this period: 3 books walked, 1,204 images read» ---- */
  var pgp = document.getElementById("wn-pgp");
  function renderPages() {
    if (!pgp) return;
    var t = pagesLine(pagesFromTable(cnt.sel || table));
    pgp.textContent = t ? (per ? "In this period: " : "In the whole log: ") + t : "";
    pgp.hidden = !t;
    var pga = document.getElementById("wn-pga"); if (pga) pga.hidden = !per;
  }

  /* ---- run(): count, filter what is drawn, say what is shown ---- */
  var staleEl = document.getElementById("wn-stale");
  function run(noPump, quiet) {
    count();
    var w = ((q && q.value) || "").trim().toLowerCase(), n = 0, rowsOn = 0, on, narrow = !!outcome || fxOn();
    items.forEach(function (li) {
      var inP = within(li, per);
      /* an outcome or a facet belongs to a row, so a card survives only while it still has one: a correction card has no rows and is hidden outright */
      var ok = inP && (type === "all" || li.getAttribute("data-type") === type) && (!w || li.getAttribute("data-q").indexOf(w) > -1);
      if (ok && narrow && li.getAttribute("data-type") !== "research") ok = false;
      li.hidden = !ok;
      if (ok) {
        var det = li.querySelector(".wn-rday");
        if (det) {
          var rows = qsa(".wn-row", det);
          rows.forEach(function (r) {
            var byWord = !w || r.getAttribute("data-q").indexOf(w) > -1;
            var byOut = !outcome || r.getAttribute("data-o") === outcome;
            var byFx = !fxOn() || rowFx(r);
            r.hidden = !(byWord && byOut && byFx); if (!r.hidden) rowsOn++;
          });
          if (narrow && !rows.some(function (r) { return !r.hidden; })) { li.hidden = true; return; }
          if (w || narrow) qsa("details", det).concat([det]).forEach(function (x) { x.open = true; });
          qsa(".wn-grp", det).forEach(function (g) { g.hidden = !g.querySelector(".wn-row:not([hidden])"); });
        } else if (narrow) { li.hidden = true; return; }
        n++;
      }
    });
    days.forEach(function (d) { d.hidden = !d.querySelector(".wn-item:not([hidden])"); });
    on = type !== "all" || w || narrow;
    if (older) {
      /* the older days (when they are in the page): gone when the period holds none of them, open when it or a filter reaches into them */
      older.hidden = !older.querySelector(".wn-day:not([hidden])");
      if (on || per) older.open = true; else older.open = olderOpen;
    }
    if (staleEl) {
      var some30 = some(30);
      staleEl.hidden = !(per === 0 && !some30 && table.length);
      if (!staleEl.hidden) staleEl.textContent = "Nothing was recorded in the last 30 days. This is the most recent work, up to " + fmtDay(table[0][0], true) + ".";
    }
    /* with an outcome chosen the honest figure is entries, not cards: the cards are only what holds them */
    out.classList.toggle("wn-ldg", !!(loading && msg)); /* wn-ldg keeps the loader's words on the meta line (see .wn-count.wn-ldg) */
    if (loading && msg) { /* the loader owns the line while it works */ }
    else if (!cnt.cards) {
      out.textContent = "";
      var base = per ? "Nothing recorded in the last " + per + " days." : "Nothing recorded yet.";
      out.appendChild(document.createTextNode(base + (per && table.length ? " The latest entry is " + fmtDay(table[0][0], true) + ". " : " ")));
      if (per && table.length) { var b = document.createElement("button"); b.type = "button"; b.className = "wn-link"; b.textContent = "Show everything"; b.addEventListener("click", function () { per = 0; kept = 0; run(); }); out.appendChild(b); }
    } else out.textContent = on ? (narrow ? rowsOn + " of " + cnt.rowsBase + " entries" : n + " of " + cnt.cards + " cards") : "";
    if (failed) out.textContent = (out.textContent ? out.textContent + " " : "") + "(The earlier days could not be loaded.)";
    sentinel(); renderPeople(); renderPages(); markNew();
    if (!noPump && plan) { var need = reach(); if (need !== null && oldestLoaded > need && loaded < chunks.length) pump(need); }
  }
  chips.forEach(function (b) {
    b.addEventListener("click", function () {
      var k = b.getAttribute("data-k");
      if (k.indexOf("o:") === 0) { outcome = k.slice(2); type = "research"; } else { outcome = ""; type = k; }
      chips.forEach(function (x) { x.classList.toggle("on", x === b); }); run();
    });
  });
  pers.forEach(function (b) { b.addEventListener("click", function () { per = +b.getAttribute("data-days"); kept = per; run(); }); });
  if (q) q.addEventListener("input", function () {
    var has = !!q.value.trim();
    if (has && !searching) { kept = per; per = 0; } else if (!has && searching) { per = kept; }
    searching = has; run();
  });

  /* ---- a link to a day (the calendar's squares, the ribbon's cards, a shared address): draw the day first when it is in a file ---- */
  function openDay(retried) {
    if (!location.hash || location.hash.indexOf("#d") !== 0) return;
    var id = location.hash.slice(1), t = document.getElementById(id);
    if (!t && plan && !retried) {
      var n = dayNumOf(id.slice(1).length === 7 ? id.slice(1) + "-01" : id.slice(1));
      if (n === n && n >= table[table.length - 1][0] && n < oldestLoaded) {
        loading = true; msg = "Loading the days back to " + fmtDay(n, true) + "…"; out.textContent = msg; out.classList.add("wn-ldg");
        (function step() { if (loaded >= chunks.length || oldestLoaded <= n) { loading = false; msg = ""; run(true); openDay(true); return; } loadNext().then(function (ok) { if (!ok) { loading = false; failed = true; msg = ""; run(true); return; } step(); }); })();
      }
      return;
    }
    if (!t || !t.classList.contains("wn-day")) return;
    var d = dayNumOf(t.getAttribute("data-date"));
    if (per && d <= today - per) { per = d > today - 30 ? 30 : 0; kept = per; run(); }
    var det = t.querySelector(".wn-rday"); if (det) det.open = true; var o = t.closest("#wn-older2"); if (o) { o.hidden = false; o.open = true; }
    /* a jump to a day tens of thousands of pixels down must not glide for seconds (the page has scroll-behavior:smooth): land at once */
    try { t.scrollIntoView({ block: "start", behavior: "instant" }); } catch (e) { t.scrollIntoView(); }
  }
  window.addEventListener("hashchange", function () { openDay(); });
  var cal = document.getElementById("wn-cal");
  if (cal) {
    /* the calendar's squares are plain links to the day's id; for a day that is still in a file the script draws it first, then goes there */
    cal.addEventListener("click", function (e) {
      var a = e.target.closest && e.target.closest("a.wn-c"); if (!a) return;
      var h = a.getAttribute("href"); if (!h || h.charAt(0) !== "#") return;
      if (document.getElementById(h.slice(1))) { if (location.hash === h) { e.preventDefault(); openDay(); } return; }
      e.preventDefault();
      var same = location.hash === h; location.hash = h;
      if (same) openDay();                                   // (an unchanged address fires no hashchange)
    });
    /* the calendar stays closed until asked: opening it on a wide screen after load pushed the days down 220px (a layout shift on every desktop visit) */
  }

  /* ---- NEW SINCE YOUR LAST VISIT (localStorage only; nothing leaves the page) ---- */
  var KEY = "wn-seen:" + location.pathname, nl = document.getElementById("wn-newline"), nlt = nl && nl.querySelector(".wn-nt");
  function read() { try { var s = localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
  function write(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* no storage: no marks, nothing else changes */ } }
  var seen = null, S = null;
  function initSeen() {
    if (!data.n || !nl || !table.length) return;
    S = { d: table[0][0], n: table[0][1] + table[0][2] };
    var saved = read(), t = now.getTime();
    if (!saved || !saved.b || !saved.c) { write({ b: S, c: S, at: t, bat: t }); return; }
    if (t - saved.at > 6 * 36e5) saved = { b: saved.c, c: S, at: t, bat: saved.at };          // a new visit: what the last visit saw is what is «seen»
    else saved = { b: saved.b, c: S, at: t, bat: saved.bat || saved.at };                       // the same visit: keep what was new
    write(saved); seen = saved;
  }
  var marked = false;
  function markNew() {
    if (!seen || !nl) return;
    var ns = newSince(seen.b, table);
    if (!ns.count) { nl.hidden = true; return; }
    var since = new Date(seen.bat || seen.at);
    nlt.textContent = plural(ns.count, "new entry", "new entries") + " since " + since.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: since.getFullYear() === now.getFullYear() ? undefined : "numeric" });
    nl.hidden = false;
    /* a mark on each entry of a day that is wholly new; a day that has only gained entries since gets its count on the day's header */
    days.forEach(function (d) {
      if (d.getAttribute("data-newdone")) return;
      var dn = dayNumOf(d.getAttribute("data-date")), k = ns.byDay[dn]; if (!k) return;
      d.setAttribute("data-newdone", "1");
      var held = qsa(".wn-row", d).length + qsa(".wn-item[data-type=corrected]", d).length;
      var h = d.querySelector(".wn-dh"), c = document.createElement("span"); c.className = "wn-nw"; c.textContent = k + " new"; if (h) h.insertBefore(c, h.querySelector(".wn-dc") || null);
      if (dn > seen.b.d) {
        qsa(".wn-rt", d).forEach(function (r) { var m = document.createElement("b"); m.className = "wn-nw"; m.textContent = "new"; r.insertBefore(m, r.firstChild); });
        qsa(".wn-item[data-type=corrected]", d).forEach(function (r) { var m = document.createElement("b"); m.className = "wn-nw"; m.textContent = "new"; r.insertBefore(m, r.firstChild); });
      }
      d.classList.add("wn-hasnew");
    });
    NS.firstNew = ns.firstDay;
  }
  if (nl) {
    var jump = nl.querySelector(".wn-nj"), mark = nl.querySelector(".wn-nm");
    if (jump) jump.addEventListener("click", function () {
      var id = "d" + new Date(NS.firstNew * 864e5).toISOString().slice(0, 10);
      var t = document.getElementById(id); if (!t) { var any = document.querySelector(".wn-hasnew"); t = any; }
      if (t) { location.hash = "#" + t.id; if (location.hash === "#" + t.id) openDay(); }
    });
    if (mark) mark.addEventListener("click", function () {
      if (S) { write({ b: S, c: S, at: now.getTime(), bat: now.getTime() }); }
      seen = null; nl.hidden = true;
      qsa(".wn-nw").forEach(function (m) { m.parentNode.removeChild(m); }); qsa(".wn-hasnew").forEach(function (d) { d.classList.remove("wn-hasnew"); d.removeAttribute("data-newdone"); });
    });
  }

  /* ---- the feed's <link rel="alternate"> in the head, for a layout that has no head slot for it ---- */
  var feed = document.querySelector("a[data-wn-feed]");
  if (feed && document.head && !document.head.querySelector('link[type="application/atom+xml"]')) {
    var lk = document.createElement("link"); lk.rel = "alternate"; lk.type = "application/atom+xml"; lk.title = feed.getAttribute("data-wn-feed") || "What's new"; lk.href = feed.getAttribute("href"); document.head.appendChild(lk);
  }

  initSeen();
  per = some(7) ? 7 : some(30) ? 30 : 0; kept = per; if (box) box.hidden = false; geo(); run(); openDay();
})();
