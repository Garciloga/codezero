#!/usr/bin/env bash
set -euo pipefail
# Candidate only. Reuses the verified QA review variant and does not publish any APK.
cd "$(dirname "$0")/../mobile/android"
if [ -z "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}" ]; then
  echo 'BLOCKED: Android SDK 36 is required.' >&2
  exit 2
fi
# Official Gradle v8.13.0 wrapper, as pinned by the checked-in gradlew script.
# Existence alone is not verification: reject stale or tampered JARs before Java runs.
expected_wrapper_sha='81a82aaea5abcc8ff68b3dfcb58b3c3c429378efd98e7433460610fecd7ae45f'
if [ -f gradle/wrapper/gradle-wrapper.jar ]; then
  if command -v sha256sum >/dev/null 2>&1; then
    read -r actual_wrapper_sha _ < <(sha256sum gradle/wrapper/gradle-wrapper.jar)
  elif command -v shasum >/dev/null 2>&1; then
    read -r actual_wrapper_sha _ < <(shasum -a 256 gradle/wrapper/gradle-wrapper.jar)
  else
    echo 'BLOCKED: SHA-256 utility required to verify Gradle Wrapper JAR.' >&2
    exit 2
  fi
  if [ "$actual_wrapper_sha" != "$expected_wrapper_sha" ]; then
    echo 'BLOCKED: Gradle Wrapper JAR checksum does not match the pinned Gradle 8.13 release.' >&2
    exit 2
  fi
  runner=(sh ./gradlew)
elif command -v gradle >/dev/null 2>&1; then
  # Do not use an arbitrary installed Gradle version to create an Android binary.
  if ! gradle --version | grep -qE '^Gradle 8\\.13
"${runner[@]}" --no-daemon --stacktrace -PgarcilogaReview=true :app:testDebugUnitTest :app:assembleDebug
echo 'Candidate: mobile/android/app/build/outputs/apk/debug/app-debug.apk'
echo 'Review application ID: com.garciloga.android.review. No public artifact was replaced.'
; then
    echo 'BLOCKED: installed Gradle must be 8.13 when the verified wrapper is missing.' >&2
    exit 2
  fi
  runner=(gradle)
else
  echo 'BLOCKED: Gradle 8.13 or the verified wrapper JAR is required. See mobile/android/README.md.' >&2
  exit 2
fi
"${runner[@]}" --no-daemon --stacktrace -PgarcilogaReview=true :app:testDebugUnitTest :app:assembleDebug
echo 'Candidate: mobile/android/app/build/outputs/apk/debug/app-debug.apk'
echo 'Review application ID: com.garciloga.android.review. No public artifact was replaced.'
