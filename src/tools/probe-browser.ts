/**
 * Chrome check: launches Chrome through @kirknock/node-openxr-headless the way the app
 * does, opens a page and shuts down. Does not start the application. Run by
 * `./run.sh check` on the target, against the Chrome bundled in the package.
 *
 * Usage: npm run probe:browser
 */
import { logger } from "@kirknock/node-openxr-core/log.js";
import puppeteer from "puppeteer";
import { chromeExecutable, HeadlessBrowser } from "@kirknock/node-openxr-headless";
import { BUNDLED_CHROME } from "../app/bundled-chrome.js";

const log = logger("browser");

async function main(): Promise<void> {
  log.info(`chrome: ${chromeExecutable(undefined, BUNDLED_CHROME) ?? `${await puppeteer.executablePath()} (Puppeteer's download)`}`);
  {
    await using browser = await HeadlessBrowser.launch({ bundledExecutablePath: BUNDLED_CHROME });
    await (await browser.newPage()).close();
  }
  log.info("launched, opened a page and shut down: OK");
  process.exit(0);
}

main().catch((err: unknown) => {
  log.error("FAILED:", err);
  process.exit(1);
});
