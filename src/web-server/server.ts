/**
 * Serves the web pages the panes show (client/, built by Vite into dist/web)
 * with Express. There is no router on the server: like Vite's dev server, it
 * answers every other GET with index.html, and the client picks the page from
 * the path (/keyboard, /table, /test).
 *
 * The port is a preference, not a requirement: if it is taken, the next free
 * one is used (see choosePort), and callers build page addresses from
 * WebServer.url / pageUrl, never from a port of their own.
 *
 * For development, `npm run web:dev` serves client/ from Vite with hot reload
 * instead; give the app its address in the settings file's
 * "headlessBrowser.webUrl" (configs/vite.json).
 */
import { existsSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

/** Two levels up from this file, whether it runs as src/web-server/server.ts or dist/web-server/server.js. */
const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** Where `npm run build` puts the client. */
export const WEB_ROOT = join(packageRoot, "dist", "web");

export const DEFAULT_PORT = 5180;
/** Ports tried from the preferred one up before leaving the choice to the system. */
const PORT_ATTEMPTS = 10;

export interface WebServerOptions {
  /** The preferred port (default 5180): taken, the next free one is used. 0 lets the system pick. */
  port?: number;
  /** Default 127.0.0.1: only this machine. 0.0.0.0 lets other devices open the pages. */
  host?: string;
}

export interface WebServer {
  /** The pages' base address on this machine, e.g. http://127.0.0.1:5180, without a trailing slash. */
  url: string;
  port: number;
  close(): Promise<void>;
}

/** A page's address on a server, from its base address (with or without a trailing slash) and path. */
export function pageUrl(baseUrl: string, path: string): string {
  return new URL(path.replace(/^\/+/, ""), baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`).href;
}

/** Whether a port can be listened on at host now. */
export function isPortFree(port: number, host: string): Promise<boolean> {
  return new Promise((resolveFree) => {
    const probe = createServer();
    probe.once("error", () => resolveFree(false));
    probe.listen({ port, host, exclusive: true }, () => probe.close(() => resolveFree(true)));
  });
}

/**
 * The first free port of preferred, preferred + 1, ... (PORT_ATTEMPTS of
 * them), or 0, which has the system pick one, if none is.
 */
export async function choosePort(preferred: number, host: string): Promise<number> {
  if (preferred === 0) return 0;
  for (let port = preferred; port < preferred + PORT_ATTEMPTS && port <= 65535; port++) {
    if (await isPortFree(port, host)) return port;
  }
  return 0;
}

/** Where this machine reaches a server listening on host: a wildcard address is reached on the loopback. */
function reachableHost(host: string): string {
  if (host === "0.0.0.0" || host === "") return "127.0.0.1";
  if (host === "::") return "[::1]";
  return host.includes(":") ? `[${host}]` : host;
}

export async function startWebServer(options: WebServerOptions = {}): Promise<WebServer> {
  const index = join(WEB_ROOT, "index.html");
  if (!existsSync(index)) throw new Error(`no web client at ${WEB_ROOT} (run npm run build)`);

  const app = express();
  app.use(express.static(WEB_ROOT, { index: false }));
  // Relative to root: with an absolute path, send rejects any dot-folder on the way,
  // such as the AppImage's mount point /tmp/.mount_*, and every page would be a 404.
  app.get("/{*path}", (_req, res) => res.sendFile("index.html", { root: WEB_ROOT }));

  const host = options.host ?? "127.0.0.1";
  const preferred = options.port ?? DEFAULT_PORT;
  const listen = (port: number) =>
    new Promise<ReturnType<typeof app.listen>>((resolveListen, reject) => {
      const listening = app.listen(port, host, (err?: Error) => (err ? reject(err) : resolveListen(listening)));
    });
  let server: ReturnType<typeof app.listen>;
  try {
    server = await listen(await choosePort(preferred, host));
  } catch (err) {
    // Taken between the check and the listen: the system picks one instead.
    if ((err as NodeJS.ErrnoException).code !== "EADDRINUSE") throw err;
    server = await listen(0);
  }
  const { port } = server.address() as AddressInfo;
  const url = `http://${reachableHost(host)}:${port}`;
  if (port !== preferred && preferred !== 0) console.log(`[web] port ${preferred} was not free, using ${port}`);
  console.log(`[web] serving ${WEB_ROOT} on ${url} (listening on ${host})`);
  return {
    url,
    port,
    close: () =>
      new Promise<void>((resolveClose, reject) => {
        server.closeAllConnections();
        server.close((err) => (err ? reject(err) : resolveClose()));
      }),
  };
}
