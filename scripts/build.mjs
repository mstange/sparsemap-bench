// Builds the page into dist/, a self-contained site to open locally or upload as is: index.html,
// web/, data/, the variants' Java source, and every variant compiled with Bazel (J2CL, then
// Closure ADVANCED) into dist/compiled/<variant>.js. --pretty also writes
// dist/compiled/pretty/<variant>.js: the same compilation with readable names (Closure's --debug),
// for reading.
//   node scripts/build.mjs [--pretty]
// Needs bazelisk and JDK 21 (default Homebrew openjdk@21; override with SPARSEMAP_JAVA_HOME).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.join(import.meta.dirname, "..");
const dist = path.join(root, "dist");
const javaHome = process.env.SPARSEMAP_JAVA_HOME || "/opt/homebrew/opt/openjdk@21";
const variants = [...fs.readFileSync(path.join(root, "BUILD"), "utf8").match(/VARIANTS = \[([^\]]*)\]/)[1].matchAll(/"(\w+)"/g)].map((m) => m[1]);

function bazel(args) {
    return execFileSync("bazel", [args[0], `--repo_env=JAVA_HOME=${javaHome}`, ...args.slice(1)], {
        cwd: root,
        env: { ...process.env, JAVA_HOME: javaHome },
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
    });
}

function compile(suffix) {
    bazel(["build", ...variants.map((v) => `//:${v}${suffix}`)]);
    const bin = bazel(["info", "bazel-bin"]).trim();
    return variants.map((v) => [v, fs.readFileSync(path.join(bin, `${v}${suffix}.js`), "utf8").replace(/\n\/\/# sourceMappingURL=.*\n?$/, "\n")]);
}

function write(outDir, bundles) {
    fs.mkdirSync(outDir, { recursive: true });
    for (const [v, js] of bundles) {
        fs.writeFileSync(path.join(outDir, `${v}.js`), js);
        console.log(`${path.relative(root, path.join(outDir, `${v}.js`))} ${(js.length / 1024).toFixed(1)} KB`);
    }
}

const bundles = compile("");
const pretty = process.argv.includes("--pretty") ? compile("_pretty") : null;

fs.rmSync(dist, { recursive: true, force: true });
for (const f of ["index.html", "web", "data"]) {
    fs.cpSync(path.join(root, f), path.join(dist, f), { recursive: true });
}
for (const v of variants) {
    const f = `variants/${v}/sparsemap/SparseMap.java`;
    fs.cpSync(path.join(root, f), path.join(dist, f));
}
write(path.join(dist, "compiled"), bundles);
if (pretty) {
    write(path.join(dist, "compiled/pretty"), pretty);
}
