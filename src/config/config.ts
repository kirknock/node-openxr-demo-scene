/**
 * The demo scene's settings, kept as a JSON file:
 *
 *   { "name": "node-openxr-demo-scene", "frames": 0, "isFloorVisible": true, "inputs": { ... }, "headlessBrowser": { ... },
 *     "videoPanes": { ... }, "env": { "renderer": "webgl2", ... } }
 *
 * Which file, first match wins:
 *   --config <file>  ->  NODE_OPENXR_APP_CONFIG  ->
 *   $XDG_CONFIG_HOME/node-openxr-demo-scene/config.json (~/.config/... by default).
 * A missing file at the default place is created with the defaults on start
 * (so there is a file to edit); a missing file that was named (flag or
 * variable) is an error. A field left out of the file keeps its default; a
 * field of the wrong type or a frames count that isn't a whole number from 0
 * is an error; a field the app doesn't know is ignored. The sections: "inputs" (the PC's keyboards and
 * mice) is @kirknock/node-openxr-headless's config/inputs-config.ts,
 * "headlessBrowser" (the panes and their web server) its
 * config/headless-browser-config.ts, "videoPanes" (phones' camera feeds as
 * panes) @kirknock/node-openxr-video-source's VideoPaneConfig
 * (src/video-source/videoPaneConfig.ts) and "env" (node-openxr-core's XrEnv)
 * core's config/xr-env-config.ts.
 *
 * Nothing here keeps what it loaded: the entry point calls loadConfig() and
 * passes the Config to whatever needs it. cli.ts loads it first (so a bad file
 * fails before the runtime is picked) and hands main.ts the file it found as an
 * absolute --config. This module imports only node: built-ins, its sections'
 * modules and core's config/xr-env-config.ts (which loads nothing of the
 * platform), so it is safe to load before the platform.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { ConfigJson } from "./config-json.js";
import { XrEnvConfig } from "@kirknock/node-openxr-core/config/xr-env-config.js";
import { HeadlessBrowserConfig } from "@kirknock/node-openxr-headless/config/headless-browser-config.js";
import { InputsConfig } from "@kirknock/node-openxr-headless/config/inputs-config.js";
import { VideoPaneConfig } from "../video-source/videoPaneConfig.js";

/** The fields that are plain values (the sections have classes of their own). */
type ScalarFields = Omit<ConfigJson, "inputs" | "headlessBrowser" | "videoPanes" | "env">;

/** The environment variable naming the config file. */
export const CONFIG_ENV = "NODE_OPENXR_APP_CONFIG";

const DEFAULTS: Readonly<ScalarFields> = { name: "node-openxr-demo-scene", frames: 0, isFloorVisible: true };

/** Fields that must be whole numbers from 0. */
const COUNTS: ReadonlySet<keyof ScalarFields> = new Set(["frames"]);

/** One field of a parsed file: undefined if left out, an error if of the wrong type or out of range. */
function field<K extends keyof ScalarFields>(json: Record<string, unknown>, key: K, source: string): ScalarFields[K] | undefined {
  const value = json[key];
  if (value === undefined) return undefined;
  const expected = typeof DEFAULTS[key];
  if (typeof value !== expected) throw new Error(`${source}: "${key}" must be a ${expected}, got ${JSON.stringify(value)}`);
  if (COUNTS.has(key) && !(Number.isInteger(value) && (value as number) >= 0)) {
    throw new Error(`${source}: "${key}" must be a whole number from 0, got ${JSON.stringify(value)}`);
  }
  return value as ScalarFields[K];
}

export class Config implements ConfigJson {
  name: string;
  frames: number;
  isFloorVisible: boolean;
  inputs: InputsConfig;
  headlessBrowser: HeadlessBrowserConfig;
  videoPanes: VideoPaneConfig;
  env: XrEnvConfig;

  constructor(fields: Partial<ScalarFields> & { inputs?: InputsConfig; headlessBrowser?: HeadlessBrowserConfig; videoPanes?: VideoPaneConfig; env?: XrEnvConfig } = {}) {
    this.name = fields.name ?? DEFAULTS.name;
    this.frames = fields.frames ?? DEFAULTS.frames;
    this.isFloorVisible = fields.isFloorVisible ?? DEFAULTS.isFloorVisible;
    this.inputs = fields.inputs ?? new InputsConfig();
    this.headlessBrowser = fields.headlessBrowser ?? new HeadlessBrowserConfig();
    this.videoPanes = fields.videoPanes ?? new VideoPaneConfig();
    this.env = fields.env ?? new XrEnvConfig();
  }

