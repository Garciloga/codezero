import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";

const root=new URL("../",import.meta.url);
const read=path=>readFileSync(fileURLToPath(new URL(path,root)),"utf8");

test("Android native security is opt-in, trusted-origin-only and never replaces server Auth",()=>{
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const gate=read("mobile/android/app/src/main/java/com/garciloga/android/NativeBiometricGate.kt");
 const manifest=read("mobile/android/app/src/main/AndroidManifest.xml");
 assert.match(main,/request\.hasGesture\(\)/);
 assert.match(main,/isTrustedOrigin\(Uri\.parse\(it\)\)/);
 assert.match(main,/request\.url\.host == "security"/);
 assert.match(gate,/BIOMETRIC_STRONG/);
 assert.match(gate,/DEVICE_CREDENTIAL/);
 assert.match(gate,/reentry-biometric/);
 assert.match(manifest,/android\.permission\.USE_BIOMETRIC/);
 assert.doesNotMatch(gate,/SUPABASE_SECRET|service_role|auth_token|passwordHash/);
});

test("Biometric lock hides private accessibility content, guards background callbacks and localizes copy",()=>{
 const gate=read("mobile/android/app/src/main/java/com/garciloga/android/NativeBiometricGate.kt");
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 assert.match(gate,/IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS/);
 assert.match(gate,/if \(foreground\) onSuccess\(\)/);
 assert.match(gate,/authorizedForeground = false/);
 assert.match(gate,/lock\(autoPrompt = false\)/);
 assert.match(main,/NativeBiometricGate\(this, root, browser\)/);
 const resources=["values","values-en","values-pt","values-fr"].map(folder=>
  read("mobile/android/app/src/main/res/"+folder+"/strings.xml"));
 const keys=["mobile_bio_requires_android","mobile_bio_locked","mobile_bio_unlock","mobile_bio_failed"];
 for(const resource of resources)for(const key of keys)
  assert.match(resource,new RegExp('name="'+key+'"'));
});

