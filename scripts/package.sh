#!/usr/bin/env bash
# Builds a self-contained package for testing on a target machine with the
# same OS/architecture and Node.js 24+ (no npm, compiler or network needed
# there):
#
#   out/node-openxr-demo-scene/                  the package folder (rsync-able)
#     dist/  assets/  mirror/  node_modules/ (production only, installed from
#            npmjs.com by the lockfile, @kirknock/node-openxr-dawn included)  package.json  run.sh
#   out/node-openxr-demo-scene-<rev>[-dirty].zip one top-level folder: node-openxr-demo-scene/
#
# The @kirknock/node-openxr-* packages are the versions package-lock.json pins; to package
# newer ones, bump them in package.json and npm install first.
#
# Usage: scripts/package.sh [--no-zip]
# On the target: unzip -o node-openxr-demo-scene-<rev>.zip && cd node-openxr-demo-scene && ./run.sh check
set -euo pipefail
cd "$(dirname "$0")/.."

name=node-openxr-demo-scene
zip_it=1
for arg in "$@"; do
  case "$arg" in
    --no-zip) zip_it=0 ;;
    *) echo "usage: scripts/package.sh [--no-zip]" >&2; exit 2 ;;
  esac
done

[[ -f package-lock.json ]] || { echo "[package] ERROR: no package-lock.json (npm install first)" >&2; exit 1; }
registry="$(npm config get registry)"
if ! npm ping --loglevel=error >/dev/null 2>&1; then
  echo "[package] ERROR: registry $registry does not answer (network or registry= in .npmrc)" >&2
  exit 1
fi

echo "[package] building"
npm run build --silent

# Remote content for offline use (mirror/urls.txt). Best effort: offline
# builds keep whatever copies exist and say so.
echo "[package] refreshing the remote-content mirror"
npm run --silent mirror:prefetch || echo "[package] WARNING: mirror not fully refreshed — the package may need the network for some content"

stage="out/$name"
rm -rf "$stage"
mkdir -p "$stage"
cp -r dist assets mirror package.json package-lock.json .npmrc "$stage"/
cp scripts/target/run.sh "$stage"/run.sh
chmod +x "$stage"/run.sh

echo "[package] installing production dependencies from $registry (lockfile)"
# Install scripts are not needed: koffi and @napi-rs/canvas ship prebuilt
# N-API binaries (OS/CPU specific, Node-version independent). The staged
# .npmrc only names the registry and is removed after: the target never
# installs anything.
(cd "$stage" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
rm -f "$stage/.npmrc"

# One copy each of Babylon, IWER, koffi...: the platform patches the copy it
# imports, so a second one would leave the app's classes unpatched.
echo "[package] checking for duplicate shared dependencies"
for shared in @babylonjs/core @babylonjs/loaders iwer koffi @napi-rs/canvas; do
  copies="$(find "$stage/node_modules" -type d -path "*/node_modules/$shared" -prune | wc -l)"
  if (( copies > 1 )); then
    echo "[package] ERROR: $shared is installed $copies times:" >&2
    find "$stage/node_modules" -type d -path "*/node_modules/$shared" -prune >&2
    exit 1
  fi
done

# The patched Dawn for a webgpu renderer ("env.renderer" in the config), built for this OS. Optional: WebGL runs never load it.
if [[ ! -f "$stage/node_modules/@kirknock/node-openxr-dawn/dawn.node" ]]; then
  echo "[package] WARNING: no dawn.node — this package cannot run the webgpu renderer (@kirknock/node-openxr-dawn has no dawn.node for this platform)"
fi

# Trim: koffi ships prebuilds for ~15 platforms — keep this one; CLI shims
# in .bin are symlinks the target never uses (the app runs from dist/, the
# probes from node_modules/@kirknock/node-openxr-*/dist/tools/).
platform="$(node -p 'process.platform + "_" + process.arch')"
koffi_builds="$stage/node_modules/koffi/build/koffi"
if [[ -d "$koffi_builds/$platform" ]]; then
  find "$koffi_builds" -mindepth 1 -maxdepth 1 -type d ! -name "$platform" -exec rm -rf {} +
fi
rm -rf "$stage/node_modules/.bin"

rev="$(node -p 'const b = require("./dist/build.json"); b.rev + (b.dirty ? "-dirty" : "")')"
node_openxr="$(cd "$stage/node_modules" && for p in @kirknock/node-openxr-*; do echo -n "$p@$(node -p "require('./$p/package.json').version") "; done)"
echo "[package] $stage ($(du -sh "$stage" | cut -f1)) — build $rev, platform $platform"
echo "[package] $node_openxr"

if (( zip_it )); then
  zipfile="$name-${rev}.zip"
  (cd out && rm -f "$zipfile" && zip -qr -X "$zipfile" "$name")
  echo "[package] out/$zipfile ($(du -h "out/$zipfile" | cut -f1))"
  echo "[package] sha256 $(sha256sum "out/$zipfile" | cut -d' ' -f1)"
fi
