import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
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
 assert.match(read("app/components/vivo-shell.tsx"),/<BrandLogo\/>/);
 assert.match(read("app/components/public-header.tsx"),/<BrandLogo\/>/);
});
test("Inicio watermark respects light and dark contrast and remains decorative",()=>{
 assert.match(css,/main\.wrap\.inicio-page::before/);
 assert.match(css,/url\("\/brand-g\.svg"\)/);
 assert.match(css,/pointer-events:none/);
 assert.match(css,/data-appearance="dark"/);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css,/@media\(forced-colors:active\)/);
 const layout=read("app/layout.tsx");
 assert.ok(layout.indexOf("garciloga-proposal-f-brand.css")>layout.indexOf("garciloga-unified-experience-20261024.css"));
});
test("PWA and Android native launcher use current identity",()=>{
 assert.match(read("app/manifest.ts"),/\/brand-g\.svg/);
 assert.match(read("app/icon.svg"),/garciloga-f-forest/);
 for(const file of ["ic_launcher.xml","ic_launcher_round.xml"]){const x=read("mobile/android/app/src/main/res/mipmap-anydpi-v26/"+file);assert.match(x,/ic_launcher_monochrome/);assert.match(x,/garciloga_surface_day/);}
 const gradle=read("mobile/android/app/build.gradle.kts");assert.match(gradle,/versionCode = 10/);assert.match(gradle,/versionName = "1\.2\.1"/);
});
