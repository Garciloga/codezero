import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("Android beta blocks HTTP, invalid certificates and permission prompts", () => {
  const manifest = source("mobile/android/app/src/main/AndroidManifest.xml");
  const network = source("mobile/android/app/src/main/res/xml/network_security_config.xml");
  const app = source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(network, /cleartextTrafficPermitted="false"/);
  assert.match(app, /mixedContentMode\s*=\s*WebSettings\.MIXED_CONTENT_NEVER_ALLOW/);
  assert.match(app, /allowFileAccessFromFileURLs\s*=\s*false/);
  assert.match(app, /allowUniversalAccessFromFileURLs\s*=\s*false/);
  assert.match(app, /allowFileAccess\s*=\s*false/);
  assert.match(app, /override fun onReceivedSslError\([\s\S]*?handler\.cancel\(\)/);
  assert.match(app, /override fun onPermissionRequest\(request: PermissionRequest\)[\s\S]*?request\.deny\(\)/);
  assert.doesNotMatch(app, /addJavascriptInterface\s*\(/);
});

test("Android enforces same-origin HTTPS and release cannot enable debugging", () => {
  const app = source("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
  const gradle = source("mobile/android/app/build.gradle.kts");
  assert.match(gradle, /require\(garcilogaUrl\.startsWith\("https:\/\/"\)\)/);
  assert.match(gradle, /getByName\("release"\)\s*\{\s*isDebuggable\s*=\s*false/);
  assert.match(app, /WebView\.setWebContentsDebuggingEnabled\(BuildConfig\.DEBUG\)/);
  assert.match(app, /private fun isTrustedOrigin\(uri: Uri\): Boolean\s*=\s*uri\.scheme\.equals\("https"/);
  assert.match(app, /uri\.host\.equals\(homeUri\.host, ignoreCase = true\)/);
  assert.match(app, /uri\.port == -1 \|\| uri\.port == 443/);
  assert.match(app, /!uri\.encodedAuthority\.orEmpty\(\)\.contains\('@'\)/);
  assert.match(app, /if \(isTrustedOrigin\(uri\)\) return false/);
  assert.match(app, /if \(scheme == "http"\)/);
  assert.doesNotMatch(gradle, /(?:sk|rk)_(?:live|test)_/);
});

// These guards are static checks, not proof of behavior on a real Android
// device, TalkBack, OAuth, notification preference persistence or signing.
