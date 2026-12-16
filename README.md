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

On the recorded trace, `dense` is 20 to 24 times faster than Docs' class in Firefox and 17 to 20
times faster in Chrome. That is 400 against 20 µs per keystroke in Firefox, and 243 against 14 µs
in Chrome, on an M1 Max Mac. An Intel NUC with Windows gives similar ratios.

`dense` is slower when typing at the very end of a document. There, Docs' `shift` walks only the few
keys after the edit, while every lookup in the dense map pays a binary search. At 99.9% of the way
through a document, `dense` was up to 2 times slower in Firefox and up to 3.1 times slower in
Chrome. The worst case was a 600-character document typed at its end with ten times Docs' usual
lookups: 2.1 to 3.5 times slower, or up to about 400 µs per keystroke.

These numbers are from Firefox 164 Nightly and Chrome 161 on 2026-12-14. [NOTES.md](NOTES.md) has
the full measurements and the method.

## Running it

```
node scripts/build.mjs --pretty   # the site in dist/, compiled classes in dist/compiled/ (pretty/ readable)
open dist/index.html              # press Run (a few seconds)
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

## The trace

`data/reference-trace.js` holds the recorded trace:
- **What:** every call into the class and its helpers on a 45,000-character document, during 40 typed characters and 35 backspaces. That is 87,330 operations on 3,763 maps, with keys up to 44,163.
- **Contents:** the document is synthetic, and the trace holds positions and opaque value ids, no text.
- **Replay:** maps are rebuilt from snapshots before each run, and every map must end in the recorded state.
- **Fresh keys:** each copy of the trace has every position moved by one more than the copy before, so no copy writes the same keys as an earlier one, as in real typing. `?keys=recorded` turns this off.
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
| `index.html`, `web/`, `data/` | The page, the console snippet and the trace |
| `dist/` | The built site (`node scripts/build.mjs`) |
| `test/fuzz.mjs` | Differential test |
| `rekey/`, `scripts/run-rekey.mjs` | A plain-JS microbenchmark for JS engine work, see [NOTES.md](NOTES.md) |

## License

MIT (see [`LICENSE`](LICENSE)), except for the code reconstructed from Google Docs' compiled code:
the class in `variants/original` and the array utilities in `java/sparsemap/js/JsArrays.java`, and
the parts of the other variants that reproduce that class. They are included for research and
benchmarking and are not offered under the MIT License.
