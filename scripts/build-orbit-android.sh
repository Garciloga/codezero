#!/usr/bin/env bash
set -euo pipefail
# Candidate only. Reuses the verified QA review variant and does not publish any APK.
cd "$(dirname "$0")/../mobile/android"
if ! command -v gradle >/dev/null 2>&1; then
  echo 'BLOCKED: Gradle 8.13 is required. See mobile/android/README.md.' >&2
  exit 2
fi
if [ -z "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}" ]; then
  echo 'BLOCKED: Android SDK 36 is required.' >&2
  exit 2
fi
gradle --no-daemon --stacktrace -PgarcilogaReview=true :app:testDebugUnitTest :app:assembleDebug
echo 'Candidate: mobile/android/app/build/outputs/apk/debug/app-debug.apk'
echo 'Review application ID: com.garciloga.android.review. No public artifact was replaced.'
