/**
 * The application: ordinary browser-style Babylon.js WebXR code. Given a
 * canvas it creates the engine and scene, enters XR and starts the render
 * loop. Nothing under src/app/ knows about OpenXR or the platform: it imports
 * only @babylonjs/*, @kirknock/node-openxr-babylonjs, @kirknock/node-openxr-headless (the panes,
 * which drive a headless Chrome through Puppeteer, so need Node.js) and its
 * own files. Log with console.log("[channel] …").
 */
import { Vector3, type Scene, type WebXRDefaultExperience } from "@babylonjs/core";
import { createEngine, type Canvas, type Renderer } from "@kirknock/node-openxr-babylonjs/create-engine.js";
import { loadAsset } from "@kirknock/node-openxr-babylonjs/load-asset.js";
import { setupXr, type AppXr } from "@kirknock/node-openxr-babylonjs/xr.js";
import { CommonPaneInteractions, type KeyboardLayoutSource, type KeyboardSettings } from "@kirknock/node-openxr-headless";
import { createScene } from "./scene.js";
import { warmUpNearInteraction } from "./near-interaction-warmup.js";
import { startPaneDemo, type PanePhysicalInput } from "./pane-demo.js";
import { createWelcomeSign } from "../welcome-sign/WelcomeSign.js";

/** Relative to the page location, i.e. the working directory. */
const HELMET_URL = "assets/DamagedHelmet.glb";

export interface AppOptions {
  /** Whether the dot-grid floor is drawn (default true); hidden, it still works for teleporting. */
  isFloorVisible?: boolean;
  /** The web server's base address for the headless browser panes; without it there are none. */
  webUrl?: string;
  /** The PC's real keyboard and mouse for the panes; without it they take the controllers only. */
  physicalInput?: PanePhysicalInput;
  /** How the thumbstick moves and sizes the panes; one instance for all of them (default: the default settings). */
  paneInteractions?: CommonPaneInteractions;
  /** The virtual keyboard page asked for a keyboard layout (its sendLayout); without it the request is dropped. */
  onLayoutRequest?: (layout: string) => void;
  /** The keyboard layout the panes assume (the package's hw-inputs/ LayoutSwitcherSource); without it, unknown. */
  keyboardLayout?: KeyboardLayoutSource;
  /** What the virtual keyboard page is told when it asks for its settings; without them it keeps its own. */
  keyboardSettings?: KeyboardSettings;
  /** Called once the scene and XR are set up, before the first frame: for content the app doesn't know (the video panes). */
  onScene?: (scene: Scene, xr: WebXRDefaultExperience) => void;
}

export async function startApp(canvas: Canvas, renderer: Renderer = "webgl2", options: AppOptions = {}): Promise<AppXr> {
  const engine = await createEngine(canvas, renderer);
  const { scene, floor } = createScene(engine);
  floor.isVisible = options.isFloorVisible ?? true;
  const xr = await setupXr(scene, floor);
  warmUpNearInteraction(xr.xr);
  options.onScene?.(scene, xr.xr);
  if (options.webUrl !== undefined) {
    startPaneDemo(scene, xr.xr, {
      webUrl: options.webUrl,
      interactions: options.paneInteractions ?? new CommonPaneInteractions(),
      physicalInput: options.physicalInput,
      onLayoutRequest: options.onLayoutRequest,
      keyboardLayout: options.keyboardLayout,
      keyboardSettings: options.keyboardSettings,
    });
  }
  createWelcomeSign(scene);
  const helmet = await loadAsset(scene, HELMET_URL, { center: new Vector3(0, 1.4, 2.2), height: 0.5 });
  scene.onBeforeRenderObservable.add(() => {
    helmet.root.rotation.y = (performance.now() / 1000) * 0.4;
  });
  engine.runRenderLoop(() => scene.render());
  return xr;
}

