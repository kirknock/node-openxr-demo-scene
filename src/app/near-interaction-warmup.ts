/**
 * Draws Babylon's near-interaction visuals once, out of sight, as soon as they
 * exist, so getting close to a pane does not freeze the frame.
 *
 * What went wrong: on the target, rendering stalled when the user came close to
 * a pane, just as the near-interaction orb appeared.
 *  1. Trigger: a movable pane's meshes are near-grabbable. When the point just
 *     ahead of a controller gets within 10 cm of one, Babylon shows its orb
 *     ("PickSphere", a NodeMaterial) and a picked-point dot ("nearInteraction",
 *     a StandardMaterial), made per controller and hidden until then.
 *  2. Stall: their first draw compiles their shaders, and the GPU driver does
 *     more of its own on a program's first draw. On real GL here that frame
 *     took ~20 ms against ~2 ms; compiling ahead with forceCompilationAsync
 *     left ~10 ms of it, drawing once left none.
 * The fix: when a visual gets its material, a copy of it (same geometry and
 * material, so the same program) is drawn for one frame at a size of 0.1 mm,
 * then disposed. The feature's own meshes are left alone. The cost moves to
 * the session's start, when each controller is added.
 *
 * The mesh names are Babylon's (WebXRNearInteraction, @babylonjs/core 9.33.2).
 */
import { Mesh, UtilityLayerRenderer, type AbstractMesh, type Scene, type WebXRDefaultExperience } from "@babylonjs/core";

const VISUALS = new Set(["PickSphere", "nearInteraction"]);
/** Small enough to see nothing, not 0: Babylon does not draw a mesh with a zero scale. */
const WARMUP_SCALE = 1e-4;
/** A copy not drawn by then (a material that never gets ready) is given up. */
const MAX_FRAMES = 600;

/** Warms up the near-interaction visuals of the default experience's feature, if it has one. */
export function warmUpNearInteraction(xr: WebXRDefaultExperience): void {
  if (xr.nearInteraction === undefined) return;
  // The default experience puts them in the default utility layer; a scene of its own would hold them otherwise.
  warmUpNearInteractionVisuals(UtilityLayerRenderer.DefaultUtilityLayer.utilityLayerScene);
  warmUpNearInteractionVisuals(xr.baseExperience.camera.getScene());
}

/** Draws each near-interaction visual in the scene, those there now and those added later, once. */
export function warmUpNearInteractionVisuals(scene: Scene): void {
  const visit = (mesh: AbstractMesh): void => {
    // Both are spheres: a Mesh, which tells when it has been drawn.
    if (!VISUALS.has(mesh.name) || !(mesh instanceof Mesh)) return;
    if (mesh.material !== null) {
      drawCopyOnce(scene, mesh);
      return;
    }
    // The orb's material is parsed from a snippet: it comes after the mesh.
    mesh.onMaterialChangedObservable.addOnce(() => drawCopyOnce(scene, mesh));
  };
  for (const mesh of scene.meshes) visit(mesh);
  scene.onNewMeshAddedObservable.add(visit);
}

function drawCopyOnce(scene: Scene, mesh: Mesh): void {
  const copy = mesh.clone(`${mesh.name}Warmup`, null, true);
  copy.isVisible = true;
  copy.isPickable = false;
  copy.scaling.setAll(WARMUP_SCALE);
  copy.alwaysSelectAsActiveMesh = true;
  let drawn = false;
  copy.onAfterRenderObservable.addOnce(() => {
    drawn = true;
  });
  // Babylon skips a mesh until its material is ready: with parallel compilation that can take frames.
  // The copy goes once the whole frame is drawn, not while the scene still walks its meshes.
  let frames = 0;
  const afterFrame = scene.onAfterRenderObservable.add(() => {
    frames++;
    if (!drawn && frames < MAX_FRAMES) return;
    scene.onAfterRenderObservable.remove(afterFrame);
    copy.dispose();
    if (drawn) console.log(`[near] drew ${mesh.name} ahead of its first use (${frames} frames)`);
    else console.warn(`[near] ${mesh.name} was not drawn in ${MAX_FRAMES} frames; its first use may stall`);
  });
}
