/**
 * The config file (src/config/config.ts), with files in a temporary folder.
 *
 * Asserts:
 *   - a saved config loads back equal; JSON.stringify gives exactly the file's fields
 *   - a field left out keeps its default; a field of the wrong type, a name that isn't one of its
 *     choices (inputs.keyboardSwitcher), a non-object and bad JSON are errors
 *   - "frames": 0 by default, a whole number from 0; anything else is an error
 *   - only --config <file> (or --config=<file>) is taken: any other argument is an error;
 *     a field the app doesn't know (an old one, such as "renderer") is ignored
 *   - the "inputs" section: grabInputs and noInputs false, ignoreDevices WayVR's keyboard and mouse,
 *     keyboardSwitcher "dummy", layoutsToPreload ["us", "gb"] and layoutDefault "us" by default (an
 *     empty layout name is an error); read with its defaults for what is left out; a wrong type, an
 *     unknown switcher or an invalid regular expression is an error
 *   - the "headlessBrowser" section: defaults (panes on, port 5180, 127.0.0.1, no webUrl), read with its
 *     defaults for what is left out; a bad port, an empty host or a webUrl that isn't http(s) is an error
 *   - the "videoPanes" section (node-openxr-video-source's VideoPaneConfig): no feeds by default; feeds are read
 *     with their defaults and round-trip; a short key, a url that isn't ws(s) or two feeds with one id is an error
 *   - the "env" section (XrEnv): saved and loaded back with every field, defaults are core's for an empty
 *     environment, "timing" is left out while undefined, a bad name, a number out of range or a wrong
 *     type (debug flags included) is an error
 *   - --config wins over NODE_OPENXR_APP_CONFIG, which wins over the default path
 *   - loadConfig: a missing default file is created with the defaults (and read, not rewritten, next time),
 *     a missing named file is an error and is not created,
 *     and nothing is kept between calls
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { xrEnv, xrEnvDebug } from "@kirknock/node-openxr-core/config/config.js";
import { CONFIG_ENV, Config, configPath, defaultConfigPath, loadConfig, rejectUnknownOptions } from "../src/config/config.js";
import { XrEnvConfig } from "@kirknock/node-openxr-core/config/xr-env-config.js";
import { InputsConfig } from "@kirknock/node-openxr-headless/config/inputs-config.js";
import { DEFAULT_PORT } from "../src/web-server/server.js";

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
  new Config({ name: "my scene", frames: 1800, isFloorVisible: false, inputs: new InputsConfig({ grabInputs: true, noInputs: true, keyboardSwitcher: "X11" }) }).save(file);
  const back = Config.load(file);
  check(back.name === "my scene" && back.frames === 1800 && !back.isFloorVisible && back.inputs.grabInputs && back.inputs.noInputs && back.inputs.keyboardSwitcher === "X11", "saved config loads back");
  check(JSON.stringify(back) === '{"name":"my scene","frames":1800,"isFloorVisible":false,' +
    '"inputs":{"grabInputs":true,"noInputs":true,"ignoreDevices":["^WayVR (Keyboard|Mouse)$"],"keyboardSwitcher":"X11","layoutsToPreload":["us","gb"],"layoutDefault":"us"},' +
    '"headlessBrowser":{"isEnabled":true,"webPort":5180,"webHost":"127.0.0.1","webUrl":""},' +
    '"videoPanes":{"decoder":"auto","vaapiDevice":"/dev/dri/renderD128","feeds":[]},' +
    '"env":{"profile":"auto","renderScale":1,"passthrough":false,"renderer":"webgl2","webgpuValidate":false,"premultipliedAlpha":true,"eyeHeight":1.6,"net":"auto","synthInput":false,"debug":{"input":false,"scene":false,"pixel":false,"gl":false,"glTraceAll":false}}}', `JSON fields: ${JSON.stringify(back)}`);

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
  const defaults = new Config();
  check(
    defaults.isFloorVisible && !defaults.inputs.grabInputs && !defaults.inputs.noInputs && defaults.inputs.keyboardSwitcher === "dummy" && defaults.headlessBrowser.isEnabled,
    "defaults: floor shown, PC inputs read and not grabbed, dummy switcher, panes on",
  );
  check(new Config().frames === 0 && Config.fromJSON({}).frames === 0, "frames defaults to 0 (until stopped)");
  check(Config.fromJSON({ frames: 0 }).frames === 0 && Config.fromJSON({ frames: 600 }).frames === 600, "frames is read");
  throws(() => Config.fromJSON({ frames: -1 }, "f.json"), 'f.json: "frames" must be a whole number from 0, got -1', "negative frames");
  throws(() => Config.fromJSON({ frames: 1.5 }, "f.json"), '"frames" must be a whole number from 0', "fractional frames");
  throws(() => Config.fromJSON({ frames: "600" }, "f.json"), 'f.json: "frames" must be a number', "frames of the wrong type");
  rejectUnknownOptions([]);
  rejectUnknownOptions(["--config", "x.json"]);
  rejectUnknownOptions(["--config=x.json"]);
  throws(() => rejectUnknownOptions(["--config", "x.json", "--frames", "600"]), "unknown option --frames: only --config <file> is taken", "--frames");
  throws(() => rejectUnknownOptions(["--renderer=webgpu"]), "unknown option --renderer=webgpu", "--renderer=");
  throws(() => rejectUnknownOptions(["extra"]), "unknown option extra", "a plain argument");
  check(Config.fromJSON({ renderer: "webgpu", grabInputs: true }).env.renderer === "webgl2", "old fields are ignored");
  check(Config.fromJSON({}, "f.json").videoPanes.feeds.length === 0, "no video feeds by default");
  const feed = { id: "desk", url: "ws://192.168.1.21:8787/xrcam", key: "the-other-phones-key-000000", pose: { position: [0.6, 1.45, 1.4], rotation: [0, -0.1, 0, 0.995], width: 0.8 } };
  const withVideo = Config.fromJSON({ videoPanes: { decoder: "software", feeds: [feed] } }, "f.json");
  const [desk] = withVideo.videoPanes.feeds;
  check(
    withVideo.videoPanes.decoder === "software" && withVideo.videoPanes.vaapiDevice === "/dev/dri/renderD128" && desk?.id === "desk" && desk.width === 1280 && desk.fps === 30,
    "the videoPanes section is read, the rest kept",
  );
  check(
    JSON.stringify(Config.fromJSON(JSON.parse(JSON.stringify(withVideo)), "f.json").videoPanes) === JSON.stringify(withVideo.videoPanes),
    "video feeds round-trip through the file",
  );
  throws(() => Config.fromJSON({ videoPanes: { feeds: [{ ...feed, key: "short" }] } }, "f.json"), 'f.json: videoPanes.feeds[0]: "key" must be', "short feed key");
  throws(() => Config.fromJSON({ videoPanes: { feeds: [{ ...feed, url: "http://x" }] } }, "f.json"), 'f.json: videoPanes.feeds[0]: "url" must be', "feed url not ws");
  throws(() => Config.fromJSON({ videoPanes: { feeds: [feed, feed] } }, "f.json"), 'f.json: videoPanes.feeds: two feeds have the id "desk"', "two feeds with one id");
  const partial = Config.fromJSON({ isFloorVisible: false, somethingElse: 1 });
  check(!partial.isFloorVisible && partial.name === "node-openxr-demo-scene", "left-out field keeps its default, an unknown one is ignored");
  throws(() => Config.fromJSON({ isFloorVisible: 0 }, "f.json"), 'f.json: "isFloorVisible" must be a boolean', "wrong type (isFloorVisible)");
  throws(() => Config.fromJSON({ name: 1 }, "f.json"), 'f.json: "name" must be a string, got 1', "wrong type (name)");
  throws(() => Config.fromJSON({ inputs: { keyboardSwitcher: "wayland" } }, "f.json"), 'f.json: inputs: "keyboardSwitcher" must be one of "X11", "dummy", "gnome", "kdeplasma", "sway", "hyprland", got "wayland"', "unknown switcher");
  throws(() => Config.fromJSON({ inputs: { keyboardSwitcher: "x11" } }, "f.json"), '"keyboardSwitcher" must be one of', "switcher names are exact");
  for (const name of ["gnome", "kdeplasma", "sway", "hyprland"] as const) {
    check(Config.fromJSON({ inputs: { keyboardSwitcher: name } }).inputs.keyboardSwitcher === name, `the ${name} switcher can be chosen`);
  }
  throws(() => Config.fromJSON({ inputs: { keyboardSwitcher: "Sway" } }, "f.json"), '"keyboardSwitcher" must be one of "X11", "dummy", "gnome", "kdeplasma", "sway", "hyprland"', "Wayland switcher names are exact");
  throws(() => Config.fromJSON({ inputs: [] }, "f.json"), "f.json: inputs: expected a JSON object", "inputs not an object");
  const hb = Config.fromJSON({ headlessBrowser: { isEnabled: false, webUrl: "http://localhost:5173" } }, "f.json").headlessBrowser;
  check(!hb.isEnabled && hb.webUrl === "http://localhost:5173" && hb.webPort === 5180 && hb.webHost === "127.0.0.1", "the headlessBrowser section is read, the rest kept");
  check(new Config().headlessBrowser.webPort === DEFAULT_PORT, "webPort's default is the web server's DEFAULT_PORT");
  check(Config.fromJSON({ headlessBrowser: { webPort: 1, webHost: "0.0.0.0" } }).headlessBrowser.webHost === "0.0.0.0", "webPort 1 and another host are allowed");
  throws(() => Config.fromJSON({ headlessBrowser: { webPort: 0 } }, "f.json"), 'f.json: headlessBrowser: "webPort" must be a whole number from 1 to 65535, got 0', "port 0");
  throws(() => Config.fromJSON({ headlessBrowser: { webPort: 65536 } }, "f.json"), '"webPort" must be a whole number from 1 to 65535', "port above 65535");
  throws(() => Config.fromJSON({ headlessBrowser: { webPort: "5180" } }, "f.json"), 'f.json: headlessBrowser: "webPort" must be a number', "port of the wrong type");
  throws(() => Config.fromJSON({ headlessBrowser: { webHost: "" } }, "f.json"), 'f.json: headlessBrowser: "webHost" must not be empty', "empty host");
  throws(() => Config.fromJSON({ headlessBrowser: { webUrl: "localhost:5173" } }, "f.json"), 'f.json: headlessBrowser: "webUrl" must be "" or an http(s) address', "webUrl without http");
  throws(() => Config.fromJSON({ headlessBrowser: { isEnabled: "no" } }, "f.json"), 'f.json: headlessBrowser: "isEnabled" must be a boolean', "isEnabled of the wrong type");
  throws(() => Config.fromJSON({ headlessBrowser: [] }, "f.json"), "f.json: headlessBrowser: expected a JSON object", "headlessBrowser not an object");
  const grab = Config.fromJSON({ inputs: { grabInputs: true } }).inputs;
  check(grab.grabInputs && !grab.noInputs && grab.keyboardSwitcher === "dummy", "inputs.grabInputs is read, the rest kept");
  check(Config.fromJSON({ inputs: { noInputs: true } }).inputs.noInputs, "inputs.noInputs is read");
  throws(() => Config.fromJSON({ inputs: { grabInputs: "yes" } }, "f.json"), 'f.json: inputs: "grabInputs" must be a boolean', "wrong type (grabInputs)");
  throws(() => Config.fromJSON({ inputs: { noInputs: 1 } }, "f.json"), 'f.json: inputs: "noInputs" must be a boolean', "wrong type (noInputs)");
  // The devices left alone.
  check(JSON.stringify(new Config().inputs.ignoreDevices) === '["^WayVR (Keyboard|Mouse)$"]', "ignoreDevices: WayVR's keyboard and mouse by default");
  const ignored = Config.fromJSON({ inputs: { ignoreDevices: ["^Yubico", "Tablet$"] } }).inputs;
  check(JSON.stringify(ignored.toJSON().ignoreDevices) === '["^Yubico","Tablet$"]' && ignored.keyboardSwitcher === "dummy", "ignoreDevices is read and saved, the rest kept");
  check(Config.fromJSON({ inputs: { ignoreDevices: [] } }).inputs.ignoreDevices.length === 0, "an empty ignoreDevices ignores nothing");
  throws(() => Config.fromJSON({ inputs: { ignoreDevices: "WayVR" } }, "f.json"), 'f.json: inputs: "ignoreDevices" must be an array of regular expressions, got "WayVR"', "ignoreDevices not an array");
  throws(() => Config.fromJSON({ inputs: { ignoreDevices: [""] } }, "f.json"), '"ignoreDevices" must be an array of regular expressions', "an empty pattern");
  throws(() => Config.fromJSON({ inputs: { ignoreDevices: ["("] } }, "f.json"), 'f.json: inputs: "ignoreDevices": "(" is not a valid regular expression', "an invalid pattern");
  // The virtual keyboard's layouts.
  const layouts = new Config().inputs;
  check(JSON.stringify(layouts.layoutsToPreload) === '["us","gb"]' && layouts.layoutDefault === "us", "layouts: us and gb preloaded, us by default");
  const read = Config.fromJSON({ inputs: { layoutsToPreload: ["de", "fr(nodeadkeys)"], layoutDefault: "fr(nodeadkeys)" } }).inputs;
  check(JSON.stringify(read.layoutsToPreload) === '["de","fr(nodeadkeys)"]' && read.layoutDefault === "fr(nodeadkeys)" && read.keyboardSwitcher === "dummy", "layouts are read, the rest kept");
  check(new Config().inputs.layoutsToPreload !== new Config().inputs.layoutsToPreload, "each config has its own list");
  throws(() => Config.fromJSON({ inputs: { layoutsToPreload: "us" } }, "f.json"), 'f.json: inputs: "layoutsToPreload" must be an array of layout names, got "us"', "layoutsToPreload not an array");
  throws(() => Config.fromJSON({ inputs: { layoutsToPreload: ["us", 1] } }, "f.json"), '"layoutsToPreload" must be an array of layout names', "a layout name that isn't a string");
  throws(() => Config.fromJSON({ inputs: { layoutsToPreload: [""] } }, "f.json"), '"layoutsToPreload" must be an array of layout names', "an empty layout name");
  throws(() => Config.fromJSON({ inputs: { layoutDefault: 1 } }, "f.json"), 'f.json: inputs: "layoutDefault" must be a string', "layoutDefault of the wrong type");
  throws(() => Config.fromJSON({ inputs: { layoutDefault: "" } }, "f.json"), 'f.json: inputs: "layoutDefault" must be a layout name', "an empty layoutDefault");
  throws(() => Config.fromJSON([1], "f.json"), "f.json: expected a JSON object", "array");
  throws(() => Config.fromJSON(null, "f.json"), "f.json: expected a JSON object", "null");
  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{ nope");
  throws(() => Config.load(bad), bad, "bad JSON");

  check(defaultConfigPath(env) === join(dir, "xdg", "node-openxr-demo-scene", "config.json"), "default path under XDG_CONFIG_HOME");
  check(configPath([], env).source === "default" && !configPath([], env).required, "no flag, no variable: default");
  const withVariable = { ...env, [CONFIG_ENV]: join(dir, "env.json") };
  check(configPath([], withVariable).file === join(dir, "env.json") && configPath([], withVariable).required, "variable");
  check(configPath(["--other", "--config", file], withVariable).file === file, "--config wins");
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
