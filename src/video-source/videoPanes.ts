/**
 * The settings' video feeds (videoPanes) as panes in the scene, through
 * @kirknock/node-openxr-video-source's VideoPanePlugin: one feed per phone (a
 * worker with its encrypted xrcam connection and an H.264 decoder from the
 * system's libavcodec), one pane per feed. A feed with a stored pose goes back
 * there; the others are put in a row in front of the user on the first XR
 * frame. Without feeds nothing is loaded; if the package can't start (no
 * libavcodec, say), the app goes on without them.
 */
import type { Scene, WebXRDefaultExperience } from "@babylonjs/core";
import { logger } from "@kirknock/node-openxr-core/log.js";
import type { VideoPaneConfig } from "./videoPaneConfig.js";

/** The panes of the configured feeds. */
export interface VideoPanes {
  /** The feeds shown, by id. */
  readonly ids: readonly string[];
  /** Removes the panes and stops the feeds (their workers and connections). */
  dispose(): Promise<void>;
}

const log = logger("video");

/** The section for the log: the decoder and the feeds' ids, never their keys. */
export function describeVideoPanes(config: VideoPaneConfig): string {
  const ids = config.feeds.map((feed) => feed.id);
  return `decoder=${config.decoder} vaapiDevice=${config.vaapiDevice} ${ids.length} feed(s)${ids.length > 0 ? `: ${ids.join(", ")}` : ""}`;
}

/** Puts a pane per configured feed in the scene; null without feeds or if the package can't start. */
export async function startVideoPanes(scene: Scene, xr: WebXRDefaultExperience, config: VideoPaneConfig): Promise<VideoPanes | null> {
  if (config.feeds.length === 0) return null;
  try {
    // Loaded only here, so a run without feeds never loads the decoder's parts.
    const { VideoPanePlugin } = await import("@kirknock/node-openxr-video-source/video-source-node/video-pane-plugin.js");
    const plugin = new VideoPanePlugin(scene, xr, config);
    return { ids: [...plugin.videoPanes.keys()], dispose: () => plugin.dispose() };
  } catch (err) {
    log.warn("no video panes:", err);
    return null;
  }
}
