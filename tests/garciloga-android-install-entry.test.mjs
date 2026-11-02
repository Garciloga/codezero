import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const page=readFileSync(new URL("../app/(public)/descargas/page.tsx",import.meta.url),"utf8");
const home=readFileSync(new URL("../app/(public)/page.tsx",import.meta.url),"utf8");
const mobile=readFileSync(new URL("../app/components/public-mobile-landing.tsx",import.meta.url),"utf8");
const install=readFileSync(new URL("../app/components/android-web-install.tsx",import.meta.url),"utf8");
const verified=readFileSync(new URL("../lib/verified-mobile-release.ts",import.meta.url),"utf8");

test("Android has visible entry points on mobile and public home",()=>{
  assert.match(mobile,/href="\/descargas"/);
  assert.match(home,/Instalar versión web oficial/);
  assert.match(page,/AndroidWebInstall\/>/);
  assert.match(page,/Instalar Garciloga desde el navegador/);
});

test("Android install prompt is native browser controlled and accessible",()=>{
  assert.match(install,/beforeinstallprompt/);
  assert.match(install,/event\.preventDefault\(\)/);
  assert.match(install,/event\.prompt\(\)/);
  assert.match(install,/event\.userChoice/);
  assert.match(install,/appinstalled/);
  assert.match(install,/type="button"/);
  assert.match(install,/role="status"/);
  assert.match(install,/Añadir a pantalla de inicio/);
});

test("no quarantined debug APK is advertised as a production download",()=>{
  assert.match(page,/APK de distribución/);
  assert.match(page,/compilación de depuración 1\.3\.2 se mantiene separada/);
  assert.match(page,/\{apk \? <>/);
  assert.match(page,/href="\/descargas\/android\.apk"/);
  assert.match(verified,/APPROVED_ANDROID_RELEASE\.distributable/);
  assert.doesNotMatch(home,/versión Android oficial ya puede descargarse directamente/);
  assert.doesNotMatch(page,/href="https:\/\/[^"]+\.apk"/);
});
