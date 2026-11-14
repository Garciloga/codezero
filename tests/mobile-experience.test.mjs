import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Mobile dashboard reads actual progress and routes instead of fabricated metrics",()=>{
  const page=read("app/dashboard/page.tsx");
  assert.match(page,/progress=\{primaryProgress\}/);
  assert.match(page,/nextTitle=\{professionalTitle\?\?nextLesson\?\.title/);
  assert.match(read("app/components/mobile-learning-home.tsx"),/role="progressbar"/);
});
test("Classic keeps learning tabs; Pocket adds a profile destination without removing avatar access",()=>{
  const nav=read("app/components/mobile-tabs.tsx");
  assert.match(nav,/\/weekly-cases/);
  assert.match(nav,/\/competencies/);
  assert.match(nav,/const personal=mobileCenterEnabled\?\[/);
  assert.match(nav,/href:"\/profile"/);
  assert.match(nav,/href:"\/mobile\/jornada"/);
  assert.match(nav,/href:"\/mobile\/modulos"/);
  assert.match(read("app/components/vivo-shell.tsx"),/className="vivo-mobile-profile-shortcut" href="\/profile"/);
  assert.match(nav,/aria-current=/);
});
test("Android marker is presentation-only; share is guarded by trusted HTTPS origin",()=>{
  const app=read("mobile/android/app/src/main/java/com/garciloga/android/MainActivity.kt");
  assert.match(app,/GarcilogaAndroid\/1\.\d+\.\d+/);
  assert.match(app,/if \(isTrustedOrigin\(uri\) && uri\.path == "\/dashboard"/);
  assert.match(app,/Intent\.ACTION_SEND/);
  assert.doesNotMatch(app,/addJavascriptInterface/);
});
test("Mobile CSS preserves nav safe area and keyboard focus",()=>{
  const css=read("app/mobile-experience.css");
  assert.match(css,/env\(safe-area-inset-bottom/);
  assert.match(css,/:focus-visible/);
  assert.match(css,/@media print/);
});



test("Pocket exposes the employee document archive by default for active organization members",()=>{
  const modules=read("app/mobile/pocket-modules.tsx");
  assert.match(modules,/id:"docs",name:"Documentos"/);
  assert.match(modules,/documentsHref=organizationId\?\?"\/documentos\?empresa="/);
  assert.match(modules,/href:documentsHref/);
  assert.doesNotMatch(modules,/Pendiente de habilitación/);
});
