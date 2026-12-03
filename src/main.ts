/**
 * Entry point: start the node-openxr platform (OpenXR session, the renderer on it,
 * navigator.xr, document/canvas/XMLHttpRequest), then load the app, a plain
 * browser-style Babylon.js WebXR program, and give it the platform's canvas.
 *
 * Usage: npm run dev [-- --frames N] [--passthrough] [--renderer webgl2|webgpu]
 *   --frames 0 runs until the session ends (Ctrl+C).
 * Environment: XR_RUNTIME_JSON (OpenXR loader) and the XR_* variables of
 * @kirknock/node-openxr-core's config/config.ts.
 */
import { logRunSummary } from "@kirknock/node-openxr-core/platform/node-xr.js";
import { parseRenderer, xrEnv, xrEnvDebug } from "@kirknock/node-openxr-core/config/config.js";
import { logger } from "@kirknock/node-openxr-core/log.js";
import { argInt } from "@kirknock/node-openxr-core/args.js";

const mainLog = logger("main");

async function main(): Promise<void> {
  const frames = argInt("frames", 0);
  const env = xrEnv(process.env, xrEnvDebug(process.env));
  const rendererFlag = process.argv.indexOf("--renderer");
  const renderer = rendererFlag !== -1 ? parseRenderer(process.argv[rendererFlag + 1] ?? "(missing)") : env.renderer;
  mainLog.info(`renderer: ${renderer}`);
  const options = { passthrough: process.argv.includes("--passthrough"), env };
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
