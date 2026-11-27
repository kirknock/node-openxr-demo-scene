#!/usr/bin/env bash
# Runs the app against the OpenXR runtime in XR_RUNTIME_JSON (default Monado;
# point it at WiVRn's manifest on the target). Arguments go to src/main.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
export XR_RUNTIME_JSON="${XR_RUNTIME_JSON:-/usr/share/openxr/1/openxr_monado.json}"
if [[ -f dist/main.js ]]; then exec node dist/main.js "$@"; fi
exec npx tsx src/main.ts "$@"
