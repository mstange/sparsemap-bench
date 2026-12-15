# Docs SparseMap bench

Google Docs keeps style runs, entity positions and spellcheck marks in maps from document position
to value. Its map class keeps the keys sorted and the values in a JS array indexed by position,
which is mostly holes. This repository has that class and three alternatives, written in Java and
compiled the way Docs compiles kix_core: J2CL, then the Closure Compiler in ADVANCED mode to ES5,
with J2CL's production defaults (`jre.checks.checkLevel=NORMAL`, `jre.classMetadata=STRIPPED`). A
page replays a trace of the map calls Docs made while someone typed, the map rebuilds of the
topsitebench Docs workload, and synthetic keystrokes, against each one, in whatever browser opens it.

```
node scripts/build.mjs --pretty   # the site in dist/, variants in dist/compiled/ (pretty/ readable)
open dist/index.html              # press Run benchmark (about a minute and a half)
node test/fuzz.mjs                # every variant against a model of the map, on random traces
node scripts/run.mjs firefox,chrome "M1 Max Mac"   # optional: records both browsers into web/results.js
```

Building needs bazelisk and JDK 21 (Homebrew `openjdk@21`; override with `SPARSEMAP_JAVA_HOME`).
`dist/` is self-contained: upload it as is to host the page (for example by dropping it on Netlify).
Edit `index.html`, `web/` and `data/` at the top level; the build copies them into `dist/`.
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
- **Fresh keys:** each copy of the trace has every position moved by one more than the copy before (`moved` in `web/bench.js`). Replaying the recorded positions again and again lets Firefox reuse the shapes its sparse writes made on the first copy, which real typing never does: on the Intel NUC the recorded positions put Firefox level with Chrome on `original`, fresh keys at 1.2 times, and fresh keys with the stand-in heap at 1.7 times. `?keys=recorded` turns this off.

You can record your own trace with the console snippet on the page (`web/snippet.js`). It can't see the helpers that read the values array directly, so their reads are recorded as plain lookups.

[`Bench`](java/bench/Bench.java), the driver, is Java compiled into every bundle, so the calls into the map are J2CL code as in Docs. The page ([`web/bench.js`](web/bench.js)) only decodes the trace and times the runs.

## The stand-in heap

Before the first run the page makes 300,000 objects with distinct shapes and keeps them alive
(`?heap=0` turns this off). SpiderMonkey interns shapes in one table per zone, so a sparse write
that makes a new shape costs more on a page with a big heap, as Docs is. The number is a
calibration, not a measured count of Docs' shapes: in the workload's Firefox profile on the Mac, the
shape table lookup (`lookupForAdd`) is 70% of `SharedShape::getPropMapShape`; `rekey` (below) has
57% without live objects, 63% with 30,000, 64% with 100,000 and 71% with 300,000.

## The workload's rebuilds

The topsitebench Docs workload (`docseditor-closure`) spends 2.4 times as long in Firefox as in
Chrome in `SparseMap.put` (19.3 against 8.1 ms per Speedometer iteration on an Intel NUC). Most of
its puts come from rebuilding four style-run maps on every keystroke, of about 193, 609, 757 and
329 entries over positions up to 43,000, each sharing only its first 25 to 35 keys with the last
version, because every key after the caret moves. `Bench.newRebuilds` does this through each
variant: four maps of those sizes, each keystroke inserting a character after the first 25 keys of
each. Before 60% of the keys Docs' class rebuilds the values array, one sparse write per entry.

## Findings (2026-12-14, Firefox 164 Nightly and Chrome 161, with the stand-in heap and fresh keys)

Per keystroke, on an M1 Max Mac and an Intel NUC (i5-1340P, Windows, pinned to the performance cores
with `start /affinity FF`):

| | original | tailwalk | jsmap | dense |
|---|---|---|---|---|
| Replay, Firefox, Mac | 400 µs | 367 µs | 127 µs | 20 µs |
| Replay, Chrome, Mac | 243 µs | 252 µs | 112 µs | 14 µs |
| Replay, Firefox, NUC | 487 µs | 430 µs | 122 µs | 20 µs |
| Replay, Chrome, NUC | 312 µs | 324 µs | 118 µs | 16 µs |
| Rebuilds, Firefox, Mac | 362 µs | 227 µs | 90 µs | 3.1 µs |
| Rebuilds, Chrome, Mac | 163 µs | 234 µs | 87 µs | 1.1 µs |
| Rebuilds, Firefox, NUC | 485 µs | 237 µs | 86 µs | 2.9 µs |
| Rebuilds, Chrome, NUC | 190 µs | 282 µs | 85 µs | 1.7 µs |

