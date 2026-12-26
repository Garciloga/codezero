import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const config = JSON.parse(read('mobile/shared/executive-tokens.json'));
const android = read('mobile/android/app/src/main/res/values/colors.xml');
const night = read('mobile/android/app/src/main/res/values-night/colors.xml');
const swift = read('mobile/ios/Garciloga/ExecutiveTokens.swift');
function colorFromXml(xml, name) {
  // Android resource keys in this test are trusted, fixed strings.
  return xml.match(new RegExp('<color name="' + name + '">(#(?:[A-Fa-f0-9]{6}))</color>'))?.[1]?.toUpperCase();
}
test('Executive palette native Android matches mobile source of truth', () => {
  const c=config.colors;
  for (const [key, resource, document] of [
    ['ink','garciloga_ink',android],
    ['actionLight','garciloga_action',android],
    ['actionDark','garciloga_action',night],
    ['canvasLight','garciloga_canvas',android],
    ['canvasDark','garciloga_canvas',night],
    ['cardLight','garciloga_surface_day',android],
    ['cardDark','garciloga_surface_night',android],
    ['textLight','garciloga_text',android],
    ['textDark','garciloga_text',night],
    ['mutedLight','garciloga_muted',android],
    ['mutedDark','garciloga_muted',night]
  ]) assert.equal(colorFromXml(document,resource),c[key],key);
});
test('Executive iOS Swift tokens match the shared manifest', () => {
  for (const key of ['ink','actionLight','actionDark','canvasLight','canvasDark','cardLight','cardDark','textLight','textDark','mutedLight','mutedDark','borderLight','borderDark']) {
    assert.match(swift,new RegExp('static let '+key+': UInt32 = 0x'+config.colors[key].slice(1),'i'),key);
  }
  assert.match(swift,/scheduledLightStartHour = 8/);
  assert.match(swift,/scheduledDarkStartHour = 19/);
});
test('Neither client adds billing, auth bypasses or cross-tenant data from theme', () => {
  assert.equal(config.safeguards.newBilling,false);
  assert.deepEqual(config.safeguards.nativePermissionsAdded,[]);
  assert.equal(config.safeguards.publicJobsAddonVisibleToUnlicensedEmployees,false);
  assert.match(read('mobile/ios/Garciloga/BrowserContainer.swift'),/WebOrigin\.isTrusted/);
  assert.match(read('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt'),/isTrustedOrigin/);
});
test('iOS theme adapts the native safe-area shell, not the trusted web authorization', () => {
  const code = read('mobile/ios/Garciloga/BrowserContainer.swift');
  assert.match(code,/pageIsDark/);
  assert.match(code,/refreshExecutiveAppearance/);
  assert.match(code,/document\.documentElement\.getAttribute\('data-appearance'\)/);
  assert.match(code,/scrollView\.backgroundColor = canvas/);
  assert.match(read('mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt'),/progressTintList = ColorStateList\.valueOf\(palette\.action\)/);
});