  /** A config from a parsed JSON value; `source` (the file) names it in errors. */
  static fromJSON(value: unknown, source = "config"): Config {
    if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${source}: expected a JSON object`);
    const json = value as Record<string, unknown>;
    return new Config({
      name: field(json, "name", source),
      frames: field(json, "frames", source),
      isFloorVisible: field(json, "isFloorVisible", source),
      inputs: json.inputs === undefined ? undefined : InputsConfig.fromJSON(json.inputs, `${source}: inputs`),
      headlessBrowser:
        json.headlessBrowser === undefined ? undefined : HeadlessBrowserConfig.fromJSON(json.headlessBrowser, `${source}: headlessBrowser`),
      videoPanes: json.videoPanes === undefined ? undefined : VideoPaneConfig.fromJSON(json.videoPanes, `${source}: videoPanes`),
      env: json.env === undefined ? undefined : XrEnvConfig.fromJSON(json.env, `${source}: env`),
    });
  }

  /** Reads and checks a config file. */
  static load(file: string): Config {
    let value: unknown;
    try {
      value = JSON.parse(readFileSync(file, "utf8"));
    } catch (err) {
      throw new Error(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    }
    return Config.fromJSON(value, file);
  }

  /** Called by JSON.stringify: exactly the file's fields. */
  toJSON(): ConfigJson {
    return {
      name: this.name,
      frames: this.frames,
      isFloorVisible: this.isFloorVisible,
      inputs: this.inputs.toJSON(),
      headlessBrowser: this.headlessBrowser.toJSON(),
      videoPanes: this.videoPanes.toJSON(),
      env: this.env.toJSON(),
    };
  }

  /** Writes the config as a file, creating its folder. */
  save(file: string): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(this, null, 2)}\n`);
  }
}

/** $XDG_CONFIG_HOME/node-openxr-demo-scene/config.json. */
export function defaultConfigPath(env: NodeJS.ProcessEnv): string {
  const configHome = env.XDG_CONFIG_HOME || join(homedir(), ".config");
  return join(configHome, "node-openxr-demo-scene", "config.json");
}

/** Which config file to read, where that came from, and whether it must exist. */
export function configPath(args: readonly string[], env: NodeJS.ProcessEnv): { file: string; source: string; required: boolean } {
  const i = args.findIndex((arg) => arg === "--config" || arg.startsWith("--config="));
  if (i !== -1) {
    const value = args[i] === "--config" ? args[i + 1] : args[i]!.slice("--config=".length);
    if (value === undefined || value === "") throw new Error("--config needs a file");
    return { file: resolve(value), source: "--config", required: true };
  }
  const fromEnv = env[CONFIG_ENV];
  if (fromEnv !== undefined && fromEnv !== "") return { file: resolve(fromEnv), source: CONFIG_ENV, required: true };
  return { file: defaultConfigPath(env), source: "default", required: false };
}

/** An error for any argument but --config <file> (or --config=<file>): everything else is set in the config file. */
export function rejectUnknownOptions(args: readonly string[]): void {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--config") i++;
    else if (!arg.startsWith("--config=")) throw new Error(`unknown option ${arg}: only --config <file> is taken, everything else is set in the config file`);
  }
}

export interface LoadedConfig {
  config: Config;
  file: string;
  source: string;
  /** True when the default file did not exist and was just written with the defaults. */
  created: boolean;
}

/** Finds and reads the config file; a missing default file is written with the defaults first. */
export function loadConfig(args: readonly string[], env: NodeJS.ProcessEnv): LoadedConfig {
  const { file, source, required } = configPath(args, env);
  if (!existsSync(file)) {
    if (required) throw new Error(`config file ${file} (${source}) not found`);
    const config = new Config();
    try {
      config.save(file);
    } catch (err) {
      throw new Error(`cannot create the default config file ${file}: ${err instanceof Error ? err.message : String(err)}`);
    }
    return { config, file, source, created: true };
  }
  return { config: Config.load(file), file, source, created: false };
}
