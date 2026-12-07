/**
 * Entry point: start the web server with the panes' pages (src/web-server)
 * and read the PC's keyboard and mouse for them (@kirknock/node-openxr-headless/hw-inputs), then
 * the node-openxr platform (OpenXR session, the renderer on it,
 * navigator.xr, document/canvas/XMLHttpRequest), then load the app, a plain
 * browser-style Babylon.js WebXR program, and give it the platform's canvas.
 *
 * Usage: npm run dev [-- --config <file>]
 *   --config: the settings file (src/config/config.ts). It sets the frame count
 *     ("frames", 0 = until the session ends), the floor, the PC's keyboard and
 *     mouse and the keyboard switcher ("inputs"), the panes and their web server
 *     ("headlessBrowser"), the phones' camera feeds shown as panes
 *     ("videoPanes", src/video-source), the renderer ("env.renderer") and passthrough
 *     ("env.passthrough"); there are no options for them.
 *   "headlessBrowser": "webPort" / "webHost" are where the web server listens
 *     (default 127.0.0.1, port 5180 or, if taken, the next free one; the panes
 *     get the address it got). A non-empty "webUrl": the panes show the pages
 *     of a server already running there, such as `npm run web:dev`
 *     (http://localhost:5173), and none is started. "isEnabled": false: no web
 *     server, no headless browser, no panes.
 * Environment: XR_RUNTIME_JSON (OpenXR loader). The XR_* settings of
 * @kirknock/node-openxr-core come from the config file's "env"
 * (core's config/xr-env-config.ts), not from XR_* variables.
 */
import { logRunSummary } from "@kirknock/node-openxr-core/platform/node-xr.js";
import { logger } from "@kirknock/node-openxr-core/log.js";
import { createKeyboardSwitcher, LayoutSwitcherSource, openPhysicalInput } from "@kirknock/node-openxr-headless/hw-inputs/index.js";
import { loadConfig, rejectUnknownOptions } from "./config/config.js";
import { describeVideoPanes, startVideoPanes, type VideoPanes } from "./video-source/index.js";
import { startWebServer, type WebServer } from "./web-server/server.js";

const mainLog = logger("main");

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  rejectUnknownOptions(args);
  const { config, file, source, created } = loadConfig(args, process.env);
  const { inputs: inputsConfig, headlessBrowser } = config;
  mainLog.info(`config: ${file} (${source}${created ? ", created with the defaults" : ""}) name=${config.name} isFloorVisible=${config.isFloorVisible}`);
  const { frames, env } = config;
  const { renderer } = env;
  mainLog.info(`renderer: ${renderer}, passthrough: ${env.passthrough}, frames: ${frames === 0 ? "until stopped" : frames}`);
  const panes = headlessBrowser.isEnabled;
  mainLog.info(
    `headlessBrowser: isEnabled=${panes} webPort=${headlessBrowser.webPort} webHost=${headlessBrowser.webHost} webUrl=${JSON.stringify(headlessBrowser.webUrl)}`,
  );
  mainLog.info(
    `inputs: noInputs=${inputsConfig.noInputs} grabInputs=${inputsConfig.grabInputs} ignoreDevices=${JSON.stringify(inputsConfig.ignoreDevices)} keyboardSwitcher=${inputsConfig.keyboardSwitcher}`,
  );
  mainLog.info(`videoPanes: ${describeVideoPanes(config.videoPanes)}`);
  // A webUrl shows the pages of a server already running there; "" starts the app's own.
  const webServer: WebServer | null =
    panes && headlessBrowser.webUrl === "" ? await startWebServer({ port: headlessBrowser.webPort, host: headlessBrowser.webHost }) : null;
  const webUrl = panes ? (webServer?.url ?? headlessBrowser.webUrl) : undefined;
  const layoutSwitcher = await createKeyboardSwitcher(inputsConfig.keyboardSwitcher);
  // The panes follow the layout through this, with or without the PC's input; they never get the switcher.
  const keyboardLayout = new LayoutSwitcherSource(layoutSwitcher);
  // Only for the panes: without them nothing reads the PC's keyboard and mouse.
  const inputs = panes && !inputsConfig.noInputs ? await openPhysicalInput({ grab: inputsConfig.grabInputs, ignoreDevices: inputsConfig.ignoreDevices }) : null;
  // Passthrough comes with the env (the profile reads env.passthrough).
  const options = { env };
  // A run loads only its own renderer: a WebGL run never touches dawn.node, a WebGPU run never touches GL.
  const platform =
    renderer === "webgpu"
      ? await (await import("@kirknock/node-openxr-webgpu/platform.js")).startNodeXRWebGPU(options)
      : await (await import("@kirknock/node-openxr-webgl/platform.js")).startNodeXR(options);

  // The app is loaded only now: Babylon must see the platform's globals.
  const { startApp } = await import("./app/index.js");
  // Started once the scene is there; stopped before the platform shuts down.
  let videoPanes: Promise<VideoPanes | null> = Promise.resolve(null);
  const app = await startApp(platform.canvas, renderer, {
    isFloorVisible: config.isFloorVisible,
    webUrl,
    physicalInput: inputs !== null ? { source: inputs.source, grabbed: inputs.grabbed, owner: inputs.ownership } : undefined,
    // The virtual keyboard's layout button: the switcher tells its subscribers, as if the desktop had switched.
    onLayoutRequest: (layout) => layoutSwitcher.notifyLayoutChanged(layout),
    keyboardLayout,
    // What every virtual keyboard page is told when it asks.
    keyboardSettings: { layoutsToPreload: inputsConfig.layoutsToPreload, layoutDefault: inputsConfig.layoutDefault },
    onScene: (scene, xr) => {
      videoPanes = startVideoPanes(scene, xr, config.videoPanes);
    },
  });

  const stats = await platform.run(frames);
  logRunSummary(stats, app.controllers());
  // Stops the feeds' workers and connections.
  await (await videoPanes)?.dispose();
  // Releases a grab before anything else ends.
  await inputs?.close();
  keyboardLayout[Symbol.dispose]();
  layoutSwitcher[Symbol.dispose]();
  await platform.shutdown();
  await webServer?.close();
  process.exit(0);
}

main().catch((err: unknown) => {
  mainLog.error("FAILED:", err);
  process.exit(1);
});
