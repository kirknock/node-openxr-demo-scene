/**
 * The config file (src/config/config.ts), with files in a temporary folder.
 *
 * Asserts:
 *   - a saved config loads back equal; JSON.stringify gives exactly the file's fields
 *   - a field left out keeps its default; a field of the wrong type, a non-object and bad JSON are errors
 *   - "frames": 0 by default, a whole number from 0; anything else is an error
 *   - the options that became fields (--frames, --renderer, --passthrough) are errors naming the field
 *   - the "env" section (XrEnv): saved and loaded back with every field, defaults are core's for an empty
 *     environment, "timing" is left out while undefined, a bad name, a number out of range or a wrong
 *     type (debug flags included) is an error
 *   - --config wins over NODE_OPENXR_DEMO_SCENE_CONFIG, which wins over the default path
 *   - loadConfig: a missing default file is created with the defaults (and read, not rewritten, next time),
 *     a missing named file is an error and is not created,
 *     and nothing is kept between calls
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { xrEnv, xrEnvDebug } from "@kirknock/node-openxr-core/config/config.js";
import { CONFIG_ENV, Config, configPath, defaultConfigPath, loadConfig, rejectMovedOptions } from "../src/config/config.js";
import { XrEnvConfig } from "@kirknock/node-openxr-core/config/xr-env-config.js";

function fail(msg: string): never {
  console.error(`CONFIG SMOKE: FAIL (${msg})`);
  process.exit(1);
}

function check(ok: boolean, msg: string): void {
  if (!ok) fail(msg);
}

function throws(fn: () => unknown, match: string, msg: string): void {
  try {
    fn();
  } catch (err) {
    check(String(err).includes(match), `${msg}: wrong error ${String(err)}`);
    return;
  }
  fail(`${msg}: no error`);
}

const dir = mkdtempSync(join(tmpdir(), "node-openxr-demo-scene-config-"));
try {
  const env: NodeJS.ProcessEnv = { XDG_CONFIG_HOME: join(dir, "xdg") };

  const file = join(dir, "nested", "config.json");
  new Config({ name: "my scene", frames: 1800 }).save(file);
  const back = Config.load(file);
  check(back.name === "my scene" && back.frames === 1800, "saved config loads back");
  check(JSON.stringify(back) === '{"name":"my scene","frames":1800,"env":{"profile":"auto","renderScale":1,"passthrough":false,"renderer":"webgl2","webgpuValidate":false,"premultipliedAlpha":true,"eyeHeight":1.6,"net":"auto","synthInput":false,"debug":{"input":false,"scene":false,"pixel":false,"gl":false,"glTraceAll":false}}}', `JSON fields: ${JSON.stringify(back)}`);

  // env: every field saved and loaded back.
  const envFile = join(dir, "env-config.json");
  const custom = {
    profile: "perf",
    renderScale: 0.75,
    timing: false,
    passthrough: true,
    renderer: "webgpu",
    webgpuValidate: true,
    premultipliedAlpha: false,
    eyeHeight: 1.7,
    net: "offline",
    synthInput: true,
    debug: { input: true, scene: false, pixel: true, gl: true, glTraceAll: true },
  } as const;
  new Config({ name: "env scene", env: new XrEnvConfig(custom) }).save(envFile);
  const envBack = Config.load(envFile);
  check(JSON.stringify(envBack.env) === JSON.stringify(custom), `env loads back: ${JSON.stringify(envBack.env)}`);
  check(envBack.env.timing === false, "timing: false is kept");
  check(JSON.stringify(new XrEnvConfig()) === JSON.stringify(xrEnv({}, xrEnvDebug({}))), "env defaults are core's for an empty environment");
  check(!("timing" in JSON.parse(JSON.stringify(new XrEnvConfig()))), "undefined timing is left out of the file");
  check(Config.fromJSON({ env: {} }).env.timing === undefined, "timing left out stays undefined");
  const partialEnv = Config.fromJSON({ env: { renderer: "webgpu", debug: { gl: true } } }).env;
  check(
    partialEnv.renderer === "webgpu" && partialEnv.profile === "auto" && partialEnv.debug.gl && !partialEnv.debug.input && partialEnv.eyeHeight === 1.6,
    "left-out env and debug fields keep their defaults",
  );
  check(Config.fromJSON({ env: { renderScale: 1 } }).env.renderScale === 1, "renderScale 1 is allowed");
  throws(() => Config.fromJSON({ env: { renderer: "vulkan" } }, "f.json"), 'f.json: env: "renderer" must be one of "webgl2", "webgpu", got "vulkan"', "unknown renderer");
  throws(() => Config.fromJSON({ env: { profile: "fast" } }, "f.json"), 'f.json: env: "profile" must be one of', "unknown profile");
  throws(() => Config.fromJSON({ env: { net: "lan" } }, "f.json"), 'f.json: env: "net" must be one of', "unknown net mode");
  throws(() => Config.fromJSON({ env: { renderScale: 0 } }, "f.json"), 'f.json: env: "renderScale" must be a number above 0 and at most 1, got 0', "renderScale 0");
  throws(() => Config.fromJSON({ env: { renderScale: 1.5 } }, "f.json"), '"renderScale" must be a number above 0', "renderScale above 1");
  throws(() => Config.fromJSON({ env: { eyeHeight: -1 } }, "f.json"), 'f.json: env: "eyeHeight" must be a number above 0, got -1', "negative eyeHeight");
  throws(() => Config.fromJSON({ env: { timing: "yes" } }, "f.json"), 'f.json: env: "timing" must be a boolean', "timing of the wrong type");
  throws(() => Config.fromJSON({ env: { synthInput: 1 } }, "f.json"), 'f.json: env: "synthInput" must be a boolean', "synthInput of the wrong type");
  throws(() => Config.fromJSON({ env: { debug: { gl: 1 } } }, "f.json"), 'f.json: env: debug: "gl" must be a boolean, got 1', "debug flag of the wrong type");
  throws(() => Config.fromJSON({ env: { debug: [] } }, "f.json"), "f.json: env: debug: expected a JSON object", "debug not an object");
  throws(() => Config.fromJSON({ env: "webgpu" }, "f.json"), "f.json: env: expected a JSON object", "env not an object");


  check(new Config().name === "node-openxr-demo-scene", "default name");
  check(new Config().frames === 0 && Config.fromJSON({}).frames === 0, "frames defaults to 0 (until stopped)");
  check(Config.fromJSON({ frames: 0 }).frames === 0 && Config.fromJSON({ frames: 600 }).frames === 600, "frames is read");
  throws(() => Config.fromJSON({ frames: -1 }, "f.json"), 'f.json: "frames" must be a whole number from 0, got -1', "negative frames");
  throws(() => Config.fromJSON({ frames: 1.5 }, "f.json"), '"frames" must be a whole number from 0', "fractional frames");
  throws(() => Config.fromJSON({ frames: "600" }, "f.json"), 'f.json: "frames" must be a number', "frames of the wrong type");
  rejectMovedOptions(["--config", "x.json", "--runtime", "wivrn"]);
  throws(() => rejectMovedOptions(["--frames", "600"]), '--frames is gone: set "frames" in the config file instead', "--frames");
  throws(() => rejectMovedOptions(["--renderer=webgpu"]), '--renderer is gone: set "env.renderer"', "--renderer=");
  throws(() => rejectMovedOptions(["--passthrough"]), '--passthrough is gone: set "env.passthrough"', "--passthrough");
  const partial = Config.fromJSON({ somethingElse: 1 });
  check(partial.name === "node-openxr-demo-scene", "left-out field keeps its default, an unknown one is ignored");
  throws(() => Config.fromJSON({ name: 1 }, "f.json"), 'f.json: "name" must be a string, got 1', "wrong type (name)");
  throws(() => Config.fromJSON([1], "f.json"), "f.json: expected a JSON object", "array");
  throws(() => Config.fromJSON(null, "f.json"), "f.json: expected a JSON object", "null");
  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{ nope");
  throws(() => Config.load(bad), bad, "bad JSON");

  check(defaultConfigPath(env) === join(dir, "xdg", "node-openxr-demo-scene", "config.json"), "default path under XDG_CONFIG_HOME");
  check(configPath([], env).source === "default" && !configPath([], env).required, "no flag, no variable: default");
  const withVariable = { ...env, [CONFIG_ENV]: join(dir, "env.json") };
  check(configPath([], withVariable).file === join(dir, "env.json") && configPath([], withVariable).required, "variable");
  check(configPath(["--runtime", "wivrn", "--config", file], withVariable).file === file, "--config wins");
  check(configPath([`--config=${file}`], env).source === "--config", "--config=");
  throws(() => configPath(["--config"], env), "--config needs a file", "--config without a file");

  throws(() => loadConfig([], withVariable), "not found", "missing named file");
  check(!existsSync(join(dir, "env.json")), "a missing named file is not created");
  const defaultFile = defaultConfigPath(env);
  check(!existsSync(defaultFile), "no default file yet");
  const first = loadConfig([], env);
  check(first.created && first.file === defaultFile && first.config.name === "node-openxr-demo-scene", "missing default file: created, defaults");
  check(existsSync(defaultFile) && readFileSync(defaultFile, "utf8") === `${JSON.stringify(new Config(), null, 2)}\n`, "the created file holds the defaults");
  writeFileSync(defaultFile, '{ "name": "edited" }\n');
  const again = loadConfig([], env);
  check(!again.created && again.config.name === "edited", "an existing default file is read, not rewritten");
  check(readFileSync(defaultFile, "utf8") === '{ "name": "edited" }\n', "the existing file is left as it is");
  const second = loadConfig(["--config", file], env);
  check(!second.created && second.config.name === "my scene" && second.config !== again.config, "each call reads its own file");
  const blocked = { XDG_CONFIG_HOME: bad };
  throws(() => loadConfig([], blocked), "cannot create the default config file", "an unwritable default place is an error");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log("CONFIG SMOKE: PASS");
