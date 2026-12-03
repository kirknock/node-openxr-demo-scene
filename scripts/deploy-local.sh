#!/usr/bin/env bash
# Deploys the package (scripts/package.sh) to a folder on THIS machine and
# runs it there against the local OpenXR runtime (Monado), exactly as the
# target runs it: the packaged dist/ and node_modules/ and
# run.sh. Non-interactive, so automation can call it: the exit status is the
# app's, the log is in <dir>/node-openxr-demo-scene/logs/ and ends with the
# "[main] DONE" line.
#
#   scripts/deploy-local.sh [options] [run.sh args...]
#
#   --dir DIR        parent folder (default: /cache/tmp/node-openxr-local); the
#                    package lives in DIR/node-openxr-demo-scene
#   --no-build       deploy the existing out/ package as is
#   --start-monado   start monado-service for the run (and stop it after) if
#                    none is running
#   run.sh args      e.g. --config <file>   or   check
#   The runtime is Monado unless XR_RUNTIME_JSON is set.
set -euo pipefail
cd "$(dirname "$0")/.."

name=node-openxr-demo-scene
dir=/cache/tmp/node-openxr-local
build=1
start_monado=0
run_args=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dir) dir="$2"; shift ;;
    --no-build) build=0 ;;
    --start-monado) start_monado=1 ;;
    -h|--help) sed -n '2,17p' "$0"; exit 0 ;;
    *) run_args+=("$1") ;;
  esac
  shift
done
# run.sh's own default is the system's active runtime: locally, ask for Monado.
if [[ -z "${XR_RUNTIME_JSON:-}" ]]; then
  for manifest in /usr/share/openxr/1/openxr_monado.json /usr/local/share/openxr/1/openxr_monado.json "$HOME/.local/share/openxr/1/openxr_monado.json"; do
    if [[ -e "$manifest" ]]; then export XR_RUNTIME_JSON="$manifest"; break; fi
  done
fi

if (( build )); then scripts/package.sh --no-zip; fi
[[ -f "out/$name/dist/build.json" ]] || { echo "deploy-local: no package in out/ (run without --no-build)" >&2; exit 1; }
target="$dir/$name"

echo "[deploy-local] rsync out/$name/ -> $target/"
mkdir -p "$target"
rsync -a --delete --exclude /logs/ "out/$name/" "$target/"

monado_pid=""
if (( start_monado )) && ! pgrep -x monado-service >/dev/null; then
  command -v monado-service >/dev/null || { echo "deploy-local: monado-service not found" >&2; exit 1; }
  mkdir -p "$target/logs"
  monado_log="$target/logs/monado-$(date +%Y%m%d-%H%M%S).log"
  echo "[deploy-local] starting monado-service (log: $monado_log)"
  monado-service >"$monado_log" 2>&1 &
  monado_pid=$!
  trap 'kill "$monado_pid" 2>/dev/null; wait "$monado_pid" 2>/dev/null' EXIT
  sleep 2
fi

echo "[deploy-local] running: ./run.sh ${run_args[*]}"
set +e
(cd "$target" && ./run.sh "${run_args[@]}")
status=$?
set -e
echo "[deploy-local] exit $status — logs: $target/logs/"
exit "$status"
