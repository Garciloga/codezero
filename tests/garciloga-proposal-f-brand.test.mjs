import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {OPENING_GROUND,openingSvg,openingVector} from "../scripts/brand-opening-mark.mjs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const svg=read("public/brand-g.svg");
const paths=[...svg.matchAll(/<path [^>]*d="([^"]+)"\/>/g)].map(m=>m[1]);
const mark=read("app/components/brand-mark.tsx");
const logo=read("app/components/brand-logo.tsx");
const android=read("mobile/android/app/src/main/res/drawable/ic_launcher_foreground.xml");
const mono=read("mobile/android/app/src/main/res/drawable/ic_launcher_monochrome.xml");
const css=read("app/garciloga-proposal-f-brand.css");

test("approved Proposal F has two exact geometry paths across web and native Android",()=>{
 assert.equal(paths.length,2);
 for(const p of paths){assert.ok(p.length>250);assert.ok(mark.includes(p));assert.ok(android.includes(p));assert.ok(mono.includes(p));}
 assert.match(svg,/#[0-9a-f]{6}/i);
 assert.match(android,/#00604B/);assert.match(android,/#65E7AC/);
 assert.match(mono,/#FFFFFF/);
});
test("G is embedded as initial, not duplicated before Garciloga",()=>{
 assert.match(logo,/import \{BrandGlyph\}/);
 assert.match(logo,/<BrandGlyph\/>/);
 assert.doesNotMatch(logo,/M78\.64 19\.86A40\.5/);
 const shell=read("app/components/vivo-shell.tsx");
 // Authenticated navigation persists: it must not replay logo animation on each route.
 assert.match(shell,/<AnimatedBrand\/>/);
 assert.doesNotMatch(shell,/<AnimatedBrand key=\{path\}\/>/);
 assert.match(read("app/components/public-header.tsx"),/<AnimatedBrand key=\{pathname\}\/>/);
});
test("Inicio watermark respects light and dark contrast and remains decorative",()=>{
 assert.match(css,/main\.wrap\.inicio-page::before/);
 assert.match(css,/url\("\/brand-g\.svg"\)/);
 assert.match(css,/pointer-events:none/);
 assert.match(css,/data-appearance="dark"/);
 assert.match(css,/@media\s*\(max-width:900px\)/);
 assert.match(css,/@media\s*\(forced-colors:active\)/);
 const layout=read("app/layout.tsx");
 assert.ok(layout.indexOf("garciloga-proposal-f-brand.css")>layout.indexOf("garciloga-unified-experience-20261024.css"));
});
test("PWA and Android native launcher use current identity",()=>{
 assert.match(read("app/manifest.ts"),/\/brand-g\.svg/);
 assert.match(read("app/icon.svg"),/garciloga-f-forest/);
 for(const file of ["ic_launcher.xml","ic_launcher_round.xml"]){const x=read("mobile/android/app/src/main/res/mipmap-anydpi-v26/"+file);assert.match(x,/ic_launcher_monochrome/);assert.match(x,/garciloga_surface_day/);}
 const gradle=read("mobile/android/app/build.gradle.kts");assert.match(gradle,/versionCode = 14/);assert.match(gradle,/versionName = "1\.3\.3"/);
});


test("G ribbon reveals on entry and responds to mouse and keyboard focus",()=>{
  assert.match(css,/@keyframes garciloga-g-arrive/);
  assert.match(css,/@keyframes garciloga-word-arrive/);
  assert.match(css,/\.brand-logo > svg/);
  assert.match(css,/\.brand-logo > path/);
  assert.match(css,/\.vivo-compact-mark \.brand-mark/);
  assert.match(css,/@media \(hover:hover\) and \(pointer:fine\)/);
  assert.match(css,/:hover \.brand-logo > svg/);
  assert.match(css,/:focus-visible \.brand-logo > svg/);
  assert.match(css,/@media \(prefers-reduced-motion:reduce\)/);
  assert.match(css,/animation:none/);
  assert.match(css,/transition:none/);
  assert.doesNotMatch(css,/infinite/);
});


test("G Aurora watermark is visible in light/dark, masked away from content",()=>{
  assert.match(css,/--garciloga-g-aurora-opacity:\.16/);
  assert.match(css,/--garciloga-g-aurora-opacity:\.22/);
  assert.match(css,/--garciloga-g-aurora-opacity:\.115/);
  assert.match(css,/--garciloga-g-aurora-opacity:\.15/);
  assert.match(css,/main\.wrap\.inicio-page::before/);
  assert.match(css,/main\.wrap\.inicio-page::after/);
  assert.match(css,/-webkit-mask-image:linear-gradient/);
  assert.match(css,/background:radial-gradient/);
  assert.match(css,/pointer-events:none/);
  assert.match(css,/@media \(prefers-contrast:more\)/);
  assert.match(css,/@media \(forced-colors:active\)/);
  assert.match(css,/--garciloga-g-aurora-glow:transparent/);
});


test("la pantalla de arranque usa la G aprobada en Android, iPhone y app instalada",()=>{
  const res="mobile/android/app/src/main/res/";
  const splash=read(res+"drawable/splash_icon.xml"),bar=read(res+"drawable/brand_wordmark.xml");
  for(const p of paths)assert.ok(bar.includes(p));
  // El arranque lleva la G original con su luz, sobre su propio verde, y sale de una sola fuente.
  assert.equal(splash,openingVector());
  assert.equal(read("docs/brand/garciloga-g-original.svg"),openingSvg());
  assert.ok(read(res+"values/colors.xml").includes('garciloga_brand_ground">'+OPENING_GROUND));
  for(const v of ["values-v31","values-night-v31"]){
   const style=read(res+v+"/styles.xml");
   assert.match(style,/windowSplashScreenBackground">@color\/garciloga_brand_ground/);
   assert.match(style,/IconBackgroundColor">@color\/garciloga_brand_ground/);
  }
  assert.match(read("app/manifest.ts"),/BRAND_PAPER = "#FFFEFB"[\s\S]*background_color: BRAND_PAPER/);
  const maker=read("scripts/pwa-startup-assets.mjs");
  assert.match(maker,/public\/brand-g\.svg/);assert.doesNotMatch(maker,/#FF8A5B/);
});
test("Android conserva el logo hasta que la página carga, con salida por error y por tiempo",()=>{
  const main=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
  assert.match(main,/if \(!firstPageShown\) return false\s+root\.viewTreeObserver\.removeOnPreDrawListener\(this\)/);
  assert.match(main,/SDK_INT >= 31\) holdSplash\(\)\s+browser\.postDelayed\(\{ revealBrowser\(\) \}, 2500\)/);
  const problem=main.slice(main.indexOf("private fun showConnectionProblem()"));
  assert.match(problem.slice(0,300),/revealBrowser\(\)/);
});
