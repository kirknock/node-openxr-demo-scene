#!/usr/bin/env bash
# Builds a self-contained package for testing on a target machine with the
# same OS/architecture (x86_64 Linux) and Node.js 24+ (no npm, compiler or
# network needed there):
#
#   out/node-openxr-demo-scene/                  the package folder (rsync-able)
#     dist/  assets/  mirror/  node_modules/ (production only, installed from
#            npmjs.com by the lockfile, @kirknock/node-openxr-dawn included)  package.json  run.sh
#     browsers/chrome-headless-shell-linux64/  the panes' headless Chrome (below)
#   out/node-openxr-demo-scene-<rev>[-dirty].zip one top-level folder: node-openxr-demo-scene/
#
# The @kirknock/node-openxr-* packages are the versions package-lock.json pins; to package
# newer ones, bump them in package.json and npm install first.
#
# The headless Chrome is Chrome for Testing's chrome-headless-shell, at the
# version the installed Puppeteer pins (its protocol must match), downloaded
# once into out/cache/ and checked against CHROME_SHA256. A Puppeteer upgrade
# that pins another version stops here until CHROME_SHA256 is updated (the
# error prints the new download's checksum). The app finds it beside dist/
# (src/app/bundled-chrome.ts); its system libraries come from
# the target.
#
# Usage: scripts/package.sh [--no-zip]
# On the target: unzip -o node-openxr-demo-scene-<rev>.zip && cd node-openxr-demo-scene && ./run.sh check
set -euo pipefail
cd "$(dirname "$0")/.."

name=node-openxr-demo-scene
CHROME_VERSION_PINNED=156.0.8078.47
CHROME_SHA256=0d5acc62c3e213f8c87d3c298d66ffcf9a236d12ea4b9f85318bf85dbc279daa
zip_it=1
for arg in "$@"; do
  case "$arg" in
    --no-zip) zip_it=0 ;;
    *) echo "usage: scripts/package.sh [--no-zip]" >&2; exit 2 ;;
  esac
done
[[ "$(uname -m)" == x86_64 ]] || { echo "[package] ERROR: builds for x86_64 only (this is $(uname -m))" >&2; exit 1; }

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

chrome_version="$(node -p "require('puppeteer-core/internal/revisions.js').PUPPETEER_REVISIONS['chrome-headless-shell']")"
chrome_zip="out/cache/chrome-headless-shell-$chrome_version-linux64.zip"
mkdir -p out/cache
if [[ ! -f "$chrome_zip" ]]; then
  echo "[package] downloading chrome-headless-shell $chrome_version (Chrome for Testing)"
  curl -fL --retry 3 -o "$chrome_zip.part" \
    "https://storage.googleapis.com/chrome-for-testing-public/$chrome_version/linux64/chrome-headless-shell-linux64.zip"
  mv "$chrome_zip.part" "$chrome_zip"
fi
chrome_sha="$(sha256sum "$chrome_zip" | cut -d' ' -f1)"
if [[ "$chrome_version" != "$CHROME_VERSION_PINNED" ]]; then
  echo "[package] ERROR: Puppeteer pins chrome-headless-shell $chrome_version, this script $CHROME_VERSION_PINNED:" >&2
  echo "[package]   set CHROME_VERSION_PINNED=$chrome_version and CHROME_SHA256=$chrome_sha (the download now in $chrome_zip)" >&2
  exit 1
fi
if [[ "$chrome_sha" != "$CHROME_SHA256" ]]; then
  echo "[package] ERROR: $chrome_zip does not match CHROME_SHA256 (removed; run again to re-download)" >&2
  rm -f "$chrome_zip"
  exit 1
fi
echo "[package] adding chrome-headless-shell $chrome_version"
mkdir -p "$stage/browsers"
unzip -q "$chrome_zip" -d "$stage/browsers"

echo "[package] installing production dependencies from $registry (lockfile)"
# Install scripts are not needed: koffi and @napi-rs/canvas ship prebuilt
# N-API binaries (OS/CPU specific, Node-version independent), and
# Puppeteer's would download Chrome into ~/.cache, which browsers/ replaces.
# The staged .npmrc only names the registry and is removed after: the target
# never installs anything.
# npm run exports the user's npmrc settings as npm_config_*; npm 11 refuses an
# inherited allow-scripts in a project install, so it is dropped here.
(cd "$stage" && env -u npm_config_allow_scripts npm ci --omit=dev --ignore-scripts --no-audit --no-fund --loglevel=error)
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
echo "[package] $stage ($(du -sh "$stage" | cut -f1)) — build $rev, platform $platform, chrome-headless-shell $chrome_version"
echo "[package] $node_openxr"

if (( zip_it )); then
  zipfile="$name-${rev}.zip"
  (cd out && rm -f "$zipfile" && zip -qr -X "$zipfile" "$name")
  echo "[package] out/$zipfile ($(du -h "out/$zipfile" | cut -f1))"
  echo "[package] sha256 $(sha256sum "out/$zipfile" | cut -d' ' -f1)"
fi
