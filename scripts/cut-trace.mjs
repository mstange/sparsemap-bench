// Cuts a recorded trace into the operations from index `from` to index `to` (exclusive), with
// snapshots and final states computed by replaying it through a model of the map. Checks first
// that the model, run over the whole trace, ends with every map in the recorded state.
//   node scripts/cut-trace.mjs in.json from to keystrokes out.json [label]
// The snippet records helpers (NA, wsc, tsc, xsc) as plain gets, so only these operations change
// a map: set, remove, clear, shift and splice.
import fs from "node:fs";

const [input, from, to, keystrokes, output, label] = process.argv.slice(2);
const T = JSON.parse(fs.readFileSync(input, "utf8"));
if (T.created && T.created.length) throw new Error("traces with maps created during recording aren't supported");

function apply(model, op) {
    const [name, m, a, b] = op;
    const map = model[m];
    const keys = () => [...map.keys()].sort((x, y) => x - y);
    switch (name) {
        case "set": map.set(a, b); break;
        case "remove": map.delete(a); break;
        case "clear": model[m] = new Map(); break;
        case "shift": {
            if (!b || !map.size) break;
            const next = new Map();
            for (const k of keys()) next.set(k >= a ? k + b : k, map.get(k));
            model[m] = next;
            break;
        }
        case "splice": {
            const ks = keys();
            if (!ks.length || a > ks[ks.length - 1]) break;
            const next = new Map();
            for (const k of ks) if (k < a) next.set(k, map.get(k)); else if (k >= a + b) next.set(k - b, map.get(k));
            model[m] = next;
            break;
        }
        case "get": case "Fd": case "dIn": case "lb": case "size": break;
        default: throw new Error(`operation ${name} isn't supported`);
    }
}
const state = (map) => {
    const k = [...map.keys()].sort((x, y) => x - y);
    return { k, v: k.map((key) => map.get(key)) };
};

const start = T.final.map((_, i) => new Map(T.snaps[i] ? T.snaps[i].k.map((k, j) => [k, T.snaps[i].v[j]]) : []));
const model = start.map((m) => new Map(m));
let snaps = null, final = null;
for (let i = 0; i <= T.ops.length; i++) {
    if (i === +from) snaps = model.map(state);
    if (i === +to) final = model.map(state);
    if (i < T.ops.length) apply(model, T.ops[i]);
}
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
const wrong = model.map(state).filter((s, i) => !same(s, T.final[i])).length;
if (wrong) throw new Error(`the model ends with ${wrong} maps unlike the recording`);

const out = {
    meta: { ...T.meta, keystrokes: +keystrokes, label: label || undefined, cutFrom: { ops: [+from, +to], of: T.ops.length } },
    ops: T.ops.slice(+from, +to),
    snaps: Object.fromEntries(snaps.map((s, i) => [i, s]).filter(([, s]) => s.k.length)),
    final,
    values: T.values,
};
fs.writeFileSync(output, JSON.stringify(out));
console.log(`${output}: ${out.ops.length} operations, ${keystrokes} keystrokes, ${(fs.statSync(output).size / 1e6).toFixed(1)} MB`);
