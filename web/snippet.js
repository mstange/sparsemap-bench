// The console snippet that records a replay trace in a Google Docs editor tab. index.html shows its
// source (RECORD_SNIPPET) with a copy button; it never runs on the benchmark page itself.
// In the Docs tab: paste it into the web console, type in the document, then run
// copy(stopDocsTrace()) and paste the result into the benchmark page.
var RECORD_SNIPPET = "(" + function recordDocsMapTrace() {
    if (window.stopDocsTrace) { console.log("Already recording. When done, run: copy(stopDocsTrace())"); return; }
    var MARK = "6000000238418579";
    var STABLE = { get: 1, set: 1, remove: 1, shift: 1, splice: 1, clear: 1, size: 1, slice: 1, clone: 1, map: 1, equals: 1 };
    function isMapProto(p) { try { return !!p && typeof p.shift === "function" && String(p.shift).indexOf(MARK) >= 0; } catch (e) { return false; } }
    function findInNamespaces() {
        var names = Object.getOwnPropertyNames(window);
        for (var i = 0; i < names.length; i++) {
            if (names[i].indexOf("_$") !== 0) continue;
            var ns = window[names[i]];
            if (!ns || typeof ns !== "object") continue;
            var keys = Object.keys(ns);
            for (var j = 0; j < keys.length; j++) {
                var f; try { f = ns[keys[j]]; } catch (e) { continue; }
                if (typeof f === "function" && f.prototype && isMapProto(f.prototype)) return f.prototype;
            }
        }
        return null;
    }

    function start(P) {
        var KEYS = /this\.([\w$]+)\.length!=0\)if\(c<0\)/.exec(String(P.shift))[1];
        var VALS = /return this\.([\w$]+)\[a\]/.exec(String(P.get))[1];
        var R = { on: true, depth: 0, ops: [], snaps: {}, ids: new WeakMap(), inst: [], vids: new Map(), vn: 0, created: [], keys: 0 };
        var raw = new WeakMap();
        var isIndex = function (k) { return typeof k === "string" && /^(0|[1-9]\d*)$/.test(k); };
        var isMap = function (x) { return !!x && typeof x === "object" && P.isPrototypeOf(x); };
        var rawVals = function (m) { var v = m[VALS]; return raw.get(v) || v; };
        function vid(v) {
            if (v === null) return null;
            if (v === undefined) return { u: 1 };
            var t = typeof v;
            if (t === "number" || t === "boolean" || t === "string") return v;
            if (t === "function") return "fn";
            if (isMap(v)) return { m: mid(v) };
            var i = R.vids.get(v);
            if (i === undefined) { i = R.vn++; R.vids.set(v, i); }
            return { v: i };
        }
        function state(m) { var k = m[KEYS].slice(), vals = rawVals(m); return { k: k, v: k.map(function (x) { return vid(vals[x]); }) }; }
        // Reads of the values array from outside the class ("map.F[k]", "k in map.F") are logged as get / dIn.
        function watch(m) {
            var v = m[VALS];
            if (!Array.isArray(v) || raw.has(v)) return;
            var p = new Proxy(v, {
                get: function (t, k) { if (R.on && !R.depth && isIndex(k)) R.ops.push(["get", mid(m), +k]); return t[k]; },
                has: function (t, k) { if (R.on && !R.depth && isIndex(k)) R.ops.push(["dIn", mid(m), +k]); return k in t; }
            });
            raw.set(p, v);
            m[VALS] = p;
        }
        function mid(m) {
            var i = R.ids.get(m);
            if (i === undefined) { i = R.inst.length; R.ids.set(m, i); R.inst.push(m); R.snaps[i] = state(m); watch(m); }
            return i;
        }
        var originals = {};
        Object.keys(P).forEach(function (k) {
            var f = P[k];
            if (typeof f !== "function") return;
            var src = String(f), name = null;
            if (STABLE[k]) name = k;
            else if (src.indexOf("size()==0") >= 0) name = "lb";
            else { var probe = Object.create(P), tag = []; probe[KEYS] = tag; try { if (f.call(probe) === tag) name = "Fd"; } catch (e) {} }
            if (!name) return;
            originals[k] = f;
            P[k] = function () {
                if (!R.on || R.depth || !isMap(this)) return f.apply(this, arguments);
                var op = [name, mid(this)];
                for (var a = 0; a < arguments.length; a++) op.push(vid(arguments[a]));
                R.depth++;
                var r;
                try { r = f.apply(this, arguments); } finally { R.depth--; }
                watch(this);
                if (isMap(r)) { if (!R.ids.has(r)) { var i = R.inst.length; R.ids.set(r, i); R.inst.push(r); R.created.push(i); watch(r); } op.push({ r: R.ids.get(r) }); }
                R.ops.push(op);
                return r;
            };
        });
        var frame = document.querySelector(".docs-texteventtarget-iframe");
        var onKey = function () { if (R.on) R.keys++; };
        if (frame && frame.contentDocument) frame.contentDocument.addEventListener("keydown", onKey, true);
        window.stopDocsTrace = function () {
            R.on = false;
            var final = R.inst.map(state);
            Object.keys(originals).forEach(function (k) { P[k] = originals[k]; });
            R.inst.forEach(function (m) { var v = m[VALS]; if (raw.has(v)) m[VALS] = raw.get(v); });
            if (frame && frame.contentDocument) frame.contentDocument.removeEventListener("keydown", onKey, true);
            delete window.stopDocsTrace;
            var json = JSON.stringify({ meta: { source: "console snippet", recordedAt: new Date().toISOString(), keystrokes: R.keys }, ops: R.ops, snaps: R.snaps, created: R.created, final: final, values: R.vn });
            console.log("Recorded " + R.ops.length + " operations on " + R.inst.length + " maps over " + R.keys + " keystrokes (" + (json.length / 1e6).toFixed(1) + " MB). Paste it into the benchmark page.");
            return json;
        };
        console.log("Recording Docs' map operations. Type in the document, then run: copy(stopDocsTrace())");
    }

    var P = findInNamespaces();
    if (P) { start(P); return; }
    // Not exported: catch the class at the next construction, which typing triggers.
    var OP = Object.prototype, names = ["D", "F"], done = false;
    var untrap = function () { names.forEach(function (n) { if (Object.getOwnPropertyDescriptor(OP, n)) delete OP[n]; }); };
    names.forEach(function (n) {
        Object.defineProperty(OP, n, {
            configurable: true,
            get: function () { return undefined; },
            set: function (v) {
                Object.defineProperty(this, n, { value: v, writable: true, enumerable: true, configurable: true });
                if (!done && isMapProto(Object.getPrototypeOf(this))) { done = true; untrap(); start(Object.getPrototypeOf(this)); }
            }
        });
    });
    setTimeout(function () { if (!done) { untrap(); console.log("Didn't find Docs' map class. Is this a Google Docs editor tab?"); } }, 60000);
    console.log("Type one character in the document to finish setting up the recorder.");
}.toString() + ")();";
if (typeof module !== "undefined") module.exports = RECORD_SNIPPET;
