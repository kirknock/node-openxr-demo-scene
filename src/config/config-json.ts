import type { XrEnv } from "@kirknock/node-openxr-core/config/xr-env.js";
import type { HeadlessBrowserConfigJson } from "@kirknock/node-openxr-headless/config/headless-browser-config.js";
import type { InputsConfigJson } from "@kirknock/node-openxr-headless/config/inputs-config.js";
import type { VideoPaneConfigJson } from "../video-source/videoPaneConfig.js";

/** The config file's JSON object. */
export interface ConfigJson {
  /** The demo scene's name. */
  name: string;
  /** Stop after this many frames; 0 runs until the session ends (Ctrl+C). A whole number, 0 or more. */
  frames: number;
  /** Whether the dot-grid floor is drawn; hidden, it still works for teleporting. */
  isFloorVisible: boolean;
  /** The PC's keyboards and mice and the keyboard switcher (inputs-config.ts). */
  inputs: InputsConfigJson;
  /** The panes, their headless Chrome and their web server (headless-browser-config.ts). */
  headlessBrowser: HeadlessBrowserConfigJson;
  /** The phones' camera feeds shown as panes (src/video-source, @kirknock/node-openxr-video-source). */
  videoPanes: VideoPaneConfigJson;
  /** node-openxr-core's XR_* settings (core's config/xr-env-config.ts). */
  env: XrEnv;
}
