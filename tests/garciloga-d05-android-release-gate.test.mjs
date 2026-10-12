import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const gradle=read("mobile/android/app/build.gradle.kts");
const manifest=read("mobile/android/app/src/main/AndroidManifest.xml");
const network=read("mobile/android/app/src/main/res/xml/network_security_config.xml");
const kotlin=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
test("D05: Android stays a debug-only private beta without release secrets or misleading Play claims",()=>{
 assert.match(gradle,/versionCode\s*=\s*4\b/);
 assert.match(gradle,/versionName\s*=\s*"1\.0\.3"/);
 assert.match(gradle,/getByName\("release"\)\s*\{[\s\S]*?isDebuggable\s*=\s*false/);
 assert.doesNotMatch(gradle,/signingConfigs\s*\{|storePassword\s*=|keyPassword\s*=/);
 assert.match(gradle,/https:\/\/codezero-nine\.vercel\.app/);
 assert.match(gradle,/require\(garcilogaUrl\.startsWith\("https:\/\/"\)\)/);
 assert.match(kotlin,/GarcilogaAndroid\/1\.0\.3/);
});
test("D05: Android manifest fails closed on local backups, cleartext and dangerous permissions",()=>{
 assert.match(manifest,/android:allowBackup="false"/);
 assert.match(manifest,/android:usesCleartextTraffic="false"/);
 assert.match(network,/cleartextTrafficPermitted="false"/);
 assert.match(manifest,/android\.permission\.INTERNET/);
 for(const permission of ["CAMERA","RECORD_AUDIO","READ_CONTACTS","READ_SMS","ACCESS_FINE_LOCATION","WRITE_EXTERNAL_STORAGE"])
  assert.ok(!manifest.includes("android.permission."+permission),permission);
});
test("D05: WebView retains HTTPS, origin, TLS, privacy and native permission guards",()=>{
 const must=[
  "allowFileAccess = false","allowFileAccessFromFileURLs = false",
  "allowUniversalAccessFromFileURLs = false","WebSettings.MIXED_CONTENT_NEVER_ALLOW",
  "setAcceptThirdPartyCookies(this, false)","handler.cancel()",
  "request.deny()","WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)",
  "WebSettings.LOAD_NO_CACHE"
 ];
 for(const guard of must)assert.ok(kotlin.includes(guard),guard);
 assert.doesNotMatch(kotlin,/\baddJavascriptInterface\s*\(/);
});
