#!/usr/bin/env node
/**
 * The package's command (bin: node-openxr-demo-scene): picks the OpenXR
 * runtime, then runs the app (main.ts) from the package folder.
 *
 * Usage: node-openxr-demo-scene [--config <file>]
 *
 * The frame count, the renderer, passthrough, the PC's keyboard and mouse and
 * the panes are set in the config file ("frames", "env.renderer",
 * "env.passthrough", "inputs", "headlessBrowser", "videoPanes"), not by options.
 *
 * The config file (config/config.ts) is loaded first, before the runtime is
 * picked; a relative --config path is relative to where the command is run.
 * A missing default file is created with the defaults. main.ts gets the file
 * as an absolute --config and reads it again.
 *
 * OpenXR runtime, first match wins (the same rules as scripts/target/run.sh):
 *   XR_RUNTIME_JSON (already set)  ->
 *   the system's active runtime (~/.config/openxr/1, /etc/xdg/openxr/1)  ->
 *   Monado's manifest. Symlinks are resolved (manifests use library paths
 *   relative to their real location) and a manifest whose runtime library
 *   is missing is skipped. The profile and the other XR_* settings come from
 *   the config file's "env".
 *
 * The working directory becomes the package folder before main.ts is
 * imported: assets/ (the helmet, the sign's font) and mirror/ (read by
 * node-openxr-core's platform/mirror.ts when it loads) are relative to it, and
 * the command is run from anywhere (npx, a global install).
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG_ENV, defaultConfigPath, loadConfig, rejectUnknownOptions } from "./config/config.js";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const HELP = `Usage: node-openxr-demo-scene [options]

Runs the Babylon.js WebXR demo scene with headless browser panes on an OpenXR
runtime (Linux, Node.js 24+).

Options:
  --config <file>                settings file (default: ${CONFIG_ENV},
                                 then ${defaultConfigPath(process.env)})
  --version                      print the version
  --help                         print this help

Everything else is set in the config file: "frames" (0 = until Ctrl+C),
"env.renderer" (webgl2 | webgpu), "env.passthrough", "inputs": "noInputs" (panes
take the controllers only, not the keyboard and mouse read from /dev/input),
"grabInputs" (take them exclusively while running; Ctrl+C on the keyboard still
quits), "keyboardSwitcher" (X11 | gnome | kdeplasma | sway | hyprland | dummy), and
"headlessBrowser": "isEnabled" (false: no web server, headless browser or panes),
"webPort" (default 5180; if taken, the next free one), "webHost" (default
127.0.0.1; 0.0.0.0 for other devices), "webUrl" (show the pages of a server
already running there, e.g. npm run web:dev: http://localhost:5173), and
"videoPanes": "decoder" (auto | vaapi | nvdec | software), "vaapiDevice" and
"feeds" (phones running xrcam, one pane each; none: no video panes).
The OpenXR runtime is the manifest in XR_RUNTIME_JSON, else the system's active
runtime, else Monado.
`;

/** The resolved manifest path if the file exists and so does its runtime library. */
function usableManifest(file: string): string | undefined {
  if (file === "" || !existsSync(file)) return undefined;
  let real: string;
  let lib: unknown;
  try {
    real = realpathSync(file);
    lib = (JSON.parse(readFileSync(real, "utf8")) as { runtime?: { library_path?: unknown } }).runtime?.library_path;
  } catch {
    return undefined;
  }
  if (typeof lib !== "string" || lib === "") return undefined;
  if (lib.startsWith("/")) return existsSync(lib) ? real : undefined;
  if (lib.includes("/")) return existsSync(join(dirname(real), lib)) ? real : undefined;
  return real; // a bare library name: resolved by the dynamic loader
}

function firstUsable(candidates: readonly string[]): string | undefined {
  for (const candidate of candidates) {
    const found = usableManifest(candidate);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Monado's manifest from the usual install places. */
function monadoRuntime(): string | undefined {
  const shareDirs = ["/usr/share/openxr/1", "/usr/local/share/openxr/1", join(homedir(), ".local/share/openxr/1")];
  return firstUsable(shareDirs.map((dir) => join(dir, "openxr_monado.json")));
}

function fail(message: string): never {
  console.error(`[cli] ${message}`);
  process.exit(1);
}

/** Picks the runtime manifest; returns it and where it came from. */
function chooseRuntime(): { manifest: string; source: string } {
  const fromEnv = process.env.XR_RUNTIME_JSON;
  if (fromEnv !== undefined && fromEnv !== "") {
    const manifest = usableManifest(resolve(fromEnv));
    if (manifest === undefined) fail(`XR_RUNTIME_JSON=${fromEnv} is not usable (missing file or runtime library)`);
    return { manifest, source: "XR_RUNTIME_JSON" };
  }
  const configHome = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  const active = firstUsable([join(configHome, "openxr/1/active_runtime.json"), "/etc/xdg/openxr/1/active_runtime.json"]);
  if (active !== undefined) return { manifest: active, source: "system active runtime" };
  const monado = monadoRuntime();
  if (monado !== undefined) return { manifest: monado, source: "Monado fallback" };
  fail("no usable OpenXR runtime manifest found (set XR_RUNTIME_JSON to one)");
}

function main(): Promise<unknown> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(HELP);
    process.exit(0);
  }
  if (args.includes("--version")) {
    const { version } = JSON.parse(readFileSync(join(packageRoot, "package.json"), "utf8")) as { version: string };
    console.log(version);
    process.exit(0);
  }

  // Before anything else, and before the chdir below.
  let loaded: ReturnType<typeof loadConfig>;
  try {
    rejectUnknownOptions(args);
    loaded = loadConfig(args, process.env);
  } catch (err) {
    fail(`config: ${err instanceof Error ? err.message : String(err)}`);
  }

  // main.ts gets the config file as an absolute --config (it exists now, created if it was missing).
  if (loaded.created) console.log(`[cli] config: created ${loaded.file} with the defaults`);
  const appArgs = ["--config", loaded.file];

  const { manifest, source } = chooseRuntime();
  process.env.XR_RUNTIME_JSON = manifest;
  console.log(`[cli] runtime: ${manifest} (${source}), profile: ${loaded.config.env.profile} (config)`);

  process.argv = [process.argv[0]!, process.argv[1]!, ...appArgs];
  process.chdir(packageRoot);
  return import("./main.js");
}

main().catch((err: unknown) => fail(`FAILED: ${String(err)}`));