test("Android microphone only grants audio capture inside the trusted mobile route",()=>{
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const manifest=read("mobile/android/app/src/main/AndroidManifest.xml");
 assert.match(main,/request\.resources\.singleOrNull\(\)/);
 assert.match(main,/PermissionRequest\.RESOURCE_AUDIO_CAPTURE/);
 assert.match(main,/visible\.path == "\/mobile"/);
 assert.match(main,/Manifest\.permission\.RECORD_AUDIO/);
 assert.match(main,/requestPermissions\(arrayOf\(Manifest\.permission\.RECORD_AUDIO\)/);
 assert.match(manifest,/android\.permission\.RECORD_AUDIO/);
});

test("Android camera is restricted to trusted /mobile and single video resource",()=>{
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const manifest=read("mobile/android/app/src/main/AndroidManifest.xml");
 assert.match(main,/PermissionRequest\.RESOURCE_VIDEO_CAPTURE/);
 assert.match(main,/trustedCameraRequest\(request\)/);
 assert.match(main,/isTrustedMobileCaptureOrigin\(request\)/);
 assert.match(main,/visible\.path == "\/mobile"/);
 assert.match(main,/requestPermissions\(arrayOf\(Manifest\.permission\.CAMERA\)/);
 assert.match(main,/CAMERA_PERMISSION_REQUEST/);
 assert.match(manifest,/android\.permission\.CAMERA/);
 assert.match(manifest,/android\.hardware\.camera\.any" android:required="false"/);
 assert.doesNotMatch(main,/request\.grant\(request\.resources\)/);
});

test("Live QR capture is opt-in, bounded, local, and cleaned up",()=>{
 const web=read("app/mobile/mobile-toolkit.tsx");
 assert.match(web,/async function scanQRLive/);
 assert.match(web,/getUserMedia\(\{video:/);
 assert.match(web,/audio:false/);
 assert.match(web,/function stopQR\(\)/);
 assert.match(web,/qrStreamRef\.current\?\.getTracks\(\)/);
 assert.match(web,/visibilitychange/);
 assert.match(web,/clearTimeout\(qrTimerRef\.current\)/);
 assert.match(web,/stopQR\(\);/);
 assert.match(web,/code\.rawValue\.slice\(0,2000\)/);
 assert.doesNotMatch(web,/location\.href\s*=\s*code/);
 assert.match(web,/Seleccionar fotografía/);
});

test("Android reminders require a direct trusted tap, bounded time and system permission",()=>{
 const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const reminder=read("mobile/android/app/src/main/java/com/garciloga/android/StudyReminderReceiver.kt");
 const manifest=read("mobile/android/app/src/main/AndroidManifest.xml");
 assert.match(main,/request\.url\.host == "reminder"/);
 assert.match(main,/trustedTap/);
 assert.match(main,/request\.url\.path == "\/schedule"/);
 assert.match(main,/NOTIFICATION_PERMISSION_REQUEST/);
 assert.match(reminder,/setAndAllowWhileIdle/);
 assert.match(reminder,/FLAG_IMMUTABLE/);
 assert.match(reminder,/Notification\.VISIBILITY_PRIVATE/);
 assert.match(manifest,/android\.permission\.POST_NOTIFICATIONS/);
 assert.match(manifest,/StudyReminderReceiver" android:exported="false"/);
});

test("iOS biometric and local notifications stay behind trusted foreground interactions",()=>{
 const state=read("mobile/ios/Garciloga/BrowserContainer.swift");
 const app=read("mobile/ios/Garciloga/GarcilogaApp.swift");
 const project=read("mobile/ios/project.yml");
 assert.match(state,/WebOrigin\.isTrusted\(source\)/);
 assert.match(state,/navigationAction\.navigationType == \.linkActivated/);
 assert.match(state,/LAContext\(\)/);
 assert.match(state,/\.deviceOwnerAuthentication/);
 assert.match(state,/UNUserNotificationCenter\.current\(\)/);
 assert.match(state,/UNTimeIntervalNotificationTrigger/);
 assert.match(app,/browser\.locked/);
 assert.match(project,/NSFaceIDUsageDescription/);
});

test("User-facing mobile controls are explicit and retain downloadable calendar fallback",()=>{
 const web=read("app/mobile/mobile-toolkit.tsx");
 assert.match(web,/GarcilogaAndroid/);
 assert.match(web,/GarcilogaiOS/);
 assert.match(web,/garciloga:\/\/security\/enable/);
 assert.match(web,/garciloga:\/\/reminder\/schedule/);
 assert.match(web,/Añadir al calendario \(\.ics\)/);
});

test("Native share is a deliberate tap from /mobile and only publishes the public app URL",()=>{
 const android=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const ios=read("mobile/ios/Garciloga/BrowserContainer.swift");
 const web=read("app/mobile/mobile-toolkit.tsx");
 assert.match(android,/request\.url\.host == "share"/);
 assert.match(android,/shareGarciloga\(\)/);
 assert.match(android,/getString\(R\.string\.share_app_message, homeUrl\)/);
 assert.match(ios,/url\.host == "share"/);
 assert.match(ios,/UIActivityViewController/);
 assert.match(ios,/activityItems: \[WebOrigin\.home\]/);
 assert.match(web,/garciloga:\/\/share\/public/);
 assert.doesNotMatch(android,/Intent\.EXTRA_TEXT.*browser\.url/);
});

test("iOS WidgetKit launcher is bundled and opens only the app without private profile data",()=>{
 const source=read("mobile/ios/GarcilogaWidget/GarcilogaLauncherWidget.swift");
 const config=read("mobile/ios/project.yml");
 const app=read("mobile/ios/Garciloga/GarcilogaApp.swift");
 assert.match(source,/import WidgetKit/);
 assert.match(source,/@main/);
 assert.match(source,/StaticConfiguration/);
 assert.match(source,/widgetURL\(URL\(string: "garciloga:\/\/open"\)\)/);
 assert.doesNotMatch(source,/userId|session|refreshToken|authToken|supabase|score|calificaciones/);
 assert.match(config,/GarcilogaWidget:\n    type: app-extension/);
 assert.match(config,/NSExtensionPointIdentifier: com\.apple\.widgetkit-extension/);
 assert.match(config,/target: GarcilogaWidget/);
 assert.match(config,/CFBundleURLSchemes:/);
 assert.match(app,/url\.host == "open"/);
 assert.match(app,/browser\.retry\(\)/);
});

test("iOS WebKit camera and microphone are consented only on trusted main-frame mobile route",()=>{
 const ios=read("mobile/ios/Garciloga/BrowserContainer.swift");
 assert.match(ios,/requestMediaCapturePermissionFor origin/);
 assert.match(ios,/frame\.isMainFrame/);
 assert.match(ios,/visible\.path == "\/mobile"/);
 assert.match(ios,/origin\.protocol == "https"/);
 assert.match(ios,/origin\.host == WebOrigin\.home\.host/);
 assert.match(ios,/case \.camera, \.microphone:/);
 assert.match(ios,/decisionHandler\(\.prompt\)/);
 assert.match(ios,/decisionHandler\(\.deny\)/);
});

test("Public offline micro-lessons are bundled with Android and iOS; neither stores grades",()=>{
 const android=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const ios=read("mobile/ios/Garciloga/GarcilogaApp.swift");
 assert.match(android,/private fun showOfflineMicrolearning\(\)/);
 assert.match(android,/setItems\(titles\)/);
 assert.match(android,/R\.string\.mobile_offline_case1/);
 assert.match(ios,/showOfflineLessons/);
 assert.match(ios,/Section\(BrowserCopy\.text\("offlineCase1Title"\)\)/);
 assert.match(ios,/offlineDisclaimer/);
 for(const folder of ["values","values-en","values-pt","values-fr"]){
  const xml=read("mobile/android/app/src/main/res/"+folder+"/strings.xml");
  for(const name of ["mobile_offline_button","mobile_offline_title","mobile_offline_case1","mobile_offline_case2","mobile_offline_case3"])
   assert.match(xml,new RegExp('name="'+name+'"'));
 }
 assert.doesNotMatch(android,/offlineMicrolearning.*?supabase/s);
});

test("Native haptics require an explicit trusted click from /mobile and an opt-in UI",()=>{
 const android=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 const ios=read("mobile/ios/Garciloga/BrowserContainer.swift");
 const mobile=read("app/mobile/mobile-toolkit.tsx");
 assert.match(android,/request\.hasGesture\(\)/);
 assert.match(android,/request\.url\.host == "haptic"/);
 assert.match(android,/HapticFeedbackConstants\.VIRTUAL_KEY/);
 assert.match(android,/browser\.url\?\.let \{ Uri\.parse\(it\)\.path == "\/mobile" \}/);
 assert.match(ios,/userTap, let source = webView\.url, WebOrigin\.isTrusted\(source\)/);
 assert.match(ios,/url\.host == "haptic"/);
 assert.match(ios,/UIImpactFeedbackGenerator\(style: \.light\)\.impactOccurred\(\)/);
 assert.match(mobile,/haptics && \(nativeAndroid \|\| nativeIOS\)/);
 assert.match(mobile,/garciloga:\/\/haptic\/tap/);
});
