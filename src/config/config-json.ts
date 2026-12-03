import type { XrEnv } from "@kirknock/node-openxr-core/config/xr-env.js";

/** The config file's JSON object. */
export interface ConfigJson {
  /** The demo scene's name. */
  name: string;
  /** Stop after this many frames; 0 runs until the session ends (Ctrl+C). A whole number, 0 or more. */
  frames: number;
  /** node-openxr-core's XR_* settings (core's config/xr-env-config.ts). */
  env: XrEnv;
}
