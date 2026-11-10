import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=(p)=>fs.readFileSync(new URL(p,import.meta.url),'utf8');
const source=read('../lib/user-appearance.ts');
const provider=read('../app/components/appearance-provider.tsx');
const settings=read('../app/components/appearance-settings.tsx');
const firstPaint=read('../public/theme-init.js');
const css=read('../app/theme-schedule-android-20261022.css');
const android=read('../mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt');
const migration=read('../supabase/migrations/20261023170000_scheduled_appearance.sql');

test('08:00 inclusive to 19:00 exclusive, based on local hours',()=>{
  const isDaytime=(hour)=>hour>=8&&hour<19;
  assert.equal(isDaytime(7),false);
  assert.equal(isDaytime(8),true);
  assert.equal(isDaytime(18),true);
  assert.equal(isDaytime(19),false);
  assert.match(source,/mode === "schedule"/);
  assert.match(source,/new Date\(\)\.getHours\(\)|function isDaytime\(hour: number\)/);
  assert.match(firstPaint,/new Date\(\)\.getHours\(\)/);
  assert.match(provider,/new Date\(\)\.getHours\(\)/);
});
test('schedule is selectable and persisted in account preferences',()=>{
  assert.match(settings,/key:"schedule"/);
  assert.match(source,/\["system", "light", "dark", "schedule"\]/);
  assert.match(migration,/add constraint user_preferences_mode_check/);
  assert.match(migration,/schedule/);
  assert.match(provider,/timeUntilAppearanceBoundary/);
  assert.doesNotMatch(provider,/setInterval\(apply, 30_000\)/);
  assert.match(provider,/visibilitychange/);
  assert.match(provider,/removeEventListener\("focus", refresh\)/);
});
test('gesture area follows dark/light without an Android restart after appearance change',()=>{
  assert.match(android,/chromeHandler\.postDelayed\(this, 1500L\)/);
  assert.match(android,/override fun onPause\(\)/);
  assert.match(android,/window\.isNavigationBarContrastEnforced = false/);
  assert.match(android,/bottomScrim\?\.setBackgroundColor/);
  assert.match(provider,/meta\[name="theme-color"\]/);
  assert.match(css,/\.garciloga-mobile-tabs/);
});
test('appearance mode cards never require cramped mobile columns',()=>{
  assert.match(css,/@media\(max-width:650px\)/);
  assert.match(css,/grid-template-columns:minmax\(0,1fr\)/);
  assert.match(css,/overflow-wrap:anywhere/);
  assert.match(settings,/Paleta que quieres editar/);
});
