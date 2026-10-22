import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(
  'mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt',
  'utf8'
);

test('Android 1.1 reserves system bars only for WebViews without CSS-safe-area support', () => {
  assert.match(source, /webViewSupportsSafeArea = webViewMajorVersion >= 136/);
  assert.match(source, /!webViewSupportsSafeArea -> maxOf\(bars\.bottom, keyboard\)/);
  assert.match(source, /webViewMajorVersion < 139 -> \(keyboard - bars\.bottom\)\.coerceAtLeast\(0\)/);
  assert.match(source, /else -> 0 \/\/ M139\+ resizes the visual viewport/);
  assert.match(source, /setMargins\(webSide, bars\.top \+ toolbarHeight, webRight, webBottom\)/);
  assert.match(source, /if \(webViewSupportsSafeArea\) Color\.TRANSPARENT/);
});

test('Android native toolbar, offline screen and progress keep their own insets', () => {
  assert.match(source, /setMargins\(bars\.left, bars\.top \+ toolbarHeight, bars\.right, maxOf\(bars\.bottom, keyboard\)\)/);
  assert.match(source, /setMargins\(bars\.left, bars\.top \+ toolbarHeight, bars\.right, 0\)/);
  assert.match(source, /setMargins\(bars\.left, bars\.top, bars\.right, 0\)/);
  assert.match(source, /root\.requestApplyInsets\(\)/);
});

test('native shell never installs a JavaScript privilege bridge', () => {
  assert.doesNotMatch(source, /addJavascriptInterface\s*\(/);
});
