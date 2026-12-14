// Rebuilds position-keyed sparse arrays whose keys move on every keystroke,
// as the Docs workload's SparseMap.put does. Runs in a page (index.html) and
// in JS shells:
//   js rekey.js [name=value...]       (SpiderMonkey)
//   d8 rekey.js -- [name=value...]    (V8)
//   node rekey.js [name=value...]
// Options are those of DEFAULTS.
"use strict";

var DEFAULTS = {
    // Entries of the four maps rebuilt per keystroke, the sizes of the
    // workload's style-run maps.
    sizes: [193, 609, 757, 329],
    // Keys before the caret, which keep their value from one keystroke to the next.
    prefix: 25,
    span: 43000,
    keystrokes: 60,
    iterations: 30,
    // Objects with distinct shapes kept alive, standing in for the rest of
    // the app's heap. 300000 gives the share of SharedShape::getPropMapShape
    // spent in the zone's shape table lookup that the workload has (70%).
    shapes: 300000,
    // With fixed keys, every keystroke writes the keys of the first one.
    fixed: false,
};

function put(array, key, value) {
    array[key] = value != null ? value : null;
}

var VALUE = { s: 1 };
var liveShapes = [];

function makeLiveShapes(n) {
    for (var i = liveShapes.length; i < n; i++) {
        var o = {};
        o["p" + (i % 4000)] = 1;
        o["q" + ((i / 4000) | 0)] = 2;
        liveShapes.push(o);
    }
}

function runRekey(overrides) {
    var o = {};
    for (var name in DEFAULTS) o[name] = overrides && name in overrides ? overrides[name] : DEFAULTS[name];
    makeLiveShapes(o.shapes);
    var bases = o.sizes.map(function (n, j) {
        var keys = [0];
        for (var i = 1; i < n; i++) keys.push(Math.floor((i * o.span) / n) + j);
        return keys;
    });
    var stroke = 0, sink = 0;
    function iteration() {
        for (var r = 0; r < o.keystrokes; r++, stroke++) {
            var shift = o.fixed ? 0 : stroke;
            for (var m = 0; m < bases.length; m++) {
                var base = bases[m], array = [];
                for (var i = 0; i < base.length; i++) put(array, i < o.prefix ? base[i] : base[i] + shift, VALUE);
                sink += array.length;
            }
        }
    }
    var times = [];
    for (var it = 0; it < o.iterations; it++) {
        var start = performance.now();
        iteration();
        times.push(performance.now() - start);
    }
    var puts = o.keystrokes * o.sizes.reduce(function (a, b) { return a + b; }, 0);
    var rest = times.slice(1), mean = rest.reduce(function (a, b) { return a + b; }, 0) / rest.length;
    var sorted = rest.slice().sort(function (a, b) { return a - b; });
    // The middle half of the iterations: it leaves out the ones with a major
    // GC, and averages out Firefox's millisecond timer clamping.
    var middle = sorted.slice(sorted.length >> 2, sorted.length - (sorted.length >> 2));
    var trimmed = middle.reduce(function (a, b) { return a + b; }, 0) / middle.length;
    return {
        options: o,
        putsPerIteration: puts,
        firstMs: times[0],
        trimmedMs: trimmed,
        meanMs: mean,
        medianMs: sorted[sorted.length >> 1],
        nsPerPut: (trimmed * 1e6) / puts,
        times: times,
        sink: sink,
    };
}

function parseOptions(args) {
    var o = {};
    args.forEach(function (arg) {
        var kv = arg.split("="), d = DEFAULTS[kv[0]];
        if (d === undefined) throw new Error("unknown option " + kv[0]);
        o[kv[0]] = Array.isArray(d) ? kv[1].split(",").map(Number) : typeof d === "boolean" ? kv[1] !== "false" : Number(kv[1]);
    });
    return o;
}

function summary(r) {
    return r.trimmedMs.toFixed(2) + " ms per iteration (" + r.nsPerPut.toFixed(0) + " ns per put), mean " + r.meanMs.toFixed(2) + " ms, first " + r.firstMs.toFixed(1) + " ms";
}

if (typeof window === "undefined") {
    var args = typeof process !== "undefined" ? process.argv.slice(2) : typeof scriptArgs !== "undefined" ? scriptArgs : arguments;
    var r = runRekey(parseOptions(Array.prototype.slice.call(args)));
    (typeof print === "function" ? print : console.log)(summary(r));
}
