#!/usr/bin/env bash
set -euo pipefail
# Candidate only. Uses the existing QA review variant and never publishes APK.
cd "$(dirname "$0")/../mobile/android"
sdk_root="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [ -z "$sdk_root" ] || [ ! -d "$sdk_root/platforms/android-36" ]; then
  echo 'BLOCKED: Android SDK platform 36 is required (ANDROID_HOME / ANDROID_SDK_ROOT).' >&2
  exit 2
fi
# Official Gradle v8.13.0 wrapper JAR checksum pinned by gradlew and README.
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
    echo 'BLOCKED: Gradle Wrapper JAR checksum does not match pinned 8.13 release.' >&2
    exit 2
  fi
  runner=(sh ./gradlew)
elif command -v gradle >/dev/null 2>&1; then
  # Do not use an arbitrary external Gradle version for Android binaries.
  if ! gradle --version | grep -qE '^Gradle 8\.13$'; then
    echo 'BLOCKED: installed Gradle must be 8.13 without verified wrapper.' >&2
    exit 2
  fi
  runner=(gradle)
else
  echo 'BLOCKED: Gradle 8.13 or verified wrapper JAR required. See mobile/android/README.md.' >&2
  exit 2
fi
"${runner[@]}" --no-daemon --stacktrace -PgarcilogaReview=true :app:testDebugUnitTest :app:assembleDebug
# Successful Gradle exit alone is not evidence that the requested debug APK exists.
apk_path='app/build/outputs/apk/debug/app-debug.apk'
if [ ! -s "$apk_path" ]; then
  echo 'BLOCKED: debug APK is missing or empty after the Gradle build.' >&2
  exit 2
fi
# Verify the APK structure and declared package rather than trusting a nonempty file.
if ! command -v unzip >/dev/null 2>&1; then
  echo 'BLOCKED: unzip is needed to validate the debug APK archive.' >&2
  exit 2
fi
if ! unzip -tqq "$apk_path" >/dev/null 2>&1; then
  echo 'BLOCKED: generated debug APK is not a readable ZIP archive.' >&2
  exit 2
fi
# The Gradle project pins buildToolsVersion 36.0.0. Do not inspect its
# artifact using an unrelated or older Android SDK build-tools installation.
aapt_bin="$sdk_root/build-tools/36.0.0/aapt"
if [ ! -x "$aapt_bin" ] && [ -x "$aapt_bin.exe" ]; then aapt_bin="$aapt_bin.exe"; fi
if [ ! -x "$aapt_bin" ]; then
  echo 'BLOCKED: Android SDK build-tools 36.0.0/aapt is required to verify APK identity.' >&2
  exit 2
fi
if ! package_info=$("$aapt_bin" dump badging "$apk_path" 2>/dev/null); then
  echo 'BLOCKED: aapt could not inspect the debug APK manifest.' >&2
  exit 2
fi
package_line=$(printf '%s\n' "$package_info" | grep -m1 '^package: ' || true)
if [[ "$package_line" != *"name='com.garciloga.android.review'"* ||
      "$package_line" != *"versionCode='11'"* ||
      "$package_line" != *"versionName='1.3.0-review-orbit-f3'"* ]]; then
  echo 'BLOCKED: APK package/version does not match the isolated Orbit X F3 QA variant.' >&2
  exit 2
fi
if ! printf '%s\n' "$package_info" | grep -qx 'application-debuggable'; then
  echo 'BLOCKED: the review APK is not marked debuggable; never accept a release artifact.' >&2
  exit 2
fi
echo 'Candidate: mobile/android/app/build/outputs/apk/debug/app-debug.apk'
echo 'Review application ID: com.garciloga.android.review. No public artifact was replaced.'
