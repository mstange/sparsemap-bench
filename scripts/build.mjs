// Compiles every variant with Bazel (J2CL, then Closure ADVANCED) into dist/<variant>.js, which
// index.html loads. --pretty also writes dist/pretty/<variant>.js: the same compilation with
// readable names (Closure's --debug), for reading.
//   node scripts/build.mjs [--pretty]
// Needs bazelisk and JDK 21 (default Homebrew openjdk@21; override with SPARSEMAP_JAVA_HOME).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.join(import.meta.dirname, "..");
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

function build(outDir, suffix) {
    bazel(["build", ...variants.map((v) => `//:${v}${suffix}`)]);
    const bin = bazel(["info", "bazel-bin"]).trim();
    fs.mkdirSync(outDir, { recursive: true });
    for (const v of variants) {
        const js = fs.readFileSync(path.join(bin, `${v}${suffix}.js`), "utf8").replace(/\n\/\/# sourceMappingURL=.*\n?$/, "\n");
        fs.writeFileSync(path.join(outDir, `${v}.js`), js);
        console.log(`${path.relative(root, path.join(outDir, `${v}.js`))} ${(js.length / 1024).toFixed(1)} KB`);
    }
}

build(path.join(root, "dist"), "");
if (process.argv.includes("--pretty")) {
    build(path.join(root, "dist/pretty"), "_pretty");
}
