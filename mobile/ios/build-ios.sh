#!/usr/bin/env bash
# Run on macOS with Xcode 15+ and XcodeGen. Device signing must already be configured.
# Usage: ./build-ios.sh [--device]; optionally set GARCILOGA_SIMULATOR_UDID.
set -euo pipefail
cd "$(dirname "$0")"

case "${1:-}" in
  ""|--device) ;;
  *) echo "Uso: ./build-ios.sh [--device]" >&2; exit 2 ;;
esac
[ "$#" -le 1 ] || { echo "Demasiados argumentos." >&2; exit 2; }
command -v xcodebuild >/dev/null || { echo "Falta Xcode." >&2; exit 1; }
command -v xcodegen >/dev/null || { echo "Falta XcodeGen." >&2; exit 1; }
command -v xcrun >/dev/null || { echo "Falta xcrun." >&2; exit 1; }
command -v python3 >/dev/null || { echo "Falta Python 3 para seleccionar el simulador." >&2; exit 1; }

# A UDID avoids ambiguous device names across installed iOS runtimes.
SIM="${GARCILOGA_SIMULATOR_UDID:-}"
if [ -z "$SIM" ]; then
  SIM=$(xcrun simctl list devices available --json | python3 -c '
import json, sys
devices = json.load(sys.stdin).get("devices", {})
phones = [d for runtime, group in devices.items() if ".iOS-" in runtime
          for d in group if d.get("isAvailable") and "iPhone" in d.get("name", "")]
phones.sort(key=lambda d: (d.get("state") != "Booted", d["udid"]))
print(phones[0]["udid"] if phones else "")
')
fi
[[ "$SIM" =~ ^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$ ]] || {
  echo "No hay un UDID de simulador iPhone válido. Instala iOS Simulator o configura GARCILOGA_SIMULATOR_UDID." >&2
  exit 1
}

LOG=build-ios.log
: > "$LOG"
xcodebuild -version | tee -a "$LOG"
xcodegen generate --spec project.yml

# pipefail preserves the compiler/test exit code even if it printed a success marker.
# Separate logs prevent a previous successful phase from masking a later failure.
run_phase() {
  local phase="$1"
  shift
  echo "▶ $phase" | tee -a "$LOG"
  "$@" 2>&1 | tee "build-ios-$phase.log" | tee -a "$LOG"
}
run_phase simulator xcodebuild -project Garciloga.xcodeproj -scheme Garciloga -configuration Debug \
  -destination "platform=iOS Simulator,id=$SIM" CODE_SIGNING_ALLOWED=NO build
run_phase tests xcodebuild -project Garciloga.xcodeproj -scheme Garciloga \
  -destination "platform=iOS Simulator,id=$SIM" CODE_SIGNING_ALLOWED=NO test

if [ "${1:-}" = "--device" ]; then
  # No automatic provisioning: credentials and profiles must be approved beforehand.
  run_phase device xcodebuild -project Garciloga.xcodeproj -scheme Garciloga -configuration Debug \
    -destination "generic/platform=iOS" build
fi
echo "✓ Compilación y pruebas solicitadas completadas. Evidencia: mobile/ios/$LOG"
