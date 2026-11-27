#!/usr/bin/env bash
# Deploys the package (scripts/package.sh) to a target machine over ssh and
# optionally runs it there, saving the output locally.
#
#   scripts/deploy.sh [--zip] [--no-build] user@host [remote-dir] [--run [run.sh args...]]
#
#   remote-dir   parent directory on the target (default: home); the
#                package lives in <remote-dir>/node-openxr-demo-scene
#   (default)    rsync the package folder — only changed files travel;
#                the target's logs/ are kept
#   --zip        copy the zip instead and unpack it there (needs `unzip`)
#   --no-build   deploy the existing out/ package as is
#   --run ...    then run ./run.sh with the remaining args over ssh, e.g.
#                --run --runtime wivrn --frames 1800   or   --run check
#                (output also saved to target-logs/<rev>-<timestamp>.log)
set -euo pipefail
cd "$(dirname "$0")/.."

name=node-openxr-demo-scene
use_zip=0
build=1
host=""
remote_dir="."
run=0
run_args=()
while [[ $# -gt 0 ]]; do
  if (( run )); then run_args+=("$1"); shift; continue; fi
  case "$1" in
    --zip) use_zip=1 ;;
    --no-build) build=0 ;;
    --run) run=1 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    -*) echo "deploy: unknown option $1" >&2; exit 2 ;;
    *) if [[ -z "$host" ]]; then host="$1"; else remote_dir="$1"; fi ;;
  esac
  shift
done
if [[ -z "$host" ]]; then
  echo "usage: scripts/deploy.sh [--zip] [--no-build] user@host [remote-dir] [--run [run.sh args...]]" >&2
  exit 2
fi

if (( build )); then
  if (( use_zip )); then scripts/package.sh; else scripts/package.sh --no-zip; fi
fi
[[ -f "out/$name/dist/build.json" ]] || { echo "deploy: no package in out/ (run without --no-build)" >&2; exit 1; }
rev="$(node -p "const b = require('./out/$name/dist/build.json'); b.rev + (b.dirty ? '-dirty' : '')")"
target="$remote_dir/$name"

if (( use_zip )); then
  zipfile="$name-${rev}.zip"
  [[ -f "out/$zipfile" ]] || { echo "deploy: out/$zipfile missing" >&2; exit 1; }
  echo "[deploy] scp out/$zipfile -> $host:$remote_dir/"
  ssh "$host" "mkdir -p $(printf %q "$remote_dir")"
  scp -q "out/$zipfile" "$host:$remote_dir/"
  ssh "$host" "cd $(printf %q "$remote_dir") && unzip -oq $(printf %q "$zipfile") && rm -f $(printf %q "$zipfile")"
else
  echo "[deploy] rsync out/$name/ -> $host:$target/"
  ssh "$host" "mkdir -p $(printf %q "$target")"
  rsync -az --delete --exclude /logs/ "out/$name/" "$host:$target/"
fi
echo "[deploy] build $rev deployed to $host:$target"

if (( run )); then
  mkdir -p target-logs
  log="target-logs/${rev}-$(date +%Y%m%d-%H%M%S).log"
  quoted=""
  for a in "${run_args[@]}"; do quoted+=" $(printf %q "$a")"; done
  echo "[deploy] running on $host: ./run.sh$quoted (log: $log)"
  set +e
  # -t: Ctrl+C reaches the remote app (which ends the XR session cleanly);
  # the pty's CRLF line endings are stripped for the saved log.
  ssh -t "$host" "cd $(printf %q "$target") && ./run.sh$quoted" 2>&1 | tr -d '\r' | tee -i "$log"
  status=${PIPESTATUS[0]}
  set -e
  echo "[deploy] remote exit $status — local log: $log"
  exit "$status"
fi
