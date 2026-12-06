/**
 * Three movable panes side by side ahead of the user, placed once the head pose
 * is known, showing pages of the web server (src/web-server) from one
 * headless Chrome. With the laser on an image, the trigger left-clicks that
 * page and A or X right-clicks it; a pane moves by its grab bar, and the
 * thumbstick on that bar moves it closer or farther while held down or up,
 * and makes it smaller or bigger (left, right), as the app's
 * CommonPaneInteractions says.
 * Left to right: the /keyboard page, the /table page and the /test page.
 * Clicking /test selects it; what /keyboard sends then goes to its page, and
 * so do the PC's real keys. /table takes no keyboard input.
 * The PC's mouse drives the pane a laser last moved on or clicked.
 * A button left of the keyboard pane's grab bar hands the PC's keyboard and
 * mouse to the other programs (the desktop, WayVR) and back; clicking into
 * /test takes them back too.
 * The keyboard pane appears only once its page says its keys are drawn
 * (reveal "page-signal"); the others show Chrome's frames from the start.
 */
import type { Scene, WebXRDefaultExperience } from "@babylonjs/core";
import { logger } from "@kirknock/node-openxr-core/log.js";
import {
  type CommonPaneInteractions,
  HeadlessPane,
  PaneHost,
  type PaneReveal,
  placementInFrontOfUser,
  type KeyboardLayoutSource,
  type KeyboardSettings,
  createInputModeButton,
  INPUT_MODE_BUTTON_WIDTH,
  type PhysicalInputOwner,
  type PhysicalInputSource,
} from "@kirknock/node-openxr-headless";
import { pageUrl } from "../web-server/server.js";
import { BUNDLED_CHROME } from "./bundled-chrome.js";

/** A PC keyboard and mouse for the panes (@kirknock/node-openxr-headless/hw-inputs opens the real ones). */
export interface PanePhysicalInput {
  source: PhysicalInputSource;
  /** The devices are grabbed: Ctrl+C on the keyboard ends the app, as the terminal gets no keys. */
  readonly grabbed: boolean;
  /** Who has the devices; with it the panes get a button that hands them to the desktop and WayVR and back. */
  readonly owner?: PhysicalInputOwner;
}

interface PanelMetadata {
  name: string;
  acceptsKeyboard: boolean;
  isVirtualKeyboard: boolean;
  /** The page's path on the web server. */
  path: string;
  pageWidth: number;
  pageHeight: number;
  /** Metres to the user's right; negative is left. */
  offsetX: number;
  /** When the pane first shows its page (default "immediately"). */
  reveal?: PaneReveal;
}

/** Metres above eye level. */
const OFFSET_Y = 0.5;

const PANELS: readonly PanelMetadata[] = [
  {
    name: "Keyboard",
    acceptsKeyboard: false,
    isVirtualKeyboard: true,
    path: "/keyboard",
    pageWidth: 1920,
    pageHeight: 400,
    offsetX: -1.0,
    // The page calls xr_pane_ready once its keys are drawn: no blank pane while it loads.
    reveal: "page-signal",
  },
  {
    // Between the other two: 1024 px is 0.64 m, clear of the keyboard's edge at -0.4 m and /test's at 0.75 m.
    // The table and its total end at about 440 px.
    name: "Table",
    acceptsKeyboard: false,
    isVirtualKeyboard: false,
    path: "/table",
    pageWidth: 1024,
    pageHeight: 480,
    offsetX: 0,
  },
  {
    name: "Page",
    acceptsKeyboard: true,
    isVirtualKeyboard: false,
    path: "/test",
    pageWidth: 800,
    pageHeight: 600,
    offsetX: 1.0,
  },
];

const log = logger("pane");

