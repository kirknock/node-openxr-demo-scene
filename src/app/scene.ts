/**
 * The scene, plain Babylon.js: light and the see-through dot-grid floor (also
 * the teleportation floor). The content (the helmet and the sign) is added by
 * startApp.
 */
import { Color4, HemisphericLight, Vector3, type AbstractEngine, type Mesh, type Scene } from "@babylonjs/core";
import * as BABYLON from "@babylonjs/core";
import { createDotGridFloor } from "@kirknock/node-openxr-babylonjs/dot-grid-floor.js";

export interface AppScene {
  scene: Scene;
  /** The teleportation floor. */
  floor: Mesh;
}

export function createScene(engine: AbstractEngine): AppScene {
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = new Color4(0.06, 0.07, 0.11, 1);
  new HemisphericLight("light", new Vector3(0.2, 1, 0.1), scene);
  const floor = createDotGridFloor(BABYLON, scene);
  return { scene, floor };
}
