import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Two levels up from this file, whether it runs from src/app/ or dist/app/. */
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Where scripts/package.sh puts Chrome for Testing's chrome-headless-shell in a
 * package (and the AppImage). Given to HeadlessBrowser.launch as
 * bundledExecutablePath: used when it exists and no other Chrome is asked for.
 */
export const BUNDLED_CHROME = join(packageRoot, "browsers", "chrome-headless-shell-linux64", "chrome-headless-shell");
