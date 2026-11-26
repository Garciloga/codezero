import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const page=readFileSync(new URL("../app/(public)/page.tsx",import.meta.url),"utf8");
const component=readFileSync(new URL("../app/components/public-mobile-landing.tsx",import.meta.url),"utf8");
const header=readFileSync(new URL("../app/components/public-header.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../app/(public)/orbit-x-mobile-home.css",import.meta.url),"utf8");

test("Android home stays scoped to public root and keeps one responsive hero",()=>{
  // 2026-11-26 redesign (Propuesta B · Mercury): one responsive hero for desktop and phones.
  assert.match(page,/className="gm-hero"/);
  assert.match(page,/import '\.\/orbit-x-mobile-home\.css'/);
  assert.match(page,/import '\.\/home-mercury\.css'/);
  assert.doesNotMatch(page,/<PublicMobileLanding/);
  assert.match(css,/@media screen and \(max-width:767px\)/);
  assert.doesNotMatch(css,/\.public-home:has\(\.g26-mobile-home\) > \.public-hero \{display:none\}/);
  assert.match(css,/\.public-home:has\(\.g26-mobile-home\) > \.public-stats \{display:none\}/);
  assert.ok(page.indexOf('gm-hero')<page.indexOf('gm-stats'),'hero renders before the catalogue counts');
  assert.match(css,/\.g26-mobile-home \{display:none\}/);
});
test("public content names capabilities and links to actual routes without fabricated progress",()=>{
  for(const name of ["Rutas por puesto","Casos y decisiones","Evidencias y certificados","Prisma y analíticas","Progreso individual y de equipo"]){
    assert.ok(component.includes(name),name);
  }
  assert.match(component,/counts\?\.levels/);
  assert.match(component,/counts\?\.lessons/);
  assert.match(component,/El progreso real se muestra al iniciar sesión/);
  assert.doesNotMatch(component,/65%|12 de 18|8 Competencias|3 miembros/i);
  for(const path of ["/inicio","/programas","/como-funciona","/companies"]){
    assert.ok(component.includes(path));
  }
});
test("glass header is sticky, scroll-driven and menu-accessible on Android",()=>{
  assert.match(header,/window\.scrollY > 42/);
  assert.match(header,/window\.addEventListener\("scroll", update, \{passive:true\}\)/);
  assert.match(header,/public-header--orbit-home/);
  assert.match(header,/closeMenu/);
  assert.match(css,/position:sticky !important/);
  assert.match(css,/data-home-scrolled="true"/);
  assert.match(css,/:has\(\.public-mobile-menu\[open\]\)/);
  assert.match(css,/prefers-contrast:more/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
test("theme, bottom safe area and mobile support clearance remain present",()=>{
  assert.match(css,/data-appearance="dark"/);
  assert.match(css,/safe-area-inset-bottom/);
  assert.match(css,/body:has\(\.g26-mobile-home\) \.gx-support-trigger/);
  assert.match(css,/data-mobile-keyboard="true"/);
  assert.match(css,/g26-mobile-bottom-nav a\[aria-current="page"\]/);
});

