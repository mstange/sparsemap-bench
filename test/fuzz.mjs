// Differential test: random traces (including the operations the recorded trace lacks, such as
// shifts back) replayed against every built variant, checked against a plain JS model of the map
// and against each other's checksums. Keys stay non-negative, as document positions do: a shift
// back by d follows the deletion of the d positions before it.
//   node test/fuzz.mjs [iterations]
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const root = path.join(import.meta.dirname, "..");
for (const f of ["dist/compiled/original.js", "dist/compiled/tailwalk.js", "dist/compiled/jsmap.js", "dist/compiled/dense.js", "web/bench.js"]) {
    vm.runInThisContext(fs.readFileSync(path.join(root, f), "utf8"), { filename: f });
}
const { Bench, SparseMapVariants } = globalThis;

let seed = 1;
const rnd = (n) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) % n;

// The model: a Map from key to value id, with the original's semantics.
function apply(model, name, args) {
    const keys = [...model.keys()].sort((a, b) => a - b);
    const rebuild = (f) => { const next = new Map(); for (const k of keys) { const r = f(k); if (r !== null) next.set(r, model.get(k)); } return next; };
    switch (name) {
        case "set": model.set(args[0], args[1]); return model;
        case "remove": model.delete(args[0]); return model;
        case "clear": return new Map();
        case "usc": for (const k of args[0]) model.set(k, true); return model;
        case "vsc": return rebuild((k) => (k >= args[0] && k <= args[1] ? null : k));
        case "splice": {
            const [start, length] = args;
            if (!keys.length || start > keys[keys.length - 1]) return model;
            return rebuild((k) => (k < start ? k : k < start + length ? null : k - length));
        }
        case "shift": {
            const [position, delta] = args;
            if (!delta || !keys.length || !keys.some((k) => k >= position)) return model;
            const next = new Map();
            for (const k of keys) if (k < position) next.set(k, model.get(k));
            for (const k of keys) if (k >= position) next.set(k + delta, model.get(k));
            return next;
        }
    }
    return model;
}

const iterations = +(process.argv[2] ?? 300);
let failures = 0;
for (let it = 0; it < iterations; it++) {
    const mapCount = 1 + rnd(4), span = [20, 200, 3000][rnd(3)], ops = [];
    let models = Array.from({ length: mapCount }, () => new Map()), values = 0;
    for (let i = 0; i < 400; i++) {
        const m = rnd(mapCount), k = rnd(span), roll = rnd(100);
        let op;
        if (roll < 30) op = ["set", m, k, rnd(10) ? { v: values++ } : null];
        else if (roll < 40) op = ["shift", m, k, 1 + rnd(5)];
        else if (roll < 50) op = k > 0 ? ["shift", m, k, -1 - rnd(Math.min(k, span >> 2))] : ["get", m, k];
        else if (roll < 56) op = ["splice", m, k, 1 + rnd(20)];
        else if (roll < 62) op = ["remove", m, k];
        else if (roll < 65) op = ["vsc", -1, { m }, k, k + rnd(30)];
        else if (roll < 66) op = ["clear", m];
        else if (roll < 67) op = ["usc", -1, { m }, [rnd(span), rnd(span)]];
        else if (roll < 75) op = ["get", m, k];
        else if (roll < 80) op = ["wsc", -1, { m }, k, rnd(2) === 0];
        else if (roll < 84) op = ["NA", -1, { m }, k];
        else if (roll < 88) op = ["xsc", -1, { m }, k, true];
        else if (roll < 91) op = ["tsc", -1, { m }, k, rnd(2) ? true : null];
        else if (roll < 93) op = ["dIn", m, k];
        else if (roll < 95) op = ["slice", m, k, k + rnd(50)];
        else if (roll < 97) op = ["ysc", -1, { m }, { m: rnd(mapCount) }, null];
        else op = [["Fd", "lb", "size"][rnd(3)], m];
        ops.push(op);
        const self = op[1] >= 0 ? op[1] : op[2].m, args = (op[1] >= 0 ? op.slice(2) : op.slice(3)).map((a) => (a && typeof a === "object" && "v" in a ? a.v : a));
        if (op[0] === "set" && args[1] === null) args[1] = null;
        models[self] = apply(models[self], op[0], args);
    }
    const final = models.map((model) => {
        const k = [...model.keys()].sort((a, b) => a - b);
        return { k, v: k.map((key) => { const v = model.get(key); return v === null || v === true ? v : { v }; }) };
    });
    const P = Bench.decode({ ops, snaps: {}, final, values });
    const sinks = {};
    for (const name of Bench.variants()) {
        const V = SparseMapVariants[name], h = V.prepare(P.maps, P.snap.map, P.snap.key, P.snap.value);
        sinks[name] = V.run(h, P.ops.code, P.ops.map, P.ops.a, P.ops.b, P.ops.value, P.ops.other);
        const bad = V.validate(h, P.fin.count, P.fin.key, P.fin.value);
        if (bad) { failures++; console.log(`iteration ${it}: ${name} ends with ${bad} of ${mapCount} maps unlike the model`); }
    }
    if (new Set(Object.values(sinks)).size > 1) { failures++; console.log(`iteration ${it}: checksums differ`, sinks); }
}
console.log(failures ? `${failures} failures` : `${iterations} random traces: every variant matches the model`);
process.exitCode = failures ? 1 : 0;
