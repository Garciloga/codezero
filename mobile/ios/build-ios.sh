#!/usr/bin/env bash
# PR #220 · Compilación iOS en una Mac con Xcode (no se puede en Linux).
# Uso:  cd mobile/ios && ./build-ios.sh            → compila app + widget para el simulador y corre las pruebas
#       ./build-ios.sh --device                    → además intenta compilar para iPhone (requiere equipo de firma)
# Requisitos: Xcode 15+ (Xcode → Settings → Platforms → iOS Simulator) y XcodeGen (`brew install xcodegen`).
set -euo pipefail
cd "$(dirname "$0")"

command -v xcodebuild >/dev/null || { echo "Falta Xcode: instálalo desde la App Store y ejecuta 'sudo xcode-select -s /Applications/Xcode.app'."; exit 1; }
command -v xcodegen >/dev/null || { echo "Falta XcodeGen: brew install xcodegen"; exit 1; }

echo "▶ Xcode: $(xcodebuild -version | head -1)"
echo "▶ Generando Garciloga.xcodeproj desde project.yml"
xcodegen generate --spec project.yml

SIM=$(xcrun simctl list devices available | grep -Eo 'iPhone [^(]+' | head -1 | sed 's/ *$//')
[ -n "$SIM" ] || { echo "No hay simuladores de iPhone instalados (Xcode → Settings → Platforms)."; exit 1; }
echo "▶ Simulador: $SIM"

LOG=build-ios.log
echo "▶ Compilando app + widget sin firma (simulador)"
xcodebuild -project Garciloga.xcodeproj -scheme Garciloga -configuration Debug \
  -destination "platform=iOS Simulator,name=$SIM" CODE_SIGNING_ALLOWED=NO build | tee "$LOG" | grep -E "error:|warning:|BUILD (SUCCEEDED|FAILED)" || true
grep -q "BUILD SUCCEEDED" "$LOG" || { echo "✗ La compilación falló. Detalle completo en mobile/ios/$LOG"; exit 1; }

echo "▶ Pruebas unitarias en el simulador"
xcodebuild -project Garciloga.xcodeproj -scheme Garciloga -destination "platform=iOS Simulator,name=$SIM" \
  CODE_SIGNING_ALLOWED=NO test | tee -a "$LOG" | grep -E "Test Suite|error:|TEST (SUCCEEDED|FAILED)" || true
grep -q "TEST SUCCEEDED" "$LOG" || { echo "✗ Fallaron pruebas. Detalle en mobile/ios/$LOG"; exit 1; }

if [ "${1:-}" = "--device" ]; then
  echo "▶ Compilando para iPhone físico (requiere tu equipo en Xcode → Signing & Capabilities)"
  xcodebuild -project Garciloga.xcodeproj -scheme Garciloga -configuration Debug -destination "generic/platform=iOS" \
    -allowProvisioningUpdates build | tee -a "$LOG" | grep -E "error:|BUILD (SUCCEEDED|FAILED)" || true
fi
echo "✓ iOS compilado y probado en el simulador. Comparte mobile/ios/$LOG si algo falla."
