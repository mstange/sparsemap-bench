# Docs SparseMap bench

Google Docs keeps style runs, entity positions and spellcheck marks in maps from document position
to value. Its map class keeps the keys sorted and the values in a JS array indexed by position,
which is mostly holes. This repository has that class and three alternatives, written in Java and
compiled the way Docs compiles kix_core: J2CL, then the Closure Compiler in ADVANCED mode to ES5,
with J2CL's production defaults (`jre.checks.checkLevel=NORMAL`, `jre.classMetadata=STRIPPED`). A
page replays a trace of the map calls Docs made while someone typed, and synthetic keystrokes,
against each one.

```
node scripts/build.mjs --pretty   # dist/<variant>.js, and dist/pretty/ with readable names
open index.html                   # press Run benchmark (about a minute)
node test/fuzz.mjs                # every variant against a model of the map, on random traces
node scripts/run.mjs              # optional: records Firefox and Chrome into web/results.js
```

Building needs bazelisk and JDK 21 (Homebrew `openjdk@21`; override with `SPARSEMAP_JAVA_HOME`).
`scripts/run.mjs` uses topsitebench's WebDriver client (`TOPSITEBENCH`, default `../topsitebench`).

## The variants

All four have the same API, so each is a drop-in replacement. `diff` against
`variants/original` shows each change.

| Variant | |
|---|---|
| [`original`](variants/original/sparsemap/SparseMap.java) | Docs' class, written back in Java from the kix_core bundle of 2026-11-27. The values live in a JS array indexed by position. A shift past the key at 60% (the `0.6f` constant) moves the tail in place; an earlier one builds a new values array, one sparse write per entry. |
| [`tailwalk`](variants/tailwalk/sparsemap/SparseMap.java) | The original, except that shift always moves the tail in place. |
| [`jsmap`](variants/jsmap/sparsemap/SparseMap.java) | The original with the values in a JS `Map` from position to value instead of the holey array. Everything else is the same. A `Set` can't hold the values, so a `Map` is the form of that idea that works. |
| [`dense`](variants/dense/sparsemap/SparseMap.java) | The values in a dense array in the same order as the sorted keys. Shift only adds to keys; a lookup is a binary search. |

### How the original was recovered

The class is recognizable in the bundle by `shift`'s `.6000000238418579`.
- **Method names:** its `get`, `set`, `remove`, `shift`, `splice`, `slice`, `clear`, `size` and `equals` keep their names in the compiled code and stay on the prototype. That only happens to a `@JsType` whose method names collide with the externs, so the class here is a `@JsType` too.
- **Helpers:** the helpers Closure moved out of the prototype into plain functions (`tsc`, `xsc`, `wsc`, `NA`, `vsc`, `ysc`, `usc`) are `@JsIgnore` methods.
- **Array utilities:** the utilities it calls (`Kt`, `msc`, `JA`, `Is`, `Cq`) are in [`JsArrays`](java/sparsemap/js/JsArrays.java).
- **Names:** the Java names are guesses; the minified names are in the Javadoc.
- **Fidelity:** the compiled `shift` matches the bundle's statement for statement, with two small differences. J2CL here clamps `Math.round`, where Docs' build has `Math.round(x)|0`. Docs reads keys as `+keys[i]|0`.
- **Speed check:** on the same trace this build runs about as fast as the code extracted from the bundle did (Firefox 250 vs 287 µs per keystroke, Chrome 235 vs 242, measured a week apart).

## The trace

`data/reference-trace.js` holds the recorded trace:
- **What:** every call into the class and its helpers on the 45,000-character reference document, during 40 typed characters and 35 backspaces. That is 87,330 operations on 3,763 maps, with keys up to 44,163.
- **Contents:** positions and opaque value ids, no text.
- **Replay:** maps are rebuilt from snapshots before each run, and every map must end in the recorded state.

You can record your own trace with the console snippet on the page (`web/snippet.js`). It can't see the helpers that read the values array directly, so their reads are recorded as plain lookups.

[`Bench`](java/bench/Bench.java), the driver, is Java compiled into every bundle, so the calls into the map are J2CL code as in Docs. The page ([`web/bench.js`](web/bench.js)) only decodes the trace and times the runs.

## Findings (2026-12-10, Firefox 163 Nightly and Chrome 161, M-series Mac)

Replay of the trace, per keystroke:

| | original | tailwalk | jsmap | dense |
|---|---|---|---|---|
| Firefox | 250 µs | 260 µs | 118 µs | 20 µs |
| Chrome | 235 µs | 246 µs | 102 µs | 12 µs |

