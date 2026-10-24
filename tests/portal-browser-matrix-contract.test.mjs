import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const matrix=readFileSync(new URL("../scripts/portal-matrix-qa.mjs",import.meta.url),"utf8");
test("matriz cubre Chromium Firefox WebKit y WCAG obligatoria",()=>{
  assert.match(matrix,/\["chromium","firefox","webkit"\]/);
  assert.match(matrix,/GARCILOGA_PORTAL_AXE:"1"/);
  assert.match(matrix,/GARCILOGA_PORTAL_BROWSER:browser/);
});
test("matriz no convierte fallos del navegador en aprobaciones",()=>{
  assert.match(matrix,/run.status===0&&!run.error/);
  assert.match(matrix,/process.exitCode=1/);
  assert.match(matrix,/timeout:240000/);
  assert.doesNotMatch(matrix,/execSync|shell:true|production/);
});
