# Docs SparseMap bench

Google Docs keeps style runs, entity positions and spellcheck marks in maps from document position
to value. Its map class keeps the keys sorted, and the values in a JS array indexed by position.
That array is mostly holes. On a keystroke, `shift` moves every position after the caret. For most
edits it rebuilds the sparse array, with one write per entry.

The prototype, [`dense`](variants/dense/sparsemap/SparseMap.java), keeps the values in a dense
array in the same order as the sorted keys. A shift only adds to the keys, and a lookup is a binary
search. It has the same API, so it is a drop-in replacement. `diff` it against
[`original`](variants/original/sparsemap/SparseMap.java) to see the change.

Both classes are written in Java and compiled the way Docs compiles kix_core: J2CL, then the Closure
Compiler in ADVANCED mode to ES5, with J2CL's production defaults (`jre.checks.checkLevel=NORMAL`,
`jre.classMetadata=STRIPPED`). A page replays a trace of the map calls Docs made while someone
typed, against both classes, in whatever browser opens it.

## Results

Per keystroke, in Firefox 164 Nightly on an M1 Max Mac, 2026-12-16 (node 24, which runs V8 as Chrome does, in parentheses):

| Recording | Docs' class | `dense` | |
|---|---|---|---|
| Short document (45,000 characters), typing near the start | 262 µs (296) | 15 µs (10) | 17× (30×) |
| Long document (228,000 characters), typing near the start | 3,813 µs (4,780) | 113 µs (69) | 34× (69×) |
| Long document, typing near the end | 455 µs (555) | 106 µs (75) | 4.3× (7.4×) |

Near the start of a document, Docs' class rebuilds the values array of every large map on every
keystroke. Near the end it only moves the few keys after the caret, but it is still slower than
`dense`. Lookups are the one operation where `dense` does more work: Docs' class indexes the array
directly, while `dense` does a binary search. On synthetic keystrokes near the very end of a
document, with ten times the lookups of the short recording, `dense` was up to 3.5 times slower.
The recording near the end of the long document has about 5,700 lookups per keystroke, almost seven
times the short recording's 850, and `dense` is still 4.3 times faster there. [NOTES.md](NOTES.md)
has the earlier synthetic measurements, including Chrome and an Intel NUC with Windows.

## Running it

```
node scripts/build.mjs --pretty   # the site in dist/, compiled classes in dist/compiled/ (pretty/ readable)
open dist/index.html              # press Run (about ten seconds)
node test/fuzz.mjs                # every variant against a model of the map, on random traces
```

Building needs bazelisk and JDK 21 (Homebrew `openjdk@21`; override with `SPARSEMAP_JAVA_HOME`).
`dist/` is self-contained, so you can upload it as is to host the page. Edit `index.html`, `web/`
and `data/` at the top level; the build copies them into `dist/`.

## How the original was recovered

Docs' class was written back in Java from the kix_core bundle of 2026-11-27. It is recognizable in
the bundle by `shift`'s `.6000000238418579`.
- **Method names:** its `get`, `set`, `remove`, `shift`, `splice`, `slice`, `clear`, `size` and `equals` keep their names in the compiled code and stay on the prototype. That only happens to a `@JsType` whose method names collide with the externs, so the class here is a `@JsType` too.
- **Helpers:** the helpers Closure moved out of the prototype into plain functions (`tsc`, `xsc`, `wsc`, `NA`, `vsc`, `ysc`, `usc`) are `@JsIgnore` methods.
- **Array utilities:** the utilities it calls (`Kt`, `msc`, `JA`, `Is`, `Cq`) are in [`JsArrays`](java/sparsemap/js/JsArrays.java).
- **Names:** the Java names are guesses; the minified names are in the Javadoc.
- **Fidelity:** the compiled `shift` matches the bundle's statement for statement, with two small differences. J2CL here clamps `Math.round`, where Docs' build has `Math.round(x)|0`. Docs reads keys as `+keys[i]|0`.
- **Speed check:** on the same trace this build runs about as fast as the code extracted from the bundle did (Firefox 250 vs 287 µs per keystroke, Chrome 235 vs 242, measured a week apart).

## The recordings

`data/` holds three traces of every call into the class while someone typed:
- **`reference-trace.js`:** a synthetic 45,000-character document, 40 typed characters and 35 backspaces about 1.5% of the way in. It has 87,330 operations on 3,763 maps, with keys up to 44,163. It was recorded with an instrumented kix_core.
- **`long-start.js` and `long-end.js`:** the public document linked from [bug 2085918](https://bugzilla.mozilla.org/show_bug.cgi?id=2085918), with keys up to 228,003 and maps of up to 6,907 entries. They hold 16 characters typed about 2% of the way in and 14 typed about 97% of the way in. Both are cut from one recording, [`recordings/bug2085918-start-then-end.json`](recordings/bug2085918-start-then-end.json), by [`scripts/cut-trace.mjs`](scripts/cut-trace.mjs), which leaves out the navigation in between. The recording doesn't mark where keystrokes start, so each part runs from its first keystroke to one typical keystroke past its last, and the counts per keystroke are approximate.

The traces hold positions and opaque value ids, but no text. Before each run, the maps are rebuilt
from snapshots, and after it every map must end in the recorded state.
- **Fresh keys:** each copy of a trace has every position moved by one more than the copy before, so no copy writes the same keys as an earlier one, as in real typing. `?keys=recorded` turns this off.
- **Stand-in heap:** the page keeps 300,000 objects alive to stand in for the rest of Docs' heap. `?heap=0` turns this off.

You can record your own trace with the console snippet on the page (`web/snippet.js`). It can't see
the helpers that read the values array directly, so it records their reads as plain lookups.

[`Bench`](java/bench/Bench.java), the driver, is Java compiled into every bundle, so the calls into
the map are J2CL code as in Docs. The page ([`web/bench.js`](web/bench.js)) only decodes the trace
and times the runs.

## Layout

| Path | |
|---|---|
| `variants/<name>/sparsemap/SparseMap.java` | `original`, `dense`, and two other variants described in [NOTES.md](NOTES.md) |
| `java/sparsemap/js/` | JS array and Map types, and Docs' array utilities |
| `java/bench/` | The driver and the bundle entry point |
| `BUILD`, `MODULE.bazel` | One `j2cl_application` per variant (and a `_pretty` one) |
| `index.html`, `web/`, `data/` | The page, the console snippet and the traces |
| `recordings/` | Raw recordings that traces in `data/` are cut from (`scripts/cut-trace.mjs`) |
| `dist/` | The built site (`node scripts/build.mjs`) |
| `test/fuzz.mjs` | Differential test |
| `rekey/`, `scripts/run-rekey.mjs` | A plain-JS microbenchmark for JS engine work, see [NOTES.md](NOTES.md) |

## License

MIT (see [`LICENSE`](LICENSE)), except for the code reconstructed from Google Docs' compiled code:
the class in `variants/original` and the array utilities in `java/sparsemap/js/JsArrays.java`, and
the parts of the other variants that reproduce that class. They are included for research and
benchmarking and are not offered under the MIT License.
