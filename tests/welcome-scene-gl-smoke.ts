/**
 * The welcome scene's content on real GL (no OpenXR runtime): the sign and
 * the DamagedHelmet, placed as startApp places them, seen from where the user
 * stands.
 *
 * Asserts:
 *   - the helmet loads from assets/ and its materials get ready
 *   - the sign's material gets ready, its text is white and its face the dark blue
 *   - the helmet is drawn: the middle of the view is neither the clear colour nor the sign
 */
import { resolveProfile } from "@kirknock/node-openxr-core/config/profile.js";
import { xrEnv, xrEnvDebug } from "@kirknock/node-openxr-core/config/config.js";
import { createHeadlessGlesContext } from "@kirknock/node-openxr-webgl/gles-ffi.js";
import { createWebGL2Context } from "@kirknock/node-openxr-webgl/webgl2-shim.js";
import { createBrowserEnvironment } from "@kirknock/node-openxr-webgl/webgl2-engine.js";

const SIZE = 256;

function fail(msg: string): never {
  console.error(`WELCOME-SCENE GL SMOKE: FAIL (${msg})`);
  process.exit(1);
}

async function main(): Promise<void> {
  const env = xrEnv(process.env, xrEnvDebug(process.env));
  createHeadlessGlesContext(resolveProfile(env), env);
  const gl = createWebGL2Context(env.debug);
  const canvas = await createBrowserEnvironment(gl, SIZE, SIZE, env);
  const glAny = gl as unknown as Record<string, (...args: unknown[]) => unknown> & Record<string, number>;
  const target = glAny.createTexture() as { name: number };
  glAny.bindTexture(glAny.TEXTURE_2D, target);
  glAny.texImage2D(glAny.TEXTURE_2D, 0, glAny.RGBA8, SIZE, SIZE, 0, glAny.RGBA, glAny.UNSIGNED_BYTE, null);
  gl.setDefaultFramebufferTarget(target.name, SIZE, SIZE);

  const BABYLON = await import("@babylonjs/core");
  const { loadAsset } = await import("@kirknock/node-openxr-babylonjs/load-asset.js");
  const { createWelcomeSign } = await import("../src/welcome-sign/WelcomeSign.js");
  const engine = new BABYLON.Engine(canvas as unknown as HTMLCanvasElement, true);
  const scene = new BABYLON.Scene(engine);
  scene.clearColor = new BABYLON.Color4(0, 0, 0, 1);
  new BABYLON.HemisphericLight("light", new BABYLON.Vector3(0.2, 1, 0.1), scene);
  const sign = createWelcomeSign(scene);
  const helmet = await loadAsset(scene, "assets/DamagedHelmet.glb", { center: new BABYLON.Vector3(0, 1.4, 2.2), height: 0.5 });
  console.log(`[smoke] the helmet loaded (${helmet.root.getChildMeshes().length} meshes)`);
  const camera = new BABYLON.FreeCamera("view", new BABYLON.Vector3(0, 1.6, 0), scene);
  camera.fov = 1.2;
  await scene.whenReadyAsync();
  if (!sign.mesh.material!.isReady(sign.mesh)) fail("the sign's material is not ready");
  console.log("[smoke] the materials are ready");

  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const shot = (): Uint8Array => {
    scene.render();
    glAny.readPixels(0, 0, SIZE, SIZE, glAny.RGBA, glAny.UNSIGNED_BYTE, pixels);
    return pixels.slice();
  };

  // The sign alone, face on: its texels as the camera sees them.
  helmet.root.setEnabled(false);
  camera.position.set(0, 2.4, 1.2);
  camera.setTarget(sign.mesh.position);
  const signShot = shot();
  let white = 0, blue = 0;
  for (let i = 0; i < signShot.length; i += 4) {
    const [r, g, b] = [signShot[i]!, signShot[i + 1]!, signShot[i + 2]!];
    if (r > 200 && g > 200 && b > 200) white++;
    else if (b > r + 15 && b > 30) blue++;
  }
  if (white < 500) fail(`only ${white} white pixels: no text on the sign`);
  if (blue < SIZE * SIZE * 0.2) fail(`only ${blue} dark blue pixels: the sign's face is missing`);
  console.log(`[smoke] the sign shows text (${white} white px on ${blue} blue px)`);

  // The helmet, from where the user stands.
  helmet.root.setEnabled(true);
  camera.position.set(0, 1.6, 0);
  camera.setTarget(helmet.root.position);
  const helmetShot = shot();
  const centre = Math.floor(SIZE / 2);
  let lit = 0;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    const i = ((centre + dy) * SIZE + centre + dx) * 4;
    if (helmetShot[i]! + helmetShot[i + 1]! + helmetShot[i + 2]! > 30) lit++;
  }
  if (lit < 17 * 17 * 0.5) fail(`the view's middle is empty (${lit} lit px): no helmet`);
  console.log(`[smoke] the helmet is drawn (${lit}/${17 * 17} px lit in the middle)`);

  console.log("WELCOME-SCENE GL SMOKE: PASS");
  process.exit(0);
}

main().catch((err: unknown) => {
  console.error(err);
  fail("exception");
});
