/* test-node.js — the entry point a checker looks for.
 *
 * The package is ESM (`"type": "module"`), so this file is ESM.
 *
 * The eight suites are `.cjs` and each prints its own count in its own words — "port test passed —
 * 8 assertions", and one of them ("smoke") prints no count at all. `npm test` runs them in a row and
 * prints eight lines nobody adds up, so the number in the README could not be checked against
 * anything. This runs the same eight, adds the counts, and prints the total in the fleet's shape.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SUITES = ["port.cjs", "pages.cjs", "campaign.cjs", "settings.cjs",
                "smoke.cjs", "world.cjs", "mods.cjs", "panel.cjs"];
let passed = 0, broke = 0;

for (const name of SUITES) {
  const run = spawnSync(process.execPath, [path.join(HERE, "tests", name)], { encoding: "utf8", timeout: 300000 });
  const out = String(run.stdout || "") + String(run.stderr || "");
  const m = /(\d+) assertions/.exec(out);
  if (m) passed += Number(m[1]);
  if (run.status !== 0) {
    broke++;
    console.error(name + " exited " + run.status);
    console.error(out.trim().split("\n").slice(-3).join("\n"));
  }
}
console.log("\n" + passed + " passed, " + broke + " failed");
process.exit(broke === 0 ? 0 : 1);
