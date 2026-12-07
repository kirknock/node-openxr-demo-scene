# node-openxr-demo-scene

Plain browser-style Babylon.js WebXR app on Linux platform (OpenXR from Node.js) without a browser, with web pages shown on movable panes rendered by headless Chrome (a virtual keyboard, a table, a keyboard test page) and the PC's real keyboard and mouse driving them.

Tested on Linux Mint 22.3 - Cinnamon 64-bit, AMD Ryzen 9 3950X, RTX 4070 12GB VRAM.

Works well in combination Monado OpenXR runtime + WayVR + WiVR.

Compared with WebXR in the headset’s browser

- You get a desktop GPU’s power. A Quest browser has a mobile chip’s power and heat limits. Here the scene renders on a Linux PC or server GPU and the headset only decodes video, so you can use much heavier scenes, PBR materials and higher resolution.
- No browser sandbox. Node gives you the filesystem, native addons (koffi, @napi-rs/canvas, Dawn), local sockets, serial and USB devices, databases and child processes, without HTTPS, CORS or a permission prompt in the way.
- You control the runtime and its version. The browser’s WebXR support changes when the headset updates its browser. Here you pin Node, Babylon, the OpenXR loader and Monado/WiVRn exactly (see the version pins in package.json), and that combination stays fixed.
- The same code still runs in a browser. src/app/ imports only @babylonjs/*, @kirknock/node-openxr-babylonjs and, for the panes, @kirknock/node-openxr-headless. You can still show it as a normal WebXR page later; you just don’t depend on that.
- You can debug and test it like a server program. You can attach the Node debugger in WebStorm, test headlessly on llvmpipe (welcome-scene-gl-smoke.ts), and read back pixels in CI without a headset. That’s much harder with WebXR running inside the headset’s browser.

Compared with Unity or Unreal

- It’s all TypeScript and npm. There’s no editor-specific project format or C#/C++ build pipeline, and no gigabytes of engine and editor to install. A web developer can work on it straight away, and changes take effect immediately with tsx rather than after a domain reload or shader rebuild.
- No licence fees or revenue share. Babylon.js, OpenXR, Monado and WiVRn are open source, so seat counts, runtime fees and Unity or Unreal licence terms never come into it.
- The whole thing is small and can run without a display. The packaged app is about 175 MB, with Node, dist/ and a trimmed node_modules. It can run as a systemd service on a headless Linux box or a cloud GPU instance and be updated over rsync (scripts/deploy.sh). Unity and Unreal Linux builds are much larger, and the editors are mainly built for Windows and macOS.
- Every layer is open, and it uses OpenXR directly. You can read and patch every layer, from the OpenXR runtime (Monado) through the renderer bindings to Babylon. You also stay on the vendor-neutral OpenXR standard rather than a single vendor’s SDK or engine plugin.
- It suits enterprise and connected uses. The scene runs as a Node process next to your backend, so live data, IoT feeds, digital twins, remote rendering for several headsets and central updates fit naturally. Nothing is installed on the headset except the streaming client.
- The platform packages are the public `@kirknock/node-openxr-*` packages on npmjs.com (`-core`, `-webgl`, `-webgpu`, `-dawn`, `-babylonjs`); every dependency comes from npmjs.com.



## Install and run

Needs Linux, Node.js 24+ and an OpenXR runtime ([Monado](https://monado.freedesktop.org/), or [WiVRn](https://github.com/WiVRn/WiVRn) to stream to a headset).

```bash
npx @kirknock/node-openxr-demo-scene                     # the system's active OpenXR runtime
XR_RUNTIME_JSON=/usr/share/openxr/1/openxr_wivrn.json npx @kirknock/node-openxr-demo-scene   # a given runtime

npm install -g @kirknock/node-openxr-demo-scene          # or install the command
node-openxr-demo-scene --config webgpu-1800.json         # e.g. { "frames": 1800, "env": { "renderer": "webgpu" } }
```

| Option | |
|---|---|
| `--config <file>` | settings file (see [Configuration](#configuration)). Default: `NODE_OPENXR_APP_CONFIG`, then `~/.config/node-openxr-demo-scene/config.json`, created with the defaults if missing |
| `--version`, `--help` | |

The frame count, the renderer, passthrough, the PC's keyboard and mouse, the panes and the phones' camera feeds are set in the config file (`frames`, `env.renderer`, `env.passthrough`, `inputs`, `headlessBrowser`, `videoPanes`). Any other option stops the app with `unknown option`; a field the app doesn't know is ignored.

The OpenXR runtime, first match wins: the manifest in `XR_RUNTIME_JSON`, then the system's active runtime (`~/.config/openxr/1`, `/etc/xdg/openxr/1`), then Monado's manifest.

## Configuration

The settings live in a JSON file. Which one, first match wins:

1. `--config <file>` (a relative path is relative to where you run the command)
2. the `NODE_OPENXR_APP_CONFIG` environment variable
3. `$XDG_CONFIG_HOME/node-openxr-demo-scene/config.json`, which is `~/.config/node-openxr-demo-scene/config.json` when `XDG_CONFIG_HOME` is not set

**Created on start.** When the app starts and the default file (3) does not exist, it writes that file with the defaults, creating the folder too, and says so in the log. Both ways of starting do this: the `node-openxr-demo-scene` command and `dist/main.js` run directly (as `run.sh` does on the target). `--help` and `--version` don't. An existing file is only read, never rewritten. A file named with `--config` or the variable must exist: a missing one is an error and is not created, so a typo doesn't leave a stray file. If the default file can't be written (the folder isn't writable), the app stops with `cannot create the default config file <file>`.

The default file is [`config.example.json`](config.example.json); [`configs/`](configs) holds examples: `webgpu.json` and `passthrough.json` are the default file with `env.renderer` set to `webgpu` and `env.passthrough` to `true`, plus a sample `videoPanes` feed (`kitchen`) to change to your phone's address and key, and `vite.json` sets only `headlessBrowser.webUrl`.
A field left out keeps its default, so `{ "env": { "renderer": "webgpu" } }` is a complete file.

| Field | |
|---|---|
| `name` | the demo scene's name (logged on start) |
| `frames` | stop after this many frames; `0` (the default) runs until Ctrl+C. A whole number, 0 or more |
| `isFloorVisible` | `true` (default): draw the dot-grid floor. With `false` it is hidden but still the teleportation floor, so navigation keeps working |
| `inputs.grabInputs` | `false` (default). `true` takes the PC's keyboards and mice exclusively while running (below, "The PC's keyboard and mouse on the panes") |
| `inputs.ignoreDevices` | `["^WayVR (Keyboard\|Mouse)$"]` (default): regular expressions (case-sensitive) matched against each keyboard's and mouse's name; a match is neither read nor grabbed. The default leaves alone WayVR's virtual keyboard and mouse, which WayVR types and points with on the desktop. `[]` reads every device |
| `inputs.noInputs` | `false` (default). `true` doesn't read the PC's keyboards and mice: the panes take the controllers only |
| `inputs.layoutsToPreload` | `["us", "gb"]` (default): the layouts the virtual keyboard page offers as buttons from the start, by the names layout changes carry (`"fr(nodeadkeys)"`; `@kirknock/node-openxr-inputs-layouts/xkb-layouts.json` lists the desktop's). A layout the app reports later gets a button too |
| `inputs.layoutDefault` | `"us"` (default): the layout the virtual keyboard page shows until the app reports one, and whose keys it shows for a layout it has none for. It doesn't change the app's layout |
| `inputs.keyboardSwitcher` | which switcher tells the panes' keyboards the layout: `"X11"` watches the X server's selected layout. Wayland has no common way to read it, so each desktop has its own: `"gnome"` (GNOME's input sources, through `gsettings`), `"kdeplasma"` (KWin's `org.kde.keyboard` D-Bus service, through `gdbus`), `"sway"` (Sway's IPC, through `swaymsg`), `"hyprland"` (`hyprctl` and Hyprland's event socket). `"dummy"` (default) watches nothing and reports only the app's own `notifyLayoutChanged`. One that can't start (not that desktop, its tool missing) falls back to the dummy, with a warning |
| `headlessBrowser.isEnabled` | `true` (default). `false` runs no web server, no headless browser and no panes |
| `headlessBrowser.webPort` | the panes' web server's preferred port, 1–65535; if taken, the next free one. Default `5180` |
| `headlessBrowser.webHost` | the address it listens on. Default `"127.0.0.1"`; `"0.0.0.0"` for other devices |
| `headlessBrowser.webUrl` | `""` (default) starts the app's own server. An http(s) address shows the pages of a server already running there instead, such as `npm run web:dev`'s `"http://localhost:5173"` ([`configs/vite.json`](configs/vite.json)) |
| `videoPanes` | phones' camera feeds as panes (below, "Video panes"): `decoder` (`auto`, default: VAAPI, then NVDEC, then software; or `vaapi`, `nvdec`, `software`), `vaapiDevice` (default `/dev/dri/renderD128`) and `feeds`, one per phone. Default: no feeds, no video panes |
| `env.profile` | `dev`, `perf` or `auto` (decided once the GPU is known: software GL is `dev`) |
| `env.renderScale` | swapchain scale, above 0 and at most 1 |
| `env.timing` | per-stage frame timing; left out (the default), it's on under `perf` |
| `env.passthrough` | ask for see-through (AR) presentation when the device offers it |
| `env.renderer` | `webgl2` or `webgpu` (`webgpu` uses the Dawn build in `@kirknock/node-openxr-dawn`) |
| `env.webgpuValidate` | WebGPU runs: Vulkan validation layers, if installed |
| `env.premultipliedAlpha` | `false` = straight layer alpha |
| `env.eyeHeight` | metres, above 0; the floor offset when the runtime has no floor-level space |
| `env.net` | `auto`, `offline` or `online`: remote fetches vs the `mirror/` copies |
| `env.synthInput` | fixed controller poses and demo input (dev VM only) |
| `env.debug.input` / `scene` / `pixel` / `gl` / `glTraceAll` | debug logging (`scene`, `pixel` and `gl` cost fps) |

- `env` is `@kirknock/node-openxr-core`'s `XrEnv` (read and written by its `config/xr-env-config.ts`); `inputs` and `headlessBrowser` are `@kirknock/node-openxr-headless`'s `config/inputs-config.js` and `config/headless-browser-config.js`; `videoPanes` is `@kirknock/node-openxr-video-source`'s `VideoPaneConfig` (`src/video-source/videoPaneConfig.ts`). These settings come only from the file: the `XR_*` variables no longer change them. `XR_RUNTIME_JSON` still picks the runtime.
- These stop the app with an error naming the file and the field:
  - a field of the wrong type, a name that isn't one of the field's choices (exact case: `"X11"`, `"dummy"`) or a number out of range
  - bad JSON, or a file that isn't a JSON object
  - a file named with `--config` or `NODE_OPENXR_APP_CONFIG` that doesn't exist
- In code, `loadConfig(args, env)` returns the `Config` (nothing keeps it: the entry point passes it on), and `Config.save(file)` writes one.

### The headless Chrome

The panes' pages are rendered by Chrome for Testing's **chrome-headless-shell**: Chrome's headless-only build, with no GTK and no window. It is about 285 MB unpacked, against about 400 MB for full Chrome.

- **The bundled copy:** `scripts/package.sh` downloads the version that the installed Puppeteer pins (`PUPPETEER_REVISIONS['chrome-headless-shell']`) from Google's Chrome for Testing bucket into `out/cache/`. It checks the zip against the SHA-256 pinned in the script and unzips it into the package as `browsers/chrome-headless-shell-linux64/`. The zip package therefore carries Chrome too, and Puppeteer's own download into `~/.cache/puppeteer` is never needed on a target.
- **After a Puppeteer upgrade:** if it pins another Chrome, `package.sh` stops and prints the new version and checksum to put in `CHROME_VERSION_PINNED` and `CHROME_SHA256`. Chrome then always matches the DevTools protocol Puppeteer speaks.
- **Which Chrome runs:** `HeadlessBrowser.launch` (`chromeExecutable` in `@kirknock/node-openxr-headless`; the app passes `src/app/bundled-chrome.ts`'s path as `bundledExecutablePath`) takes the first of these that is set:
  1. an `executablePath` passed in
  2. `PUPPETEER_EXECUTABLE_PATH`, to use a host Chromium
  3. the bundled `browsers/…/chrome-headless-shell`
  4. Puppeteer's download, which is what a development checkout uses

  With chrome-headless-shell it launches Puppeteer's `headless: 'shell'` mode. `npm run probe:browser` (and `run.sh check`) prints which binary it launched.
- **Its libraries come from the host:** NSS/NSPR, GLib, ATK/AT-SPI, D-Bus, X11/xcb/xkbcommon, GBM, expat, udev and ALSA. Every desktop distribution has them. Its own `libEGL.so`, `libGLESv2.so` and SwiftShader are in its folder. The text in pages uses the host's fonts.
- **Sandbox and profile:** Chrome runs with `--no-sandbox`, and Puppeteer gives it a temporary profile under `/tmp`.

## Debug

See the scene using Monado OpenXR. Navigate scene using Monado OpenXR Remote (using node-openxr-monado-remote or remote-mndset):

![The welcome sign and the rotating DamagedHelmet over the dot-grid floor, both eyes in the Monado window](screenshot.png)

## Setup

```bash
npm install                                     # commit package-lock.json
npm run typecheck
```

`.npmrc` pins the registry to `https://registry.npmjs.org/`, overriding any other registry set in `~/.npmrc`.

- Tests are standalone smoke programs (`tests/*-smoke.ts`) that print ok/FAIL lines and exit non-zero on failure; there is no test framework. Groups are listed in `tests/groups.mjs` — add new tests there (and usually an `npm run smoke:*` script).
- The app itself is never run by the test runner; it is run by hand, on the target (`scripts/package.sh`, `scripts/deploy.sh user@host --run check`; see README).
- Diagnostics: `npm run probe`, `probe:env`, `probe:input`, `probe:bindings`, `probe:decoder`, `pattern`.


## Conventions and constraints

- ESM with `nodenext` resolution: relative imports use the `.js` extension even for `.ts` sources.
- `strict`, `noUnusedLocals`, `noUnusedParameters` are on.
- Versions are pinned exactly. When upgrading, set the latest version of each `@kirknock/node-openxr-*` package (`-dawn` is versioned separately; `-webgl`/`-webgpu` peer-depend on `^` ranges of `-core`/`-dawn`), and keep `@babylonjs/*`, `iwer`, `koffi`, `@napi-rs/canvas` equal to the packages' peer pins, or duplicate copies get installed (startup warning).
- Doc comments at the top of each module explain what it does and why (including past bugs); keep them current when changing behavior.

## Layout

| Path | Holds |
|---|---|
| `src/cli.ts` | the package's command `node-openxr-demo-scene`: picks the OpenXR runtime (`XR_RUNTIME_JSON`, the active runtime, Monado), switches to the package folder, then runs `main.ts` |
| `configs/` | example config files (`webgpu.json` and `passthrough.json`: the full default file with one setting changed; `vite.json`) for the WebStorm run configurations and `scripts/run.sh --config` |
| `src/config/` | the config file (see [Configuration](#configuration)): `config.ts` finds, reads, creates and saves it; `config-json.ts` is its JSON shape; `@kirknock/node-openxr-headless`'s `config/inputs-config.js` its `inputs` section and `config/headless-browser-config.js` its `headlessBrowser` section, `src/video-source/videoPaneConfig.ts` its `videoPanes` section (the package's `VideoPaneConfig`) |
| `src/main.ts` | entry: starts the panes' web server and opens the PC's keyboard and mouse, then starts the platform (`@kirknock/node-openxr-webgl`, or `@kirknock/node-openxr-webgpu` when `env.renderer` is `webgpu`), then loads the app and runs the frame loop |
| `src/app/` | the application: browser-style Babylon code that imports only `@babylonjs/*`, `@kirknock/node-openxr-babylonjs`, `@kirknock/node-openxr-headless` (the panes) and its own files (never `@kirknock/node-openxr-core` etc.), so it would run in a browser unchanged |
| `src/app/scene.ts` | the scene: light and dot-grid floor; `src/app/index.ts` adds the content: `assets/DamagedHelmet.glb` (spinning) and the welcome sign |
| `src/welcome-sign/` | the big "Welcome to OpenXR / with Babylon.js / and Node.js" sign, text drawn on a DynamicTexture with the bundled DejaVu font |
| `src/app/pane-demo.ts` | the three headless browser panes, placed ahead of the user on the first frame: the `/keyboard` page on the left (a virtual keyboard), the `/table` page in the middle and the `/test` page on the right. With the laser on a pane, the trigger left-clicks its page and A or X right-clicks it; the grab bar below a pane moves it, and its L-shaped corner handles resize it (trigger held, keeping its centre). Once the right pane is clicked with the trigger, keys pressed on the keyboard pane are typed into it. With the PC's keyboard and mouse open, a button left of the keyboard pane's grab bar hands them to the other programs and back. The thumbstick with the laser on a pane's grab bar moves the pane closer (held down, 10% of its distance every 0.2 s) or farther (held up, 5% every 0.2 s) for as long as it is held, sliding the point where the laser hit the bar along the laser line the push began on, whatever the laser does meanwhile (between 0.3 m and 10 m); left and right make it 10% smaller or 5% bigger, one step per push, keeping the bar in place; these are the settings of `CommonPaneInteractions` (from `@kirknock/node-openxr-headless`), one instance for the app. Elsewhere the thumbstick teleports and turns as usual |
| `@kirknock/node-openxr-headless` | not in this repository: the panes and the headless Chrome behind them (Puppeteer) come from the package ([kirknock/node-openxr-headless](https://github.com/kirknock/node-openxr-headless), 0.3.9 from npm). It has `HeadlessBrowser`/`HeadlessPage`, `HeadlessPane`, `PageView`, `PaneHost` and the input routing; the PC's keyboards and mice (`hw-inputs/index.js`, on `@kirknock/node-openxr-inputs`); the `inputs` and `headlessBrowser` settings sections (`config/inputs-config.js`, `config/headless-browser-config.js`); the `/keyboard` page; and `docs/headless-panes.md`, a guide to using the panes in another project. It doesn't depend on `@kirknock/node-openxr-inputs` |
| `src/app/bundled-chrome.ts` | where `scripts/package.sh` puts the bundled chrome-headless-shell (`BUNDLED_CHROME`), given to the package's `HeadlessBrowser.launch` |
| `@kirknock/node-openxr-inputs-layouts` | the keyboard layout the app assumes, by XKB name (`us`, `de(nodeadkeys)`): `LayoutSwitcher` (`layout`, `subscribe`/`unsubscribe`, `notifyLayoutChanged` for the app to say the layout changed, which tells subscribers but never switches the desktop) and its switchers: `X11KeyboardSwitcher` (libX11 through koffi, a few readings a second), for Wayland `GnomeKeyboardSwitcher`, `KDEPlasmaKeyboardSwitcher`, `SwayKeyboardSwitcher`, `HyprlandKeyboardSwitcher` (each desktop's own tools, no polling), and `DummyKeyboardSwitcher` (watches nothing). Its own repository has their tests and the desktop's layout list `xkb-layouts.json`. The package's `createKeyboardSwitcher` makes the one the settings file's `inputs.keyboardSwitcher` names (falling back to the dummy), `main.ts` disposes it at the end; only `LayoutSwitcherSource` (the package's `hw-inputs/`) listens to it, reporting the layout and its changes as "state" events to `PaneHost`, which keeps it in `InputFocus.layout`, with or without the PC's input (`inputs.noInputs`). The virtual keyboard page's `sendLayout` reaches it through `notifyLayoutChanged`. The app, the panes and the pages don't get the switcher |
| `src/web-server/server.ts` | Express server for the panes' pages: serves `dist/web` and answers other paths with `index.html`; started by `main.ts` on 127.0.0.1, port 5180 or, if that is taken, the next free one; the panes are given the address it actually got |
| `src/web-server/client/` | the pages, Vite + React + Tailwind/shadcn: `/keyboard` (the package's keyboard page, `@kirknock/node-openxr-headless/web/keyboard.js`, built into this client: a full keyboard that sends keys through the `cdp_keyboard_channel` binding, drawn in the layout the app says is selected; under it a button for each layout offered — `inputs.layoutsToPreload` and `inputs.layoutDefault`, which the page asks the app for over the binding, then each layout the app reports — with the selected one pressed; a click asks for another), `/test` ("Test Keyboard": buttons that hide its pane for 3 s and close it, the last key event received, as text, and a text area to type into). Any page can close, hide or show its own pane through the `xr_pane` binding (the package's `web/pane-channel.js`: `closePane`, `hidePane`, `showPane`), `/table` (shadcn table demo); built into `dist/web` by `npm run build` |
| `src/video-source/` | everything that uses `@kirknock/node-openxr-video-source` (0.1.1 from npm): the `videoPanes` section (`videoPaneConfig.ts`, the package's `VideoPaneConfig`) and `startVideoPanes` (`videoPanes.ts`: the package's `VideoPanePlugin`, one feed and one pane per configured phone, loaded only when there are feeds; `main.ts` starts it through `startApp`'s `onScene` and stops the feeds before the platform shuts down) |
| `src/tools/probe-browser.ts` | `npm run probe:browser`: launches headless Chrome, opens a page and shuts down |
| `assets/` | local assets, loaded by URL relative to the working directory: `DamagedHelmet.glb`, `fonts/DejaVuSans-Bold.ttf` (credits and licences in `assets/README.md`) |
| `scripts/run.sh` | runs `dist/main.js` (or `src/main.ts`) with `XR_RUNTIME_JSON` set (Monado by default) |
| `scripts/package.sh`, `deploy.sh`, `deploy-local.sh`, `target/run.sh` | packaging and deploying (below), as in node-openxr's `apps/demo-app` |
| `mirror/` | offline copies of remote content, listed in `mirror/urls.txt` (`npm run mirror:prefetch`); committed and shipped in the package |
| `.github/workflows/` | CI (`ci.yml`) and npm release (`release.yml`), below |

## Running

```bash
npm run build && scripts/run.sh                 # until Ctrl+C
npm run build && XR_RUNTIME_JSON=/usr/share/openxr/1/openxr_wivrn.json npm start   # the package's command, from the checkout
scripts/run.sh --config configs/webgpu.json    # WebGPU (configs/ holds example files)
XR_RUNTIME_JSON=/path/to/wivrn.json scripts/run.sh
```

Diagnostics from the packages: `npm run probe`, `npm run probe:env`, `npm run probe:input`, `npm run probe:bindings`, `npm run probe:decoder` (which libavcodec decoders open: VAAPI, NVDEC, software), `npm run pattern`; `npm run probe:browser` launches the panes' headless Chrome.

### The PC's keyboard and mouse on the panes

#### Which `inputs` settings to use

**With WayVR:** start WayVR first, then this app. Use the button left of the virtual keyboard pane's grab bar (see "Handing them over" below) to take the keyboard and mouse for the panes and to give them back to WayVR and the desktop.

```json
"inputs": {
  "keyboardSwitcher": "X11",
  "grabInputs": false,
  "noInputs": false,
  "ignoreDevices": ["^WayVR (Keyboard|Mouse)$"],
  "layoutDefault": "us",
  "layoutsToPreload": ["us", "gb"]
}
```

**As a standalone app** (no WayVR): the physical keyboard and mouse aren't read. The panes take the controllers and the virtual `/keyboard` pane only. These are the defaults.

```json
"inputs": {
  "keyboardSwitcher": "dummy",
  "grabInputs": false,
  "noInputs": true,
  "ignoreDevices": ["^WayVR (Keyboard|Mouse)$"],
  "layoutDefault": "us",
  "layoutsToPreload": ["us", "gb"]
}
```

#### How it works

The app reads the PC's real keyboards and mice with `@kirknock/node-openxr-inputs` (`@kirknock/node-openxr-headless/hw-inputs/index.js`). It reads them from `/dev/input` (evdev), below X11 and Wayland, so no window or focus is needed. Each event goes to one page:

- **Keyboard:** keys go to the page with keyboard focus. A page gets the focus from a trigger press or a left mouse click on it, if it takes keyboard input (the right-hand `/test` pane). A/X presses, right clicks and presses on the `/keyboard` pane leave the focus where it is.
- **Mouse:** the mouse drives the pane a laser last moved on or clicked, starting from where the laser was. A cursor mark on the pane shows where it is, because the page's screencast has no cursor.
- **Releases:** a key or button release goes to the page that got the press, and a page losing the keyboard gets its held keys released, so nothing stays stuck down.

Keys are sent as physical keys with CDP `Input.dispatchKeyEvent` (the package's `KeyDispatcher`), not typed as text:

- The evdev key becomes its DOM `code` (`KEY_A` → `KeyA`, `KEY_KP7` → `Numpad7`; `evdevToDomCode.ts`).
- Down, the keyboard's own autorepeat (`repeat`) and up are sent separately, with the modifiers held. Caps Lock and Num Lock are tracked.
- The `key` and the text come from Puppeteer's US layout table, so Shift+1 is `!`, and Ctrl+A is a shortcut without text. Other layouts type US characters for now.
- The virtual `/keyboard` pane goes through the same dispatcher. Its Ctrl, Alt and Win keys latch until the next key, so Ctrl then C is Ctrl+C.

Mouse buttons (left, right, middle, back, forward), double-clicks, the wheel (100 px per notch) and Ctrl/Shift+click go through CDP `Input.dispatchMouseEvent`. There is one cursor per page, shared by the laser and the mouse.

- **Permissions:** reading `/dev/input` needs a permission ordinary users don't have. Without it the app logs how to grant it and the panes take the controllers only. The recommended udev `uaccess` rule is in the package's README (`node_modules/@kirknock/node-openxr-inputs/README.md`, "Permissions").
- **`inputs.grabInputs: true`:** takes the devices exclusively, so the desktop and the terminal stop seeing your typing while you're in VR. Ctrl+C on the keyboard then ends the app cleanly, and the grab is released when it ends.
- **Handing them over:** a button left of the keyboard pane's grab bar says who has the keyboard and mouse, and the trigger on it switches:
  - blue: the panes have them (grabbed with `grabInputs`, otherwise shared with the desktop);
  - gray: the other programs have them. Nothing is grabbed and the panes ignore them, so the desktop, and through it WayVR, gets them;
  - amber: the panes wait for a grab, while keys are still held or while another program holds a grab. The button then says what to do.

  A trigger press into a page that takes keyboard input (the `/test` pane) takes them back too. `InputOwnership` (the package's `hw-inputs/`) keeps the mode; `PaneHost`'s `physicalInputOwner` follows it.
- **Next to WayVR** (both on WiVRn or Monado, in either start order):
  - WayVR's own virtual devices are left alone (`inputs.ignoreDevices`), so its on-screen keyboard and laser mouse keep reaching the desktop.
  - With `grabInputs: true` the panes have the physical keyboard and mouse, and WayVR sees none of it until you switch the button to the other apps. WayVR's screens then get your typing through the desktop.
  - For WayVR's own apps, turn on WayVR's evdev input capture, switch the button to the other apps, then press Super+Z.
  - To take them back, press Super+Z again, then select the button or a pane. A grab tried while WayVR still holds its own shows amber with "WayVR has them: press Super+Z", and completes by itself once WayVR lets go.
  - WayVR's `--capture-input` grabs only once at start: don't combine it with `grabInputs: true` when this app is already running.
- **`inputs.noInputs: true`:** turns the physical keyboard and mouse off.
- **Tablets:** absolute pointers (VM tablets, touchscreens) aren't read.

### Video panes

Each feed in `videoPanes.feeds` is a phone running the xrcam camera app; its pane shows the phone's camera live (`@kirknock/node-openxr-video-source`: an encrypted WebSocket per phone, reconnecting, and H.264 decoded through the system's libavcodec in a worker per feed):

```json
"videoPanes": {
  "decoder": "auto",
  "feeds": [
    { "id": "kitchen", "label": "Kitchen phone", "url": "ws://192.168.1.20:8787/xrcam", "key": "the-key-from-the-phones-settings",
      "width": 1280, "height": 720, "fps": 30, "bitrateBps": 4000000 },
    { "id": "desk", "url": "ws://192.168.1.21:8787/xrcam", "key": "the-other-phones-key-000000", "width": 1920, "height": 1080, "fps": 30,
      "pose": { "position": [0.6, 1.45, 1.4], "rotation": [0, -0.1, 0, 0.995], "width": 0.8 } }
  ]
}
```

- `url` is the address on the phone's main screen, `key` the shared key from its settings (16 characters or more); `id` tells the feeds apart (unique), `label` is shown on the pane.
- `width`, `height`, `fps` (default 1280×720 at 30) and `bitrateBps`, `profile`, `rotation` are what to ask the phone for; the nearest mode it offers is used. `paused: true` starts the stream paused; `decoder` overrides the section's for one feed.
- A feed with a `pose` (world position, rotation as a quaternion, width in metres) is put there; the others go in a row 1.5 m in front of you on the first frame.
- `configs/webgpu.json`, `configs/passthrough.json` and `config.example.json` carry the sample `kitchen` feed: set its `url` and `key` to your phone's, or empty `feeds` for no video panes.
- The log names the feeds by id, never their keys. Without libavcodec (`libavcodec60` or similar) the app goes on without video panes; `npm run probe:decoder` shows which decoders open.

### Web pages

The panes' pages are developed with Vite and run with Express:

```bash
npm run web:dev                                 # Vite with hot reload on http://localhost:5173
npm run dev -- --config configs/vite.json       # the app's panes show Vite's pages ("headlessBrowser.webUrl"); no Express server
npm run build && npm run web:start              # the built pages from Express alone, without XR
```

### Finding Monado's manifest for `XR_RUNTIME_JSON`

`XR_RUNTIME_JSON` takes the path of a runtime's manifest, a small JSON file whose `runtime.library_path` points at the runtime library. Monado's is `openxr_monado.json`:

- **Monado from the distribution's packages** (Debian/Ubuntu: `libopenxr1-monado`): `/usr/share/openxr/1/openxr_monado.json`.
- **Monado installed from source** (`cmake --install`): `/usr/local/share/openxr/1/openxr_monado.json`, or `~/.local/share/openxr/1/` for an install into your home folder.
- **Monado built from source but not installed:** the build folder holds `openxr_monado-dev.json`, pointing at the library in that build.

To look it up:

```bash
dpkg -L libopenxr1-monado | grep '\.json$'                         # which manifest the package installed
ls /usr/share/openxr/1 /usr/local/share/openxr/1 ~/.local/share/openxr/1 2>/dev/null
find / -name 'openxr_monado*.json' 2>/dev/null                      # anywhere, including build folders
readlink -f ~/.config/openxr/1/active_runtime.json /etc/xdg/openxr/1/active_runtime.json   # the system's active runtime, if it is Monado
```

Then run with it, e.g. `XR_RUNTIME_JSON=/usr/share/openxr/1/openxr_monado.json scripts/run.sh`. If the `node-openxr-demo-scene` command or the target's `run.sh` reports it as not usable, the file is there but its `library_path` doesn't lead to an existing library (a relative path counts from the manifest's own folder).

### WebStorm

`.idea/` is checked in, with shared run configurations in `.idea/runConfigurations/` (debuggable, sources run through `node --import tsx`):

| Configuration | What it runs |
|---|---|
| App (WebGL2) / App (WebGPU) / App (passthrough) | `src/cli.ts` with the default config file / `--config configs/webgpu.json` / `--config configs/passthrough.json`; the runtime is chosen as by the command (set `XR_RUNTIME_JSON` in the configuration's environment for another) |
| Welcome scene GL smoke | `tests/welcome-scene-gl-smoke.ts` |
| npm build / npm typecheck / npm test | the npm scripts |

Personal IDE state (`.idea/workspace.xml` etc.) stays out of git through `.idea/.gitignore`.

## Packaging and deploying

These scripts are the same as demo-app's; they install the dependencies from npmjs.com. The package is a folder that needs only Node.js 24+ on the target: no npm, compiler or network.

```bash
scripts/package.sh [--no-zip]                  # out/node-openxr-demo-scene/ + out/node-openxr-demo-scene-<rev>.zip
scripts/deploy.sh user@host --run check        # rsync to ~/node-openxr-demo-scene on the target, then run ./run.sh check there
scripts/deploy.sh --zip user@host [dir] --run
scripts/deploy-local.sh [--start-monado] ...   # same package into /cache/tmp/node-openxr-local/node-openxr-demo-scene, run against local Monado
```

- **`package.sh`:** needs a `package-lock.json` and access to npmjs.com.
  - It builds (stamping `build.json` with the git rev and dirty flag) and refreshes the mirror.
  - It installs the production dependencies from the lockfile into the package, and checks that each shared library has a single copy.
  - It adds the headless Chrome (`browsers/`, above).
  - It trims koffi to this platform.
  - It builds for x86_64 only.
- **`deploy.sh`:** keeps the target's `logs/` and saves the output of `--run` in `target-logs/`.
- **On the target:** `./run.sh [--config <file>]`, or `./run.sh check`; the runtime is `XR_RUNTIME_JSON` if set (`XR_RUNTIME_JSON=/usr/share/openxr/1/openxr_wivrn.json ./run.sh`), else the active runtime, else Monado (probes, test pattern, headless Chrome). Every run is logged to `logs/`.

The package folder's name differs from demo-app's `node-openxr/`, so both can live side by side on the target.

## Upgrading

Check the latest versions (`npm view @kirknock/node-openxr-core version`, likewise for the others; `-dawn` is versioned on its own). Set them on the `@kirknock/node-openxr-*` entries in `package.json` and run `npm install`. If a release moves the shared libraries (`@babylonjs/*`, `iwer`, `koffi`, `@napi-rs/canvas`), change their pins to match. The packages' peer pins must equal this app's versions, or two copies get installed (startup warning).

## CI and releases

- **CI** (`.github/workflows/ci.yml`, every push to `main` and every PR): `npm ci`, typecheck, build, the `gl` tests on Mesa llvmpipe, and `npm pack --dry-run`. The app itself needs an OpenXR runtime and is tested by hand.
- **Release** (`.github/workflows/release.yml`, on a `v*` tag): the same checks, then `npm pack` and `npm publish` to npmjs.com through [trusted publishing](https://docs.npmjs.com/trusted-publishers) (OIDC, no npm token in GitHub, provenance attached), and a GitHub release with the tarball. A tag with a prerelease part (`v0.2.0-beta.1`) publishes under the `next` dist-tag.

```bash
npm version patch            # bumps package.json, commits, tags vX.Y.Z
git push --follow-tags       # the tag starts the Release workflow
npm pack --dry-run           # what the package contains (dist/, assets/, mirror/)
```
