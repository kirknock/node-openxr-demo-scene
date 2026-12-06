#!/usr/bin/env bash
# node-openxr-demo-scene — run on the target machine (shipped in the package as run.sh).
#
#   ./run.sh [app args...]
#   ./run.sh check                        machine check: env probe, input probe, test pattern, headless Chrome
#
# App args: --config <file> (the settings file; an absolute path, as the app runs
# from this folder), by default ~/.config/node-openxr-demo-scene/config.json. The
# frame count, the renderer, passthrough, the PC's keyboard and mouse and the panes
# are set in it ("frames", "env.renderer", "env.passthrough", "inputs", "headlessBrowser";
# a webgpu renderer needs the Dawn package in node_modules).
# Every run is logged to logs/<timestamp>-<mode>.log next to this script.
#
# OpenXR runtime, first match wins:
#   XR_RUNTIME_JSON (already set, e.g. XR_RUNTIME_JSON=/usr/share/openxr/1/openxr_wivrn.json ./run.sh)  ->
#   the system's active runtime (~/.config/openxr/1, /etc/xdg/openxr/1)  ->
#   Monado's manifest. Symlinks are resolved (manifests use library paths
#   relative to their real location) and a manifest whose runtime library
#   is missing is skipped.
#
# The app takes the profile and the other XR_* settings of @kirknock/node-openxr-core
# from the settings file's "env", not from XR_* variables. The check tools still read
# XR_* variables: XR_PROFILE=perf by default (override by exporting it).
set -uo pipefail
cd "$(dirname "$(readlink -f "$0")")" || exit 1

mode=app
if [[ "${1:-}" == "check" ]]; then
  mode=check
  shift
fi

args=("$@")

# --- Node.js ---------------------------------------------------------------
if ! command -v node >/dev/null 2>&1; then
  echo "run.sh: node not found (Node.js 24+ required)" >&2
  exit 1
fi
node_major="$(node -p 'process.versions.node.split(".")[0]')"
if (( node_major < 24 )); then
  echo "run.sh: WARNING: Node.js $(node -v) — tested with 24+" >&2
fi

# --- OpenXR runtime --------------------------------------------------------
# Prints the resolved manifest path if it exists and its runtime library does.
usable_manifest() {
  local file="$1" real dir lib
  [[ -n "$file" && -e "$file" ]] || return 1
  real="$(readlink -f "$file")" || return 1
  dir="$(dirname "$real")"
  lib="$(node -e 'try{process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).runtime.library_path)}catch{}' "$real")"
  [[ -n "$lib" ]] || return 1
  if [[ "$lib" == /* ]]; then
    [[ -e "$lib" ]] || return 1
  elif [[ "$lib" == */* ]]; then
    [[ -e "$dir/$lib" ]] || return 1
  fi # bare library name: resolved by the dynamic loader, accept
  echo "$real"
}

# First usable manifest among the given candidates.
first_usable() {
  local candidate found
  for candidate in "$@"; do
    if found="$(usable_manifest "$candidate")"; then
      echo "$found"
      return 0
    fi
  done
  return 1
}

share_dirs=(/usr/share/openxr/1 /usr/local/share/openxr/1 "${HOME}/.local/share/openxr/1")
monado_runtime() {
  local d candidates=()
  for d in "${share_dirs[@]}"; do candidates+=("$d/openxr_monado.json"); done
  first_usable "${candidates[@]}"
}

runtime_source=""
manifest=""
if [[ -n "${XR_RUNTIME_JSON:-}" ]]; then
  manifest="$(usable_manifest "$XR_RUNTIME_JSON")" || {
    echo "run.sh: XR_RUNTIME_JSON=$XR_RUNTIME_JSON is not usable (missing file or runtime library)" >&2
    exit 1
  }
  runtime_source="XR_RUNTIME_JSON"
elif manifest="$(first_usable "${XDG_CONFIG_HOME:-$HOME/.config}/openxr/1/active_runtime.json" /etc/xdg/openxr/1/active_runtime.json)"; then
  runtime_source="system active runtime"
elif manifest="$(monado_runtime)"; then
  runtime_source="Monado fallback"
else
  echo "run.sh: no usable OpenXR runtime manifest found (set XR_RUNTIME_JSON to one)" >&2
  exit 1
fi
export XR_RUNTIME_JSON="$manifest"
export XR_PROFILE="${XR_PROFILE:-perf}"

# --- run + log -------------------------------------------------------------
mkdir -p logs
log="logs/$(date +%Y%m%d-%H%M%S)-${mode}.log"
{
  echo "[run.sh] $(date -Is) mode=$mode host=$(hostname) node=$(node -v)"
  echo "[run.sh] runtime: $XR_RUNTIME_JSON ($runtime_source)"
  echo "[run.sh] XR_PROFILE=$XR_PROFILE (check tools) args: ${args[*]:-}"
} | tee "$log"

if [[ "$mode" == "check" ]]; then
  status=0
  tools=node_modules/@kirknock/node-openxr-webgl/dist/tools
  for tool in "probe-env.js" "probe-input.js --frames 60" "pattern.js --frames 60"; do
    echo "[run.sh] --- $tool" | tee -a "$log"
    # shellcheck disable=SC2086 # tool string carries its own args
    node $tools/$tool 2>&1 | tee -i -a "$log"
    (( PIPESTATUS[0] == 0 )) || status=1
  done
  # The panes' Chrome: launches it as the app does (the bundled chrome-headless-shell).
  echo "[run.sh] --- probe-browser.js" | tee -a "$log"
  node dist/tools/probe-browser.js 2>&1 | tee -i -a "$log"
  (( PIPESTATUS[0] == 0 )) || status=1
  echo "[run.sh] check $([[ $status == 0 ]] && echo PASSED || echo FAILED) — log: $log" | tee -a "$log"
  exit $status
fi

# tee -i: Ctrl+C reaches the whole process group; tee must outlive it so the
# app can still log while it ends the XR session (it handles SIGINT).
node dist/main.js "${args[@]}" 2>&1 | tee -i -a "$log"
status=${PIPESTATUS[0]}
echo "[run.sh] exit $status — log: $log" | tee -a "$log"
exit "$status"
