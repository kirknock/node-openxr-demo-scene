#!/usr/bin/env node
/**
 * The package's command (bin: node-openxr-demo-scene): picks the OpenXR
 * runtime, then runs the app (main.ts) from the package folder.
 *
 * Usage: node-openxr-demo-scene [--runtime wivrn|monado|<manifest.json>]
 *          [--renderer webgl2|webgpu] [--passthrough] [--frames N]
 *
 * OpenXR runtime, first match wins (the same rules as scripts/target/run.sh):
 *   --runtime wivrn|monado|<file>  ->  XR_RUNTIME_JSON (already set)  ->
 *   the system's active runtime (~/.config/openxr/1, /etc/xdg/openxr/1)  ->
 *   Monado's manifest. Symlinks are resolved (manifests use library paths
 *   relative to their real location) and a manifest whose runtime library
 *   is missing is skipped. XR_PROFILE defaults to perf, as in run.sh.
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

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const HELP = `Usage: node-openxr-demo-scene [options]

Runs the Babylon.js WebXR demo scene on an OpenXR runtime (Linux, Node.js 24+).

Options:
  --runtime wivrn|monado|<file>  OpenXR runtime manifest (default: XR_RUNTIME_JSON,
                                 then the system's active runtime, then Monado)
  --renderer webgl2|webgpu       renderer (default webgl2)
  --passthrough                  ask for passthrough (AR) if the device offers it
  --frames N                     stop after N frames (default 0: until Ctrl+C)
  --version                      print the version
  --help                         print this help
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

function namedRuntime(name: "wivrn" | "monado"): string | undefined {
  const shareDirs = ["/usr/share/openxr/1", "/usr/local/share/openxr/1", join(homedir(), ".local/share/openxr/1")];
  return firstUsable(shareDirs.map((dir) => join(dir, `openxr_${name}.json`)));
}

function fail(message: string): never {
  console.error(`[cli] ${message}`);
  process.exit(1);
}

/** Picks the runtime manifest; returns it and where it came from. */
function chooseRuntime(runtimeArg: string | undefined): { manifest: string; source: string } {
  if (runtimeArg !== undefined) {
    // A relative manifest path is the user's, relative to where they ran the command.
    const manifest = runtimeArg === "wivrn" || runtimeArg === "monado" ? namedRuntime(runtimeArg) : usableManifest(resolve(runtimeArg));
    if (manifest === undefined) fail(`runtime '${runtimeArg}' not found or its library is missing`);
    return { manifest, source: `--runtime ${runtimeArg}` };
  }
  const fromEnv = process.env.XR_RUNTIME_JSON;
  if (fromEnv !== undefined && fromEnv !== "") {
    const manifest = usableManifest(resolve(fromEnv));
    if (manifest === undefined) fail(`XR_RUNTIME_JSON=${fromEnv} is not usable (missing file or runtime library)`);
    return { manifest, source: "XR_RUNTIME_JSON" };
  }
  const configHome = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  const active = firstUsable([join(configHome, "openxr/1/active_runtime.json"), "/etc/xdg/openxr/1/active_runtime.json"]);
  if (active !== undefined) return { manifest: active, source: "system active runtime" };
  const monado = namedRuntime("monado");
  if (monado !== undefined) return { manifest: monado, source: "Monado fallback" };
  fail("no usable OpenXR runtime manifest found (try --runtime <file.json>)");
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

  // --runtime is the command's own; the rest goes on to main.ts.
  let runtimeArg: string | undefined;
  const appArgs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--runtime") runtimeArg = args[++i] ?? fail("--runtime needs a value");
    else if (arg.startsWith("--runtime=")) runtimeArg = arg.slice("--runtime=".length);
    else appArgs.push(arg);
  }

  const { manifest, source } = chooseRuntime(runtimeArg);
  process.env.XR_RUNTIME_JSON = manifest;
  process.env.XR_PROFILE ??= "perf";
  console.log(`[cli] runtime: ${manifest} (${source}), XR_PROFILE=${process.env.XR_PROFILE}`);

  process.argv = [process.argv[0]!, process.argv[1]!, ...appArgs];
  process.chdir(packageRoot);
  return import("./main.js");
}

main().catch((err: unknown) => fail(`FAILED: ${String(err)}`));
