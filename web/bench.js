// Runs the compiled variants (window.SparseMapVariants, registered by compiled/<variant>.js).
// Replay: decode() turns a recorded trace into flat arrays once; each variant's Bench.prepare
// rebuilds the maps from their snapshots (untimed) and Bench.run replays every operation (timed).
// A sample times a batch of fresh copies lasting at least 50 ms, so a coarse performance.now()
// (Firefox rounds to 1 ms) doesn't matter.
(function (root) {
    "use strict";
    // The recorded names (Docs' minified names, see variants/original) in Bench's operation order.
    var OPS = ["get", "Fd", "wsc", "NA", "shift", "splice", "set", "tsc", "remove", "dIn", "xsc", "lb", "clear", "size", "vsc", "ysc", "usc", "slice"];
    var HELPERS = { wsc: 1, NA: 1, tsc: 1, xsc: 1, vsc: 1, ysc: 1, usc: 1 };
    var ORDER = ["original", "tailwalk", "jsmap", "dense"];
    var DOCS_MAPS = 67, LOOKUPS_PER_MAP = 620 / 67;

    function variants() {
        var all = root.SparseMapVariants || {};
        return ORDER.filter(function (k) { return all[k]; }).concat(Object.keys(all).filter(function (k) { return ORDER.indexOf(k) < 0; }));
    }

    function decode(T) {
        if (!T || !Array.isArray(T.ops) || !T.snaps || !Array.isArray(T.final)) throw new Error("not a trace: expected ops, snaps and final");
        var code = {}, pool = [], i, j;
        OPS.forEach(function (n, k) { code[n] = k; });
        for (i = 0; i < (T.values || 0); i++) pool.push({ id: i });
        function val(v) { return v === null || typeof v !== "object" ? v : "u" in v ? undefined : "v" in v ? pool[v.v] : v; }
        function int(v) { return typeof v === "number" ? v | 0 : 0; }
        var n = T.ops.length, D = { code: new Array(n), map: new Array(n), a: new Array(n), b: new Array(n), value: new Array(n), other: new Array(n) };
        for (i = 0; i < n; i++) {
            var op = T.ops[i], name = op[0], args = op.slice(2), self = op[1];
            if (!(name in code)) throw new Error("unknown operation " + name);
            if (HELPERS[name]) { self = args[0] && args[0].m; args = args.slice(1); }
            if (!(self >= 0)) throw new Error("operation " + i + " has no map");
            var b = 0, value, other = 0;
            if (name === "wsc" || name === "tsc" || name === "xsc") b = args[1] === true ? 1 : 0;
            else if (name === "slice") b = typeof args[1] === "number" ? args[1] : 0x7fffffff;
            else b = int(args[1]);
            if (name === "set") value = val(args[1]);
            if (name === "usc") value = args[0];
            if (name === "ysc") other = args[0].m;
            D.code[i] = code[name]; D.map[i] = self; D.a[i] = int(args[0]); D.b[i] = b; D.value[i] = value; D.other[i] = other;
        }
        var maps = T.final.length, snap = { map: [], key: [], value: [] }, fin = { count: [], key: [], value: [] };
        for (i = 0; i < maps; i++) {
            var s = T.snaps[i], f = T.final[i];
            if (s) for (j = 0; j < s.k.length; j++) { snap.map.push(i); snap.key.push(s.k[j]); snap.value.push(val(s.v[j])); }
            fin.count.push(f.k.length);
            for (j = 0; j < f.k.length; j++) { fin.key.push(f.k[j]); fin.value.push(val(f.v[j])); }
        }
        return { ops: D, snap: snap, fin: fin, maps: maps, count: n, keystrokes: (T.meta && T.meta.keystrokes) || null };
    }

    // Operations whose first argument is a position, and those whose second one is too.
    var POS_A = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 17], POS_B = [14, 17];
    // The trace with every position moved by off, so that its maps are built with keys no earlier
    // copy used: SpiderMonkey keeps sparse elements in shapes, which a repeated replay reuses.
    function moved(P, off) {
        if (!off) return P;
        var D = P.ops, n = P.count, a = new Array(n), b = new Array(n), value = D.value.slice(), i;
        var isA = {}, isB = {};
        POS_A.forEach(function (c) { isA[c] = true; });
        POS_B.forEach(function (c) { isB[c] = true; });
        for (i = 0; i < n; i++) {
            var c = D.code[i];
            a[i] = isA[c] ? D.a[i] + off : D.a[i];
            b[i] = isB[c] && D.b[i] !== 0x7fffffff ? D.b[i] + off : D.b[i];
            if (c === 16) value[i] = D.value[i].map(function (k) { return k + off; });
        }
        var add = function (k) { return k + off; };
        return {
            ops: { code: D.code, map: D.map, a: a, b: b, value: value, other: D.other },
            snap: { map: P.snap.map, key: P.snap.key.map(add), value: P.snap.value },
            fin: { count: P.fin.count, key: P.fin.key.map(add), value: P.fin.value },
            maps: P.maps, count: n, keystrokes: P.keystrokes,
        };
    }
    var copies = 0;
    function offsetFor(keys) {
        return keys === "fresh" ? ++copies : keys === "same" ? 1 : 0;
    }

    // Objects with distinct shapes kept alive, standing in for the rest of Docs' heap: SpiderMonkey
    // interns every shape in one table per zone, so the size of the heap sets the cost of a sparse
    // write that makes a new shape.
    var heap = [];
    function liveShapes(n) {
        for (var i = heap.length; i < n; i++) {
            var o = {};
            o["p" + (i % 4000)] = 1;
            o["q" + ((i / 4000) | 0)] = 2;
            heap.push(o);
        }
        return heap.length;
    }

    function prepare(V, P) { return V.prepare(P.maps, P.snap.map, P.snap.key, P.snap.value); }
    function run(V, P, h) { var D = P.ops; return V.run(h, D.code, D.map, D.a, D.b, D.value, D.other); }

    function timeBatch(V, P, k, keys) {
        var traces = [], handles = [], c;
        for (c = 0; c < k; c++) { traces.push(moved(P, offsetFor(keys))); handles.push(prepare(V, traces[c])); }
        var t0 = performance.now();
        for (c = 0; c < k; c++) run(V, traces[c], handles[c]);
        return (performance.now() - t0) / k;
    }
    function batchSize(V, P, keys) {
        for (var k = 1; k < 4096; k *= 2) if (timeBatch(V, P, k, keys) * k >= 50) return k;
        return 4096;
    }

    // Times every variant, alternating, yielding between samples. onProgress(done, total).
    // opts.keys: "fresh" moves every copy's positions to keys no earlier copy used, "same" moves
    // every copy by the same amount, and anything else replays the recorded positions.
    function replayAsync(P, opts) {
        opts = opts || {};
        var all = root.SparseMapVariants, names = variants(), samples = opts.samples || 7, times = {}, out = {}, k = {}, keys = opts.keys;
        names.forEach(function (n) {
            var Q = moved(P, offsetFor(keys)), h = prepare(all[n], Q);
            run(all[n], Q, h);
            out[n] = { mismatchedMaps: all[n].validate(h, Q.fin.count, Q.fin.key, Q.fin.value) };
            times[n] = [];
        });
        var steps = [];
        for (var s = 0; s < samples; s++) names.forEach(function (n, j) { steps.push(names[(j + s) % names.length]); });
        var total = steps.length + names.length, done = 0;
        return new Promise(function (resolve) {
            (function next() {
                if (done < names.length) { var n0 = names[done]; k[n0] = batchSize(all[n0], P, keys); }
                else if (done < total) { var n1 = steps[done - names.length]; times[n1].push(timeBatch(all[n1], P, k[n1], keys)); }
                else {
                    names.forEach(function (n) {
                        var a = times[n].slice().sort(function (x, y) { return x - y; });
                        out[n].medianMs = a[a.length >> 1]; out[n].minMs = a[0]; out[n].batch = k[n];
                    });
                    return resolve({ implementations: out, ops: P.count, maps: P.maps, keystrokes: P.keystrokes, keys: keys || "recorded" });
                }
                done++;
                if (opts.onProgress) opts.onProgress(done, total);
                setTimeout(next, 0);
            })();
        });
    }

    // The topsitebench Docs workload's rebuilds (Bench.newRebuilds): four maps with the sizes of the
    // workload's style-run maps, each keystroke inserting after the first 25 keys of each. Every
    // variant keeps its own maps across samples, so the keys keep moving. onProgress(done, total).
    var REBUILDS = { sizes: [193, 609, 757, 329], doc: 43000, prefix: 25 };
    function rebuildsAsync(opts) {
        opts = opts || {};
        var all = root.SparseMapVariants, names = variants(), samples = opts.samples || 7, budget = opts.budgetMs || 50, scen = {}, us = {}, out = {};
        names.forEach(function (n) {
            scen[n] = all[n].newRebuilds(REBUILDS.sizes, REBUILDS.doc, REBUILDS.prefix);
            for (var w = 0; w < 20; w++) all[n].keystroke(scen[n]);
            us[n] = [];
        });
        var steps = [];
        for (var s = 0; s < samples; s++) names.forEach(function (n, j) { steps.push(names[(j + s) % names.length]); });
        var done = 0;
        return new Promise(function (resolve) {
            (function next() {
                if (done >= steps.length) {
                    names.forEach(function (n) { var a = us[n].slice().sort(function (x, y) { return x - y; }); out[n] = { us: a[a.length >> 1], minUs: a[0] }; });
                    return resolve({ implementations: out, sizes: REBUILDS.sizes, doc: REBUILDS.doc, prefix: REBUILDS.prefix });
                }
                var n = steps[done], V = all[n], keys = 0, t0 = performance.now(), t;
                do { V.keystroke(scen[n]); keys++; t = performance.now() - t0; } while (t < budget || keys < 3);
                us[n].push(t / keys * 1000);
                done++;
                if (opts.onProgress) opts.onProgress(done, steps.length);
                setTimeout(next, 0);
            })();
        });
    }

    // Synthetic keystrokes (Bench.newScenario): entries per map, how far into the document the edit is,
    // and lookups per keystroke at Docs' ratio (mix 1) or ten times that. Large maps use fewer maps;
    // times are scaled to Docs' 67 maps so cells compare.
    function cases() {
        var list = [];
        [44, 375, 2000, 10000].forEach(function (n) {
            [0.05, 0.5, 0.95, 0.999].forEach(function (at) {
                [1, 10].forEach(function (mix) { list.push({ n: n, at: at, mix: mix, doc: Math.max(45000, n * 20) }); });
            });
        });
        list.push({ n: 375, at: 0.5, mix: 1, doc: 45000, inserts: 20, label: "inserting 20 new keys per keystroke" });
        list.push({ n: 10000, at: 0.999, mix: 1, doc: 200000, inserts: 20, label: "inserting 20 new keys per keystroke, at the end" });
        list.push({ n: 40, at: 0.5, mix: 1, doc: 600, label: "600-character document" });
        list.push({ n: 40, at: 0.999, mix: 10, doc: 600, label: "600-character document, at the end, read-heavy" });
        return list;
    }
    function timeCase(V, c, maps, budgetMs) {
        var s = V.newScenario(c.n, maps, c.doc, c.at, Math.round(LOOKUPS_PER_MAP * maps * c.mix), c.inserts || 0);
        var keys = 0, t0 = performance.now(), t;
        do { V.keystroke(s); keys++; t = performance.now() - t0; } while (t < budgetMs || keys < 3);
        return t / keys * 1000 * (DOCS_MAPS / maps);
    }
    function runCase(c, budgetMs) {
        var all = root.SparseMapVariants, names = variants(), maps = Math.max(4, Math.min(DOCS_MAPS, Math.floor(150000 / c.n))), us = {};
        names.forEach(function (n) { us[n] = Infinity; });
        for (var r = 0; r < 2; r++) names.forEach(function (n) { us[n] = Math.min(us[n], timeCase(all[n], c, maps, budgetMs)); });
        return { n: c.n, doc: c.doc, at: c.at, gets: c.mix === 10 ? 6200 : 620, inserts: c.inserts || 0, label: c.label || "", us: us };
    }
    // Yields between cases; onRow(row, done, total).
    function gridAsync(onRow, budgetMs) {
        var list = cases(), rows = [];
        return new Promise(function (resolve) {
            (function next(i) {
                if (i >= list.length) return resolve(rows);
                rows.push(runCase(list[i], budgetMs || 50));
                if (onRow) onRow(rows[i], i + 1, list.length);
                setTimeout(function () { next(i + 1); }, 0);
            })(0);
        });
    }

    root.Bench = { variants: variants, decode: decode, replayAsync: replayAsync, rebuildsAsync: rebuildsAsync, liveShapes: liveShapes, cases: cases, gridAsync: gridAsync };
})(this);
