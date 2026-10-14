import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const activity = read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
const gradle = read("mobile/android/app/build.gradle.kts");
const css = read("app/android-mobile-polish-20261014.css");
const globals = read("app/globals.css");
const header = read("app/components/public-header.tsx");

test("Android 15 gesture area uses branded ink unless actual learner tabs are visible", () => {
  assert.match(activity, /!hasBottomTabs -> palette\.ink/);
  assert.match(activity, /dark -> palette\.surfaceNight/);
  assert.match(activity, /else -> palette\.surfaceDay/);
  assert.match(activity, /window\.isNavigationBarContrastEnforced = false/);
  assert.match(activity, /APPEARANCE_LIGHT_NAVIGATION_BARS/);
  assert.match(activity, /getComputedStyle\(tabs\)\.display !== 'none'/);
  assert.match(activity, /if \(Build\.VERSION\.SDK_INT < 35 \|\| !isTrustedOrigin/);
  assert.doesNotMatch(activity, /addJavascriptInterface\s*\(/);
});

test("Android Back dismisses visible menus before leaving the current activity", () => {
  assert.match(activity, /document\.querySelector\('\.public-mobile-menu\[open\]'\)/);
  assert.match(activity, /document\.querySelector\('\.vivo-mobile-navigation\[open\]'\)/);
  assert.match(activity, /if \(closed != "true"\) navigateInHistory\(\)/);
  assert.match(activity, /if \(backActionPending\) return/);
});

test("new APK version distinguishes native-only UI behavior", () => {
  assert.match(activity, /GarcilogaAndroid\/1\.0\.4/);
  assert.match(gradle, /versionCode = 5/);
  assert.match(gradle, /versionName = "1\.0\.4"/);
});

test("mobile CSS has balanced braces and is actually imported", () => {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  for (const character of withoutComments) {
    if (character === "{") depth++;
    if (character === "}") depth--;
    assert.ok(depth >= 0, "unexpected closing brace");
  }
  assert.equal(depth, 0, "missing closing brace");
  assert.match(globals, /@import "\.\/android-mobile-polish-20261014\.css";/);
  assert.match(css, /@media \(max-width: 639px\)/);
  assert.match(css, /\.public-hero h1/);
  assert.match(css, /min-height: 46px/);
});

test("public header keeps authenticated and guest navigation accessible", () => {
  assert.match(header, /data-authenticated=\{authenticated \? "true" : "false"\}/);
  assert.match(css, /\.public-header\[data-authenticated="true"\] \.public-auth/);
  assert.match(css, /\.public-header\[data-authenticated="false"\] \.public-auth/);
  assert.match(css, /\.public-mobile-menu summary/);
  assert.match(css, /\.language-selector select/);
});
