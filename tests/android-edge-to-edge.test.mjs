import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(
  'mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt', 'utf8'
);

test('non-fullscreen WebViews require M144+ for CSS safe-area support', () => {
  assert.match(source, /webViewSupportsSafeArea = webViewMajorVersion >= 144/);
  assert.match(source, /webViewMajorVersion < 139 -> maxOf\(bars\.bottom, keyboard\)/);
  assert.match(source, /!webViewSupportsSafeArea -> bars\.bottom/);
  assert.match(source, /else -> 0 \/\/ M144\+: CSS handles system bars/);
  assert.match(source, /setMargins\(webSide, bars\.top \+ toolbarHeight, webRight, webBottom\)/);
  assert.match(source, /if \(webViewSupportsSafeArea\) Color\.TRANSPARENT/);
});

test('native toolbar, offline panel and progress have separate insets', () => {
  assert.match(source, /setMargins\(bars\.left, bars\.top \+ toolbarHeight, bars\.right, maxOf\(bars\.bottom, keyboard\)\)/);
  assert.match(source, /setMargins\(bars\.left, bars\.top \+ toolbarHeight, bars\.right, 0\)/);
  assert.match(source, /setMargins\(bars\.left, bars\.top, bars\.right, 0\)/);
  assert.match(source, /\(launchPanel\.layoutParams as FrameLayout\.LayoutParams\)[\s\S]*?setMargins\(bars\.left, bars\.top \+ toolbarHeight, bars\.right, maxOf\(bars\.bottom, keyboard\)\)/);
  assert.match(source, /root\.requestApplyInsets\(\)/);
});

test('native client exposes no privileged Javascript bridge', () => {
  assert.doesNotMatch(source, /addJavascriptInterface\s*\(/);
});
