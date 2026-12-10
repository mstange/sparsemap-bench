// Runs index.html in Firefox and Chrome through WebDriver and saves each browser's results to
// web/results.js, which the page shows next to the browser that opened it.
//   node scripts/run.mjs [firefox,chrome]
// Uses topsitebench's WebDriver client (TOPSITEBENCH, default ../topsitebench).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.join(import.meta.dirname, "..");
const topsitebench = process.env.TOPSITEBENCH || path.join(root, "../topsitebench");
const { Driver } = await import(pathToFileURL(path.join(topsitebench, "packages/tools/browser/webdriver.mjs")).href);
const browsers = (process.argv[2] ?? "firefox,chrome").split(",");
const file = path.join(root, "web/results.js");
const load = () => JSON.parse(fs.readFileSync(file, "utf8").replace(/^[^{]*/, "").replace(/;\s*$/, ""));

for (const browser of browsers) {
    const driver = await Driver.start(browser);
    let s;
    try {
        s = await driver.newSession({ headless: true });
        await s.navigate(pathToFileURL(path.join(root, "index.html")).href + "?auto");
        let r = null;
        for (let i = 0; i < 600 && !r; i++) {
            r = await s.execute("return window.__auto || null");
            if (!r) await new Promise((x) => setTimeout(x, 500));
        }
        if (!r) throw new Error(`${browser} didn't finish in 5 minutes`);
        const k = r.replay.keystrokes;
        console.log(`${r.engine}: ` + Object.entries(r.replay.implementations).map(([v, x]) => `${v} ${((x.medianMs / k) * 1000).toFixed(0)} us${x.mismatchedMaps ? ` (${x.mismatchedMaps} maps wrong)` : ""}`).join(", "));
        const results = load();
        results.date = new Date().toISOString().slice(0, 10);
        results.engines[browser] = { name: r.engine, replay: r.replay, grid: r.grid };
        fs.writeFileSync(file, `// Written by scripts/run.mjs.\nvar RESULTS = ${JSON.stringify(results)};\n`);
    } finally {
        await s?.quit();
        driver.kill();
    }
}