- **dense** is 20 to 24 times faster on the trace in Firefox and 17 to 20 times in Chrome, and more than 100 times faster on the rebuilds. It loses when typing at the very end of a document, where Docs' shift walks only a few keys while each lookup pays a binary search: at 99.9% of the way through it is up to 2 times slower in Firefox and 2 to 3.1 times in Chrome, and a 600-character document typed at its end with heavy lookups is 2.1 to 3.5 times slower. The absolute loss is up to about 400 µs per keystroke.
- **jsmap** is 3 to 4 times faster on the trace in Firefox and 2.2 to 2.7 times in Chrome, with the same algorithm. Reads are slower, so it loses at the very end of a document in Chrome (up to 1.8 times) and in small read-heavy documents typed at their end (2 to 2.7 times in both).
- **The browser gap:** Docs' class is 1.6 times slower in Firefox on the trace and 2.2 to 2.6 times on the rebuilds. jsmap is within 15% of Chrome in Firefox; dense is 1.3 to 1.4 times Chrome's time, at 20 µs.
- **tailwalk** splits the browsers: 1.6 to 2 times faster than Docs' class on the rebuilds in Firefox, 1.4 to 1.5 times slower in Chrome, and 2.8 times slower there on a small document.

## rekey: the gap in plain JS

`rekey/` is the rebuilds in about 90 lines of plain JS, for engine work: it runs in the
SpiderMonkey and V8 shells and in node as well as in a page, with no build.

```
open rekey/index.html                     # options in the query string, see DEFAULTS in rekey.js
node scripts/run-rekey.mjs firefox,chrome 4 "" "shapes=0" "fixed=true"
js rekey/rekey.js shapes=0
```

Each keystroke builds four fresh arrays of 193, 609, 757 and 329 ascending keys over positions 0 to
43,000; only the first 25 keys keep their value from one keystroke to the next. 30 iterations of 60
keystrokes; the figure is the mean of the middle half of the iterations after the first, which
leaves out Firefox's iterations with a major GC (they mark the 300,000 objects) and smooths its
millisecond timer. On the NUC (4 fresh sessions each, per iteration):

| | Firefox | Chrome | Firefox / Chrome |
|---|---|---|---|
| defaults | 22.6 ms | 9.0 ms | 2.52 |
| `shapes=0` | 17.0 ms | 8.8 ms | 1.93 |
| `fixed=true` (every keystroke writes the same keys) | 3.2 ms | 7.8 ms | 0.41 |

In SpiderMonkey the arrays must stay under 800 keys to show the gap: from 256 properties an object
may go to dictionary mode, and at 800 it always does, after which its writes no longer intern
shared shapes (one array of 1,888 keys: 1.9 times). Without pinning, Windows moves the headless
browsers between performance and efficiency cores, and Chrome's times alternate between about 8 and
17 ms per iteration.

## Layout

| Path | |
|---|---|
| `variants/<name>/sparsemap/SparseMap.java` | The variants |
| `java/sparsemap/js/` | JS array and Map types, and Docs' array utilities |
| `java/bench/` | The driver and the bundle entry point |
| `BUILD`, `MODULE.bazel` | One `j2cl_application` per variant (and a `_pretty` one) |
| `index.html`, `web/` | The page, the console snippet, recorded results and findings |
| `dist/` | The built site (`node scripts/build.mjs`) |
| `test/fuzz.mjs` | Differential test |
| `rekey/`, `scripts/run-rekey.mjs` | The rebuilds in plain JS, for JS shells |

The reference document is synthetic, and the trace holds positions and value ids, no text.

## License

MIT (see [`LICENSE`](LICENSE)), except for the code reconstructed from Google Docs' compiled code:
the class in `variants/original` and the array utilities in `java/sparsemap/js/JsArrays.java`, and
the parts of the other variants that reproduce that class. They are included for research and
benchmarking and are not offered under the MIT License.
