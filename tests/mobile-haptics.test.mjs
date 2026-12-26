import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
const root=new URL("../",import.meta.url);
const read=file=>readFileSync(fileURLToPath(new URL(file,root)),"utf8");

test("Android native haptics are limited to a gesture on the authorized mobile route",()=>{
 const code=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
 assert.match(code,/request\.hasGesture\(\)/);
 assert.match(code,/request\.url\.host == "haptic"/);
 assert.match(code,/request\.url\.path == "\/tap"/);
 assert.match(code,/browser\.url\?\.let \{ Uri\.parse\(it\)\.path == "\/mobile" \}/);
 assert.match(code,/browser\.performHapticFeedback\(HapticFeedbackConstants\.VIRTUAL_KEY\)/);
});

test("iOS native haptics are consented only within trusted web navigation",()=>{
 const code=read("mobile/ios/Garciloga/BrowserContainer.swift");
 assert.match(code,/guard userTap, let source = webView\.url, WebOrigin\.isTrusted\(source\)/);
 assert.match(code,/url\.host == "haptic" && url\.path == "\/tap" && source\.path == "\/mobile"/);
 assert.match(code,/UIImpactFeedbackGenerator\(style: \.light\)\.impactOccurred\(\)/);
});

test("Mobile view only exposes native haptic control after opting in",()=>{
 const code=read("app/mobile/mobile-toolkit.tsx");
 assert.match(code,/<Switch className="mobile-lab-switch" isSelected=\{haptics\} onChange=\{setHaptics\}>/);
 assert.match(code,/haptics && \(nativeAndroid \|\| nativeIOS\)/);
 assert.match(code,/href="garciloga:\/\/haptic\/tap"/);
});