export interface PaneDemoOptions {
  /** The web server's base address, whatever its host and port. */
  webUrl: string;
  /** How the thumbstick moves and sizes the panes; one instance for all of them. */
  interactions: CommonPaneInteractions;
  /** The PC's keyboard and mouse; without it the panes take the controllers only. */
  physicalInput?: PanePhysicalInput;
  /** The virtual keyboard page asked for a keyboard layout (PaneHostOptions.onLayoutRequest). */
  onLayoutRequest?: (layout: string) => void;
  /** The keyboard layout the panes follow (PaneHostOptions.keyboardLayout). */
  keyboardLayout?: KeyboardLayoutSource;
  /** What the virtual keyboard page is told when it asks for its settings (PaneHostOptions.keyboardSettings). */
  keyboardSettings?: KeyboardSettings;
}

/**
 * Opens each panel's page on its pane, in one browser: keyboard focus is per
 * browser. Returns the host, which closes them all, Chrome last.
 */
async function showPages(
  xr: WebXRDefaultExperience,
  panels: ReadonlyArray<{ metadata: PanelMetadata; pane: HeadlessPane }>,
  { webUrl, interactions, physicalInput, onLayoutRequest, keyboardLayout, keyboardSettings }: PaneDemoOptions,
): Promise<PaneHost> {
  await using stack = new AsyncDisposableStack();
  // The panes are the host's once it has them; until then, these.
  for (const { pane } of panels) stack.defer(() => pane.dispose());
  const host = await PaneHost.start(xr, interactions, {
    launch: { leaveSignalsToCaller: true, bundledExecutablePath: BUNDLED_CHROME },
    physicalInput: physicalInput?.source,
    physicalInputOwner: physicalInput?.owner,
    // While grabbed the terminal gets no keys: Ctrl+C on the keyboard ends the app the usual way.
    onInterrupt: physicalInput?.grabbed === true ? () => process.kill(process.pid, "SIGINT") : undefined,
    onLayoutRequest,
    keyboardLayout,
    keyboardSettings,
  });
  stack.use(host);
  for (const { metadata, pane } of panels) {
    const { acceptsKeyboard, isVirtualKeyboard, path, pageWidth, pageHeight, reveal } = metadata;
    await host.open(pane, { url: pageUrl(webUrl, path), width: pageWidth, height: pageHeight, acceptsKeyboard, isVirtualKeyboard, reveal });
  }
  stack.move();
  return host;
}

/** Shows the panes, with the pages of the web server at options.webUrl. */
export function startPaneDemo(scene: Scene, xr: WebXRDefaultExperience, options: PaneDemoOptions): void {
  const { webUrl } = options;
  console.log(`[pane] panels from ${webUrl}:`, PANELS.map((panel) => panel.path).join(" "));

  // On the first frame the head pose is known, and the platform handles signals,
  // which this browser leaves to it: a browser started earlier could outlive a Ctrl+C.
  xr.baseExperience.sessionManager.onXRFrameObservable.addOnce(() => {
    const panels = PANELS.map((metadata) => {
      const placement = placementInFrontOfUser(xr.baseExperience.camera, { offsetX: metadata.offsetX, offsetY: OFFSET_Y });
      const pane = new HeadlessPane(scene, {
        name: metadata.name,
        canResizeByUser: true,
        canBeMovedByUser: true,
        canAutoResize: true,
        position: placement.position,
        rotation: placement.rotation,
        widthInPixels: metadata.pageWidth,
        heightInPixels: metadata.pageHeight,
      });
      // Who has the PC's keyboard and mouse, switched by laser: beside the virtual keyboard's grab bar.
      const owner = options.physicalInput?.owner;
      if (metadata.isVirtualKeyboard && owner !== undefined) pane.attach(createInputModeButton(scene, xr, owner).mesh, INPUT_MODE_BUTTON_WIDTH);
      // A pane that waits for its page is shown by its PageView.
      if (metadata.reveal !== "page-signal") pane.show();
      return { metadata, pane };
    });
    const host = showPages(xr, panels, options).catch((err: unknown) => {
      log.warn("starting the browser failed:", err);
      return null;
    });
    scene.onDisposeObservable.addOnce(() => {
      host
        .then((opened) => opened?.[Symbol.asyncDispose]())
        .catch((err: unknown) => {
          log.warn("closing the browser failed:", err);
        });
    });
    log.info("panes shown");
  });
}
