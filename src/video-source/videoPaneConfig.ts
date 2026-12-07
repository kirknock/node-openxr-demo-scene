/**
 * The settings file's "videoPanes" section: the phones whose camera feeds are
 * shown as panes, and the decoder. It is @kirknock/node-openxr-video-source's
 * own VideoPaneConfig, so the section reads the same as in that package's apps:
 *
 *   "videoPanes": { "decoder": "auto", "vaapiDevice": "/dev/dri/renderD128",
 *     "feeds": [ { "id": "kitchen", "label": "Kitchen phone", "url": "ws://192.168.1.20:8787/xrcam",
 *                  "key": "<the phone's key>", "width": 1280, "height": 720, "fps": 30, "bitrateBps": 4000000,
 *                  "pose": { "position": [0.6, 1.45, 1.4], "rotation": [0, -0.1, 0, 0.995], "width": 0.8 } } ] }
 *
 * No feeds (the default) is no video panes. The config module loads this
 * before the platform: the package's config module imports nothing.
 */
export {
  DECODER_KINDS,
  VideoPaneConfig,
  VideoPaneConfigEntry,
  type DecoderKind,
  type PanePose,
  type StreamRotation,
  type VideoPaneConfigEntryJson,
  type VideoPaneConfigJson,
} from "@kirknock/node-openxr-video-source/video-source-node/video-pane-config.js";
