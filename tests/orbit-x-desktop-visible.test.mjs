import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("desktop spotlight is added to every real role-specific Inicio screen",()=>{
 for(const path of ["app/inicio/orbit-home.tsx","app/inicio/orbit-team-home.tsx","app/inicio/orbit-platform-home.tsx"]){
  const page=read(path);
  assert.match(page,/styles\.heroDesktop/,path);
  assert.match(page,/styles\.heroCopy/,path);
  assert.match(page,/styles\.heroSpotlight/,path);
  assert.match(page,/<aside className=\{styles\.heroSpotlight\}/,path);
 }
 const student=read("app/inicio/orbit-home.tsx");
 assert.match(student,/percent===null\?'—':percent\+'%'/);
 const team=read("app/inicio/orbit-team-home.tsx");
 assert.match(team,/unavailable\|\|average===null/);
 const platform=read("app/inicio/orbit-platform-home.tsx");
 assert.match(platform,/data\.organizations\?\?'—'/);
});
test("actual Orbit CSS module produces real desktop layout, not global legacy-only tweaks",()=>{
 const styles=read("app/components/orbit-surface.module.css");
 for(const rule of [".heroCopy",".heroDesktop",".heroSpotlight",".heroSpotlightLabel",".metricFeature",".metricLink",".shortcut",".panel"])
  assert.ok(styles.includes(rule),rule);
 assert.match(styles,/@media screen and \(min-width:901px\)/);
 assert.match(styles,/grid-template-columns:minmax\(0,1\.35fr\) minmax\(250px,\.75fr\)/);
 assert.match(styles,/@media screen and \(min-width:901px\) and \(max-width:1170px\)/);
 assert.match(styles,/prefers-reduced-motion:reduce/);
 assert.match(styles,/--orbit-cta-ink:var\(--user-accent-foreground,#fff\)/);
 assert.doesNotMatch(styles,/--orbit-cta-ink:var\(--vivo-positive-text/);
 assert.match(styles,/\.heroSpotlight\{display:none\}/);
});
test("actual Courses route has executive cover and count, with content disclaimer retained",()=>{
 const page=read("app/courses/page.tsx");
 const css=read("app/orbit-x-22-desktop-parity.css");
 assert.match(page,/ox23-academy-hero/);
 assert.match(page,/ox23-academy-overview/);
 assert.match(page,/courses===null\?'—':courses\.length/);
 assert.match(page,/Leer no acredita competencias ni emite certificados/);
 assert.match(page,/courseProgress\(/);
 assert.match(css,/\.published-courses-list>\.published-course-card/);
 assert.match(css,/@media screen and \(min-width:901px\)/);
});
test("the desktop fix preserves the mobile bar and the live content contract",()=>{
 const tabs=read("app/components/mobile-tabs.tsx");
 const style=read("app/orbit-x-22-desktop-parity.css");
 assert.match(tabs,/const personal=mobileCenterEnabled\?\[/);
 assert.match(tabs,/href:"\/profile"/);
 assert.match(tabs,/href:courseHref/);
 assert.match(style,/@media\(max-width:900px\)/);
 assert.match(read("public/sw.js"),/only hashed/);
 assert.match(read("public/sw.js"),/Network only for pages/);
});
