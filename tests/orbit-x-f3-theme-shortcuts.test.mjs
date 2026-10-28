import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

// Offline source contracts for theme continuity and package-isolated launcher.
// These do not claim a full Android build or hardware certification.
const load=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const native=load('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt');
const mainShortcuts=load('mobile/android/app/src/main/res/xml/shortcuts.xml');
const qaShortcuts=load('mobile/android/app/src/review/res/xml/shortcuts.xml');
const gradle=load('mobile/android/app/build.gradle.kts');
const config=native.slice(native.indexOf('override fun onConfigurationChanged('),
 native.indexOf('override fun onDestroy()',native.indexOf('override fun onConfigurationChanged(')));
const palette=native.slice(native.indexOf('private fun readNativePalette('),
 native.indexOf('override fun onCreate(',native.indexOf('private fun readNativePalette(')));

test('F3 theme: initial render uses shared palette and never recreates WebView on change',()=>{
 assert.match(native,/palette = readNativePalette\(\)/);
 assert.match(config,/palette = readNativePalette\(\)/);
 assert.doesNotMatch(config,/recreate\(\)|browser\.loadUrl\(|browser = createBrowser\(\)/);
});

test('F3 theme: orientation recalculates insets before same-mode return',()=>{
 const refresh=config.indexOf('root.requestApplyInsets()');
 const noChange=config.indexOf('if (newNight == systemNight) return');
 assert.ok(refresh>=0 && noChange>refresh);
});

test('F3 theme: light/dark shell, browser and loading progress update in place',()=>{
 assert.match(config,/root\.background =[\s\S]*?palette\.canvas, palette\.canvasEnd/);
 assert.match(config,/browser\.setBackgroundColor\(palette\.canvas\)/);
 assert.match(config,/progress\.progressTintList =[\s\S]*?ColorStateList\.valueOf\(palette\.action\)/);
});

test('F3 theme: Android 14 system bars are refreshed from palette',()=>{
 assert.match(config,/Build\.VERSION\.SDK_INT < 35/);
 assert.match(config,/window\.statusBarColor = palette\.ink/);
 assert.match(config,/window\.navigationBarColor = palette\.ink/);
});

test('F3 theme: Android 15 respects trusted page appearance and safe-area scrims',()=>{
 assert.match(config,/webViewSupportsSafeArea\) Color\.TRANSPARENT else palette\.ink/);
 assert.match(config,/url != null && isTrustedOrigin\(Uri\.parse\(url\)\)/);
 assert.match(config,/syncChromeWithPage\(browser, url\)/);
 assert.match(config,/else applyPageTheme\(systemNight\)/);
});

test('F3 theme: every native Palette input is re-resolved from theme resources',()=>{
 const expected=['ink','canvas','canvasEnd','text','muted','action','onAction','coral','surfaceDay','surfaceNight'];
 for(const key of expected)assert.match(palette,new RegExp(key+' = getColor\\(R\\.color\\.garciloga_'));
 assert.equal((palette.match(/= getColor\(/g)||[]).length,expected.length);
});

function intents(xml){
 return [...xml.matchAll(/<intent\b[^>]+>/g)].map(x=>({
  package:x[0].match(/android:targetPackage="([^"]+)"/)?.[1],
  target:x[0].match(/android:targetClass="([^"]+)"/)?.[1]
 }));
}

test('F3 launcher: commercial shortcuts still target commercial package',()=>{
 const shortcuts=intents(mainShortcuts);
 assert.equal(shortcuts.length,2);
 for(const shortcut of shortcuts){
  assert.equal(shortcut.package,'com.garciloga.android');
  assert.equal(shortcut.target,'com.garciloga.android.MainActivity');
 }
});

test('F3 launcher: QA shortcuts target the distinct installed QA package',()=>{
 assert.match(gradle,/sourceSets\.getByName\("debug"\)\.res\.srcDir\("src\/review\/res"\)/);
 assert.match(gradle,/applicationId = "com\.garciloga\.android\.review"/);
 const shortcuts=intents(qaShortcuts);
 assert.equal(shortcuts.length,2);
 for(const shortcut of shortcuts){
  assert.equal(shortcut.package,'com.garciloga.android.review');
  assert.equal(shortcut.target,'com.garciloga.android.MainActivity');
 }
});

test('F3 launcher: QA retains only intended fixed relative destinations',()=>{
 assert.equal((qaShortcuts.match(/android:value="dashboard"/g)||[]).length,1);
 assert.equal((qaShortcuts.match(/android:value="help"/g)||[]).length,1);
 assert.deepEqual([...qaShortcuts.matchAll(/android:shortcutId="([^"]+)"/g)].map(x=>x[1]),['continue','help']);
 assert.match(native,/"dashboard" -> homeUrl \+ "inicio"/);
 assert.match(native,/"help" -> homeUrl \+ "help\/tickets"/);
});


test('F3 theme: offline panel refresh retains visibility, alpha and focus',()=>{
 const begin=native.indexOf('private fun refreshOfflinePanelTheme()');
 const end=native.indexOf('override fun onConfigurationChanged(',begin);
 assert.ok(begin>=0&&end>begin);
 const method=native.slice(begin,end);
 assert.match(config,/refreshOfflinePanelTheme\(\)/);
 assert.match(method,/val visibility = previous\.visibility/);
 assert.match(method,/val alpha = previous\.alpha/);
 assert.match(method,/val hadFocus = previous\.hasFocus\(\)/);
 assert.match(method,/replacement\.visibility = visibility/);
 assert.match(method,/replacement\.alpha = alpha/);
 assert.match(method,/root\.addView\(replacement, index, layout\)/);
 assert.match(method,/if \(hadFocus\) replacement\.getChildAt\(3\)\?\.requestFocus\(\)/);
});

test('F3 theme: offline refresh never destroys browser or changes navigation',()=>{
 const begin=native.indexOf('private fun refreshOfflinePanelTheme()');
 const end=native.indexOf('override fun onConfigurationChanged(',begin);
 const method=native.slice(begin,end);
 assert.doesNotMatch(method,/browser\.destroy\(\)|browser\.loadUrl\(|root\.removeView\(browser\)/);
 assert.match(method,/root\.requestApplyInsets\(\)/);
});