- **dense** is 12 times faster in Firefox and 20 times in Chrome, and more than 100 times faster on heavily formatted documents. It loses when typing at the very end of a document. There Docs' shift walks only a few keys, while each lookup pays a binary search. At 99.9% of the way through, it is up to 2 times slower in Firefox and 2 to 2.8 times in Chrome. A 600-character document typed at its end with heavy lookups is 3 times slower. The absolute loss is tens to a few hundred µs per keystroke.
- **jsmap** halves the trace with the same algorithm. Reads are slower, so it loses at the very end of a document in Chrome (up to 1.7 times) and in small read-heavy documents (2.5 times).
- **tailwalk** doesn't help: it is 4% slower on the trace, and up to 1.7 times slower in Chrome near the start of large maps. The cost is the sparse writes themselves, not the rebuild.

## rekey: the cross-browser gap

The trace replay above doesn't show the Firefox/Chrome gap that the topsitebench Docs workload
(`docseditor-closure`) has in `SparseMap.put`: on an Intel NUC (i5-1340P, Windows), Firefox is
0.81 times Chrome's time on the replay, but 2.39 times on the workload's `put` (19.3 against 8.1 ms
per Speedometer iteration). `rekey/` is a plain-JS microbenchmark with the workload's gap.

```
open rekey/index.html                     # options in the query string, see DEFAULTS in rekey.js
node scripts/run-rekey.mjs firefox,chrome 4 "" "shapes=0" "fixed=true"
js rekey/rekey.js shapes=0                # also SpiderMonkey and V8 shells, and node
```

**What it does.** Each keystroke rebuilds four fresh arrays of 193, 609, 757 and 329 ascending keys
over positions 0 to 43,000 with the workload's `put` (`array[key] = value`), as the workload
rebuilds its style-run maps. Only the first 25 keys, before the caret, keep their value; every
later key moves on every keystroke. 30 iterations of 60 keystrokes; the figure is the mean of the
middle half of the iterations after the first. 300,000 objects with distinct shapes stay alive
through the run.

**Why it is slow in Firefox.** SpiderMonkey stores sparse elements as properties, and keeps an
object on shared shapes until it has 256 to 800 properties, so each write interns a new shape in the
zone's shape table (`SharedShape::getPropMapShape`). Keys that moved make shapes no array had
before, so nearly every write creates one. V8 writes into a dictionary that belongs to the array,
whatever the keys.

**How it was matched to the workload.**
- **Op stream.** The four maps and their sizes come from the workload's own map calls, recorded in
  Firefox: 247 rebuilt arrays with more than 100 entries, in groups of four per keystroke, take
  63% of its 184,000 puts. On the NUC a replay of the whole recording is 2.0 times slower in Firefox
  on its first run and 1.6 times over 12 runs; it also replays 47,000 one-element arrays and other
  writes that cost the same in both.
- **Shape table.** In the workload's Firefox profile on an M-series Mac, the shape table lookup
  (`lookupForAdd`) is 70% of `getPropMapShape`. Without live objects the bench has 57%; with
  30,000, 63%; 100,000, 64%; 300,000, 71%, on the same build. The filler stands in for the rest of
  the app's heap, whose shapes are in the same table.
- **Code path.** In the bench's Firefox profile, `getPropMapShape` is 52% of the sparse adds; it is
  55% of the workload's `put`.

**Results** (Intel NUC i5-1340P, Windows, Firefox Nightly 164, Chrome Canary 161, headless, pinned
to the performance cores with `start /affinity FF`, 4 fresh sessions each, per iteration):

| | Firefox | Chrome | Firefox / Chrome |
|---|---|---|---|
| defaults | 22.6 ms | 9.0 ms | 2.52 |
| `shapes=0` | 17.0 ms | 8.8 ms | 1.93 |
| `fixed=true` (every keystroke writes the same keys) | 3.2 ms | 7.8 ms | 0.41 |

Without the pinning, Windows moves the headless browsers between performance and efficiency cores,
and Chrome's iterations alternate between about 8 and 17 ms. Firefox's mean is about 13% above the
figure, from iterations with a major GC, which have to mark the 300,000 objects.

## Layout

| Path | |
|---|---|
| `variants/<name>/sparsemap/SparseMap.java` | The variants |
| `java/sparsemap/js/` | JS array and Map types, and Docs' array utilities |
| `java/bench/` | The driver and the bundle entry point |
| `BUILD`, `MODULE.bazel` | One `j2cl_application` per variant (and a `_pretty` one) |
| `index.html`, `web/` | The page, the console snippet, recorded results and findings |
| `test/fuzz.mjs` | Differential test |
| `rekey/`, `scripts/run-rekey.mjs` | The cross-browser microbenchmark |

Private: the trace comes from the reference document.
