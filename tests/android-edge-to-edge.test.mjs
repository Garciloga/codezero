import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src=fs.readFileSync('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt','utf8');
test('modern fullscreen WebViews do not double-reserve Android status and navigation areas',()=>{
 assert.match(src,/webViewSupportsSafeArea = webViewMajorVersion >= 136/);
 assert.match(src,/val webTop = if \(webViewSupportsSafeArea\) 0 else bars\.top/);
 assert.match(src,/webViewMajorVersion < 139 -> \(keyboard - bars\.bottom\)\.coerceAtLeast\(0\)/);
 assert.match(src,/else -> 0/);
});
test('older WebViews and offline panels keep safe fallback insets',()=>{
 assert.match(src,/!webViewSupportsSafeArea -> maxOf\(bars\.bottom, keyboard\)/);
 assert.match(src,/setMargins\(bars\.left, bars\.top, bars\.right, maxOf\(bars\.bottom, keyboard\)\)/);
 assert.match(src,/progress\.layoutParams = it/);
});
test('navigation/system chrome distinguishes light public pages from green private headers',()=>{
 assert.match(src,/onDarkHeader = fields\.getOrNull\(1\) == "private"/);
 assert.match(src,/WindowInsetsController\.APPEARANCE_LIGHT_STATUS_BARS/);
 assert.match(src,/WindowInsetsController\.APPEARANCE_LIGHT_NAVIGATION_BARS/);
});
