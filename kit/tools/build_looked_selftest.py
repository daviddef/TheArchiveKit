#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Self-test for kit/tools/build_looked.py's pure parts: clean(), living_guard(), lint(). Needs no archive and no Record Atlas checkout.
The cases are the faults the first eight ports met (26 Dec 2026): an id with its underscore stripped, a living list that shrank, an outcome word the section does not draw."""
import importlib.util, os, sys

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("build_looked", os.path.join(here, "build_looked.py"))
M = importlib.util.module_from_spec(spec)
spec.loader.exec_module(M)

fails = []
def eq(name, got, want):
    if got != want:
        fails.append(f"{name}: got {got!r}, wanted {want!r}")

# clean(): an underscore inside a word is part of it; at a word's edge it is markdown emphasis
eq("id kept", M.clean("Antenati an_ua14439 register"), "Antenati an_ua14439 register")
eq("emphasis", M.clean("_emphasised_ word"), "emphasised word")
eq("bold", M.clean("a __bold__ b"), "a bold b")
eq("snake", M.clean("snake_case_name stays"), "snake_case_name stays")
eq("code and star", M.clean("`code` and *star*"), "code and star")
eq("link", M.clean("[link_text](http://x_y)"), "link_text")

# living_guard(): a rebuild on a shorter living list stops; the same or a longer list, a first build and the explicit override pass
eq("shorter stops", bool(M.living_guard(290, 251)), True)
eq("same passes", M.living_guard(290, 290), None)
eq("longer passes", M.living_guard(290, 313), None)
eq("first build passes", M.living_guard(None, 251), None)
eq("override passes", M.living_guard(290, 251, allow=True), None)
eq("message says what to do", "--allow-shorter-living" in (M.living_guard(5, 4) or ""), True)

# lint()
good = {"rows": [{"id": 1, "outcome": "yield", "src": "FamilySearch — Senj births", "volume": "", "what": "an_ua14439 read"},
                 {"id": 2, "outcome": "nothing", "src": "x", "volume": "", "what": "", "nil": {"zed": ["covered"]}}],
        "places": {}, "surnameKey": {}, "labels": {}, "inputs": {}, "built": "2026-12-26", "living": {"names": 3}}
eq("good file", M.lint(good), [])
import copy
b = copy.deepcopy(good); b["rows"][0]["what"] = "anua14439 read"
eq("glued id caught", any("anua" in m for m in M.lint(b)), True)
b = copy.deepcopy(good); b["rows"][0]["outcome"] = "done"
eq("unknown outcome caught", any("outcome 'done'" in m for m in M.lint(b)), True)
eq("an adapter's own outcome passes when declared", M.lint(b, extra_outcomes=("done",)), [])
b = copy.deepcopy(good); b["rows"][1]["id"] = 1
eq("repeated id caught", any("twice" in m for m in M.lint(b)), True)
b = copy.deepcopy(good); b["rows"][1]["nil"] = {}
eq("nil without verdict caught", any("verdict" in m for m in M.lint(b)), True)
b = copy.deepcopy(good); del b["living"]
eq("no stamp is a note, not a failure", [m for m in M.lint(b) if not m.startswith("NOTE")], [])
b = copy.deepcopy(good); del b["rows"]
eq("missing key caught", any("missing key rows" in m for m in M.lint(b)), True)

if fails:
    print("\n".join("FAIL " + f for f in fails)); sys.exit(1)
print("build_looked_selftest: ok")
