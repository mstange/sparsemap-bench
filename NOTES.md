# Research notes

These notes record how the benchmark was built and what it measured beyond the demo page: the
`tailwalk` and `jsmap` variants, the Firefox/Chrome gap in Docs' class, and `rekey`. The page
itself only compares `original` and `dense`; see the [README](README.md).

## The other variants

| Variant | |
|---|---|
| [`tailwalk`](variants/tailwalk/sparsemap/SparseMap.java) | The original, except that shift always moves the tail in place. |
| [`jsmap`](variants/jsmap/sparsemap/SparseMap.java) | The original with the values in a JS `Map` from position to value instead of the holey array. Everything else is the same. A `Set` can't hold the values, so a `Map` is the form of that idea that works. |

Both are built with the others and covered by `test/fuzz.mjs`, but the page doesn't load them.

## Fresh keys

Each copy of the trace has every position moved by one more than the copy before (`moved` in
`web/bench.js`). Replaying the recorded positions again and again lets Firefox reuse the shapes its
sparse writes made on the first copy, which real typing never does. On the Intel NUC the recorded
positions put Firefox level with Chrome on `original`, fresh keys at 1.2 times, and fresh keys with
the stand-in heap at 1.7 times.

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

`Bench.newRebuilds` and `Bench.newScenario` (synthetic keystrokes) are still in the Java driver,
but the page no longer calls them.

## Findings (2026-12-14, Firefox 164 Nightly and Chrome 161, with the stand-in heap and fresh keys)

Measured with an earlier version of the page, which also timed `tailwalk`, `jsmap`, the workload's
rebuilds and a grid of synthetic keystrokes (see the history for it and `scripts/run.mjs`). Per
keystroke, on an M1 Max Mac and an Intel NUC (i5-1340P, Windows, pinned to the performance cores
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

- **Superseded for the end of a document:** the recording near the end of the long document from bug 2085918 (see the README) has `dense` 4.3 times faster in Firefox and 7.4 times in node, so the synthetic losses below don't show up in real typing there.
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
