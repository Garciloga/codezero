#!/usr/bin/env bash
# Local/offline evidence for Orbit X Frente 3. No CI dispatch, network, build,
# remote database change, APK signing, production mutation or automatic deployment.
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v node >/dev/null 2>&1; then
  echo 'BLOCKED: Node.js is required for the F3 source and behavior suite.' >&2
  exit 2
fi
# The Kotlin test skips when kotlinc is absent. For the complete gate, fail
# closed rather than reporting a green aggregate with a skipped native test.
if ! command -v kotlinc >/dev/null 2>&1 || ! command -v java >/dev/null 2>&1; then
  echo 'BLOCKED: Kotlin compiler and Java runtime required for the full F3 gate.' >&2
  exit 2
fi
# This runs against actual repository sources. Run npm ci locally first when
# dependencies (including TypeScript) are not installed.
node --test \
  tests/orbit-x-f3-viewport.test.mjs \
  tests/orbit-x-f3-viewport-client.test.mjs \
  tests/orbit-x-f3-gradle-safety.test.mjs \
  tests/orbit-x-f3-browser-runner.test.mjs \
  tests/orbit-x-f3-android-back-js.test.mjs \
  tests/orbit-x-f3-menu-click.test.mjs \
  tests/orbit-x-f3-mobile-contract.test.mjs \
  tests/orbit-x-f3-mobile-height-ci.test.mjs \
  tests/orbit-x-f3-windows-build.test.mjs \
  tests/orbit-x-f3-certification-entrypoint.test.mjs \
  tests/orbit-x-f3-theme-shortcuts.test.mjs \
  tests/orbit-x-f3-kotlin-palette.test.mjs \
  tests/orbit-x-f3-review-config.test.mjs \
  tests/orbit-x-f3-tabs.test.mjs \
  tests/mobile-toolkit-contract.test.mjs \
  tests/orbit-x-f3-kotlin-back.test.mjs \
  tests/orbit-x-f3-kotlin-chrome.test.mjs \
  tests/orbit-x-f3-kotlin-chrome-polling.test.mjs
echo 'F3 source/behavior suites PASS (see Node counts above).'
if [ "${F3_BROWSER_SMOKE:-0}" = '1' ]; then
  # Optional synthetic Chromium fixture; a missing/unusable browser reports
  # BLOCKED and does NOT turn into a PASS. Never a replacement for device QA.
  node scripts/orbit-x-f3-browser-smoke.mjs
fi
