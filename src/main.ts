/**
 * Entry point: start the node-openxr platform (OpenXR session, the renderer on it,
 * navigator.xr, document/canvas/XMLHttpRequest), then load the app, a plain
 * browser-style Babylon.js WebXR program, and give it the platform's canvas.
 *
 * Usage: npm run dev [-- --config <file>]
 *   --config: the settings file (src/config/config.ts). It sets the frame count
 *   ("frames", 0 = until the session ends), the renderer ("env.renderer") and
 *   passthrough ("env.passthrough"); there are no options for them.
 * Environment: XR_RUNTIME_JSON (OpenXR loader). The XR_* settings of
 * @kirknock/node-openxr-core come from the config file's "env"
 * (core's config/xr-env-config.ts), not from XR_* variables.
 */
import { logRunSummary } from "@kirknock/node-openxr-core/platform/node-xr.js";
import { logger } from "@kirknock/node-openxr-core/log.js";
import { loadConfig, rejectMovedOptions } from "./config/config.js";

const mainLog = logger("main");

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  rejectMovedOptions(args);
  const { config, file, source, created } = loadConfig(args, process.env);
  mainLog.info(`config: ${file} (${source}${created ? ", created with the defaults" : ""}) name=${config.name}`);
  const { frames, env } = config;
  const { renderer } = env;
  mainLog.info(`renderer: ${renderer}, passthrough: ${env.passthrough}, frames: ${frames === 0 ? "until stopped" : frames}`);
  // Passthrough comes with the env (the profile reads env.passthrough).
  const options = { env };
  // A run loads only its own renderer: a WebGL run never touches dawn.node, a WebGPU run never touches GL.
  const platform =
    renderer === "webgpu"
      ? await (await import("@kirknock/node-openxr-webgpu/platform.js")).startNodeXRWebGPU(options)
      : await (await import("@kirknock/node-openxr-webgl/platform.js")).startNodeXR(options);

  // The app is loaded only now: Babylon must see the platform's globals.
  const { startApp } = await import("./app/index.js");
  const app = await startApp(platform.canvas, renderer);

  const stats = await platform.run(frames);
  logRunSummary(stats, app.controllers());
  await platform.shutdown();
  process.exit(0);
}

main().catch((err: unknown) => {
  mainLog.error("FAILED:", err);
  process.exit(1);
});
