/**
 * Stamps build identity (git rev + timestamp) into build.json files that the
 * app reads AT RUNTIME next to the executing code (dist/build.json for
 * compiled runs, ./build.json for source/tsx runs). Unlike a live
 * `git rev-parse`, this identifies the BINARY — an updated checkout with an
 * unrebuilt dist/ is detected and reported as stale.
 *
 * Run automatically by `npm run build` (and safe to run any time).
 */
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

let rev = "unknown";
try {
  rev = execSync("git rev-parse --short HEAD", { cwd: root, stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim();
} catch {
  // not a git checkout
}

// Uncommitted work keeps HEAD (and thus rev) unchanged — mark it so the
// runtime version line can distinguish builds of the same rev.
let dirty = false;
try {
  dirty = execSync("git status --porcelain", { cwd: root, stdio: ["ignore", "pipe", "ignore"] })
    .toString()
    .trim().length > 0;
} catch {
  // not a git checkout
}

const stamp = { rev, dirty, builtAt: new Date().toISOString() };
const json = JSON.stringify(stamp, null, 2);

writeFileSync(resolve(root, "build.json"), json + "\n");
mkdirSync(resolve(root, "dist"), { recursive: true });
writeFileSync(resolve(root, "dist", "build.json"), json + "\n");
console.log(`build stamp: ${rev} (${stamp.builtAt})`);
