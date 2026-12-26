import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=readFileSync(new URL("../scripts/portal-browser-qa.mjs",import.meta.url),"utf8");
test("portal browser QA: apunta a un host QA exacto, evita mutaciones y fugas de token",()=>{
  assert.match(src,/GARCILOGA_PORTAL_QA_HOST/);
  assert.match(src,/endsWith\("\.vercel\.app"\)/);
  assert.match(src,/!target\.username/);
  assert.match(src,/!target\.password/);
  assert.match(src,/u\.origin!==origin/);
  assert.match(src,/\["GET","HEAD"\]/);
  assert.match(src,/x-vercel-trusted-oidc-idp-token/);
  assert.doesNotMatch(src,/console\.log\(token\)/);
});
test("portal browser QA: prueba búsquedas, navegación, cuatro tamaños y teclado",()=>{
  for(const pattern of [/getByRole\("button"/,/program-catalog-grid article/,/cuentas/,
   /comptes/,/zzzx-sin-coincidencia/,/320,360,390,412/,/\.program-level-jump a/,
   /field\.press\("Tab"\)/,/GARCILOGA_PORTAL_AXE/,/browserErrors/]){
    assert.match(src,pattern);
  }
});

test("QA de teclado verifica hidratación antes de afirmar foco y errores no silenciados",()=>{
  assert.match(src,/qa-no-results-keyboard-readiness/);
  assert.match(src,/hidratación/);
  assert.match(src,/cards\[0\]\.querySelector/);
  assert.match(src,/isKnownVercelFeedbackNoise/);
  assert.match(src,/page\.on\("pageerror"/);
  assert.match(src,/browserErrors\.push/);
});

test("QA captura fallos de recursos de Next sin ocultar 401 de la propia aplicación",()=>{
  assert.match(src,/firstPartyAssetFailures/);
  assert.match(src,/requestfailed/);
  assert.match(src,/res\.status\(\)>=400/);
  assert.match(src,/javascriptErrors:browserErrors/);
});

test("el reporte final puede leer el diagnóstico de assets después de cerrar Chromium",()=>{
  const declaration=src.indexOf("const firstPartyAssetFailures=[];");
  const browserTry=src.search(/try\s*\{\s*const context/);
  const report=src.lastIndexOf("ignoredVercelFeedback,firstPartyAssetFailures,failures:findings");
  assert.ok(declaration>=0 && declaration<browserTry, "la variable debe estar antes del bloque try");
  assert.ok(report>browserTry,"el resumen debe conservar el diagnóstico");
  assert.match(src,/assert\.deepEqual\(firstPartyAssetFailures,\[\]\)/);
});

test("las comprobaciones de scope de Chromium son compatibles con CRLF de Windows",()=>{
  const windows=src.replace(/\r?\n/g,"\r\n");
  const checkScope=text=>{
    const declaration=text.indexOf("const firstPartyAssetFailures=[];");
    const browserTry=text.search(/try\s*\{\s*const context/);
    const report=text.lastIndexOf("ignoredVercelFeedback,firstPartyAssetFailures,failures:findings");
    assert.ok(declaration>=0 && browserTry>declaration && report>browserTry);
  };
  checkScope(src);
  checkScope(windows);
});
test("el navegador espera a que React adjunte onChange antes de enviar la búsqueda",()=>{
  assert.match(src,/waitForCatalogHydration/);
  assert.match(src,/__reactProps\$/);
  assert.match(src,/typeof input\[key\]\?\.onChange==="function"/);
  assert.match(src,/React no activó el evento onChange/);
  assert.match(src,/page\.waitForLoadState\("load"/);
});

test("runner soporta tres motores y WCAG 2.2 AA sin desproteger Vercel",()=>{
  for(const pattern of [/const engines=\{chromium,firefox,webkit\}/,
    /GARCILOGA_PORTAL_BROWSER/,/engineName==="chromium"/,
    /wcag22aa/,/runOnly:\{type:"tag"/,/GARCILOGA_PORTAL_AXE/]) assert.match(src,pattern);
});
