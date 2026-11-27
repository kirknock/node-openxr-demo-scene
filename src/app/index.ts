/**
 * The application: ordinary browser-style Babylon.js WebXR code. Given a
 * canvas it creates the engine and scene, enters XR and starts the render
 * loop. Nothing under src/app/ knows about Node.js, OpenXR or the platform:
 * it imports only @babylonjs/*, @kirknock/node-openxr-babylonjs and its own files, so it would
 * run unchanged in a browser. Log with console.log("[channel] …").
 */
import { Vector3 } from "@babylonjs/core";
import { createEngine, type Canvas, type Renderer } from "@kirknock/node-openxr-babylonjs/create-engine.js";
import { loadAsset } from "@kirknock/node-openxr-babylonjs/load-asset.js";
import { setupXr, type AppXr } from "@kirknock/node-openxr-babylonjs/xr.js";
import { createScene } from "./scene.js";
import { warmUpNearInteraction } from "./near-interaction-warmup.js";
import { createWelcomeSign } from "../welcome-sign/WelcomeSign.js";

/** Relative to the page location, i.e. the working directory. */
const HELMET_URL = "assets/DamagedHelmet.glb";

export async function startApp(canvas: Canvas, renderer: Renderer = "webgl2"): Promise<AppXr> {
  const engine = await createEngine(canvas, renderer);
  const { scene, floor } = createScene(engine);
  const xr = await setupXr(scene, floor);
  warmUpNearInteraction(xr.xr);
  createWelcomeSign(scene);
  const helmet = await loadAsset(scene, HELMET_URL, { center: new Vector3(0, 1.4, 2.2), height: 0.5 });
  scene.onBeforeRenderObservable.add(() => {
    helmet.root.rotation.y = (performance.now() / 1000) * 0.4;
  });
  engine.runRenderLoop(() => scene.render());
  return xr;
}
