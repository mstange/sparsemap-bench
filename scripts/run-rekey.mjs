// Runs rekey/index.html in each browser through WebDriver and prints each
// run's summary, then each browser's average and its ratio to the last one's.
//   node scripts/run-rekey.mjs [firefox,chrome] [runs] [query...]
// Each query (e.g. "shapes=0&fixed=true") is run in every browser, in a fresh
// session per run.
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.join(import.meta.dirname, "..");
const topsitebench = process.env.TOPSITEBENCH || path.join(root, "../topsitebench");
const { Driver } = await import(pathToFileURL(path.join(topsitebench, "packages/tools/browser/webdriver.mjs")).href);
const browsers = (process.argv[2] ?? "firefox,chrome").split(",");
const runs = +(process.argv[3] ?? 3);
const queries = process.argv.length > 4 ? process.argv.slice(4) : [""];
const page = pathToFileURL(path.join(root, "rekey/index.html")).href;

for (const query of queries) {
    const trimmed = {};
    for (let run = 0; run < runs; run++) {
        for (const browser of browsers) {
            const driver = await Driver.start(browser);
            let s;
            try {
                s = await driver.newSession({ headless: true });
                await s.navigate(page + "?" + query);
                let r = null;
                for (let i = 0; i < 1200 && !r; i++) {
                    r = await s.execute("return window.__auto || null");
                    if (!r) await new Promise((x) => setTimeout(x, 250));
                }
                if (!r) throw new Error(`${browser} didn't finish`);
                (trimmed[browser] ??= []).push(r.trimmedMs);
                console.log(`${query || "defaults"} ${browser}: ${r.summary}`);
            } finally {
                await s?.quit();
                driver.kill();
            }
        }
    }
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`${query || "defaults"}: ` + browsers.map((b) => `${b} ${avg(trimmed[b]).toFixed(2)} ms (${(avg(trimmed[b]) / avg(trimmed[browsers.at(-1)])).toFixed(2)}x)`).join(", "));
}
process.exit(0);
