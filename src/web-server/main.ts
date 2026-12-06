/**
 * Runs the web server on its own, without XR: to look at the built pages in a
 * normal browser.
 *
 * Usage: npm run web:start [-- --web-port N] [--web-host 0.0.0.0]
 */
import { argInt } from "@kirknock/node-openxr-core/args.js";
import { DEFAULT_PORT, pageUrl, startWebServer } from "./server.js";

const hostFlag = process.argv.indexOf("--web-host");
const server = await startWebServer({
  port: argInt("web-port", DEFAULT_PORT),
  host: hostFlag !== -1 ? process.argv[hostFlag + 1] : undefined,
});
console.log(`[web] pages: ${["/keyboard", "/table", "/test"].map((path) => pageUrl(server.url, path)).join(" ")}`);
const stop = (): void => {
  server.close().finally(() => process.exit(0));
};
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
