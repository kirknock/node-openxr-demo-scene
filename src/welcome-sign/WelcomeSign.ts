/**
 * A big flat sign with a few centred lines of text, plain Babylon.js on a
 * DynamicTexture. It is unlit (the text is its emissive colour), so it reads
 * the same under any light, and it is not pickable.
 *
 * The font is registered with @napi-rs/canvas (the platform's canvas), so
 * unlike src/app this is not browser code: a target may have no system fonts,
 * and without one of its own the canvas draws a box per letter.
 */
import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Texture, type Mesh, type Scene } from "@babylonjs/core";
import { GlobalFonts } from "@napi-rs/canvas";

export interface WelcomeSignOptions {
  /** Lines of text, top to bottom (default "Welcome to OpenXR", "with Babylon.js", "and Node.js"). */
  lines?: readonly string[];
  /** Width in metres; the height follows the texture's aspect (default 3.2). */
  width?: number;
  /** Centre in the world (default 0, 2.4, 4: above and behind the helmet). */
  position?: { x: number; y: number; z: number };
  /** Font, relative to the working directory (default assets/fonts/DejaVuSans-Bold.ttf). */
  fontPath?: string;
}

export interface WelcomeSign {
  readonly mesh: Mesh;
  dispose(): void;
}

const FONT_FAMILY = "WelcomeSignFont";
const TEXTURE_WIDTH = 2048;
const TEXTURE_HEIGHT = 1024;
const FONT_PX = 200;
const LINE_HEIGHT_PX = 260;
const BORDER_PX = 24;
const BACKGROUND = "#0b1a2e";
const BORDER = "#3fa9f5";
const TEXT = "#ffffff";

export function createWelcomeSign(scene: Scene, options: WelcomeSignOptions = {}): WelcomeSign {
  const lines = options.lines ?? ["Welcome to OpenXR", "with Babylon.js", "and Node.js"];
  const width = options.width ?? 3.2;
  const { x, y, z } = options.position ?? { x: 0, y: 2.4, z: 4 };
  const fontPath = options.fontPath ?? "assets/fonts/DejaVuSans-Bold.ttf";
  if (!GlobalFonts.has(FONT_FAMILY) && GlobalFonts.registerFromPath(fontPath, FONT_FAMILY) === null) {
    console.warn(`[sign] cannot load the font ${fontPath}; the text uses the system's`);
  }

  const texture = new DynamicTexture("welcomeSignTexture", { width: TEXTURE_WIDTH, height: TEXTURE_HEIGHT }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const ctx = texture.getContext() as ReturnType<DynamicTexture["getContext"]> & { textBaseline: string; textAlign: string };
  ctx.fillStyle = BORDER;
  ctx.fillRect(0, 0, TEXTURE_WIDTH, TEXTURE_HEIGHT);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(BORDER_PX, BORDER_PX, TEXTURE_WIDTH - 2 * BORDER_PX, TEXTURE_HEIGHT - 2 * BORDER_PX);
  ctx.font = `bold ${FONT_PX}px ${FONT_FAMILY}`;
  ctx.fillStyle = TEXT;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Shrinks the font for a line too long for the sign, rather than cutting it.
  const maxTextWidth = TEXTURE_WIDTH - 8 * BORDER_PX;
  const top = TEXTURE_HEIGHT / 2 - ((lines.length - 1) * LINE_HEIGHT_PX) / 2;
  lines.forEach((line, i) => {
    const measured = ctx.measureText(line).width;
    const px = measured > maxTextWidth ? Math.floor((FONT_PX * maxTextWidth) / measured) : FONT_PX;
    ctx.font = `bold ${px}px ${FONT_FAMILY}`;
    ctx.fillText(line, TEXTURE_WIDTH / 2, top + i * LINE_HEIGHT_PX);
  });
  texture.update();

  const material = new StandardMaterial("welcomeSignMat", scene);
  material.disableLighting = true;
  material.emissiveTexture = texture;
  material.diffuseColor = Color3.Black();
  const mesh = MeshBuilder.CreatePlane("welcomeSign", { width, height: (width * TEXTURE_HEIGHT) / TEXTURE_WIDTH }, scene);
  mesh.position.set(x, y, z);
  mesh.material = material;
  mesh.isPickable = false;

  const dispose = (): void => {
    mesh.dispose();
    material.dispose();
    texture.dispose();
  };
  scene.onDisposeObservable.addOnce(dispose);
  return { mesh, dispose };
}
