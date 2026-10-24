import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "../sandbox-runtime/node_modules/playwright/index.mjs";
import {isKnownVercelFeedbackNoise} from "./portal-console-policy.mjs";

// Public, read-only QA. No login, test accounts, write API calls or financial actions.
// Preview protection remains enabled. Use a short-lived trusted OIDC token if available.
const raw = process.env.GARCILOGA_PORTAL_QA_URL;
assert.ok(raw, "Specify GARCILOGA_PORTAL_QA_URL (QA preview or localhost)");
const target = new URL(raw);
const local = ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
const remote = target.protocol === "https:" &&
  target.hostname.endsWith(".vercel.app") &&
  process.env.GARCILOGA_PORTAL_QA_HOST === target.hostname;
assert.ok((local || remote) && !target.username && !target.password && target.pathname === "/" &&
  !target.search && !target.hash, "Refuse unknown or non-preview browser target");
const origin = target.origin;
const token = process.env.VERCEL_OIDC_TOKEN;
// This token is injected only into requests matching this exact origin.
const engines={chromium,firefox,webkit};
const engineName=process.env.GARCILOGA_PORTAL_BROWSER??"chromium";
assert.ok(Object.hasOwn(engines,engineName),"Supported browsers: chromium, firefox, webkit");
const browser = await engines[engineName].launch({
  headless: true,
  ...(engineName==="chromium" && process.env.CODEZERO_BROWSER_EXECUTABLE
    ? {executablePath:process.env.CODEZERO_BROWSER_EXECUTABLE} : {}),
  ...(engineName==="chromium" ? {args:["--no-sandbox","--disable-dev-shm-usage"]} : {}),
});
const findings = [];
// Diagnostic data is referenced after the browser closes, so keep it in outer scope.
const firstPartyAssetFailures=[];
let ignoredVercelFeedback=0;
let checks = 0;
const success = what => { checks++; console.log("PASS " + what); };
const fail = (what,error) => findings.push(what + ": " + String(error?.message ?? error));
const check = async (what,fn) => { try { await fn(); success(what); } catch (err) { fail(what,err); } };
try {
  const context = await browser.newContext({ viewport:{width:1280,height:820}, colorScheme:"light", reducedMotion:"reduce" });
  const page = await context.newPage();
  const browserErrors=[];
  page.on("response",res=>{
    const url=res.url();
    if(url.startsWith(origin+"/_next/") && res.status()>=400 && ["script","stylesheet"].includes(res.request().resourceType())) {
      firstPartyAssetFailures.push(res.status()+" "+new URL(url).pathname);
    }
  });
  page.on("requestfailed",request=>{
    if(request.url().startsWith(origin+"/_next/") && ["script","stylesheet"].includes(request.resourceType())) {
      firstPartyAssetFailures.push("NETWORK "+new URL(request.url()).pathname+" "+(request.failure()?.errorText??"unknown"));
    }
  });
  page.on("pageerror",error=>browserErrors.push(error.message));
  page.on("console",msg=>{
    if(msg.type()!=="error" || /favicon/i.test(msg.text())) return;
    const location=msg.location();
    if(isKnownVercelFeedbackNoise(msg.text(),location?.url??"")) {
      ignoredVercelFeedback++;
      return;
    }
    browserErrors.push((location?.url??"unknown")+": "+msg.text());
  });
  // Prevent all non-origin requests; no cross-site credentials, no mutating calls.
  await page.route("**/*",route=>{
    const request=route.request();
    const u=new URL(request.url());
    if(u.origin!==origin || !["GET","HEAD"].includes(request.method())) return route.abort();
    const headers={...request.headers()};
    if(token) headers["x-vercel-trusted-oidc-idp-token"]=token;
    return route.continue({headers});
  });
  const visit=async(path)=>{
    const response=await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:20000});
    assert.equal(response?.status(),200,"HTTP 200 "+path+" (check preview protection)");
    if(path==="/programas"){
      await page.locator("#public-program-query").waitFor({state:"visible",timeout:15000});
      // DOMContentLoaded only certifies server HTML, not React client hydration.
      await page.waitForLoadState("load",{timeout:20000});
    }
  };
  // A server-rendered catalog may display 9 cards without interactive React.
  // React 19 attaches __reactProps$ to hydrated input nodes. Do not treat SSR
  // markup as proof of the onChange handler being ready.
  const waitForCatalogHydration=async()=>{
    try {
      await page.waitForFunction(()=>{
        const input=document.querySelector("#public-program-query");
        return !!input && Object.keys(input).some(key=>
          key.startsWith("__reactProps$") && typeof input[key]?.onChange==="function");
      },null,{timeout:18000});
    } catch {
      const snapshot=await page.evaluate(()=>{
        const input=document.querySelector("#public-program-query");
        const keys=input?Object.keys(input):[];
        const scripts=[...document.scripts];
        const resources=performance.getEntriesByType("resource");
        return {
          readyState:document.readyState,
          inputPresent:!!input,
          searchText:input?.value??null,
          cards:document.querySelectorAll(".program-catalog-grid article").length,
          reactPropsAttached:keys.some(key=>key.startsWith("__reactProps$")),
          nextFlightStreamPresent:Array.isArray(window.__next_f),
          scriptTags:scripts.length,
          scriptResourceCount:resources.filter(r=>r.initiatorType==="script").length,
          scriptResourcesWithNoTransfer:resources.filter(r=>r.initiatorType==="script"&&r.transferSize===0).length,
        };
      });
      throw new Error("React no activó el evento onChange del buscador después de cargar la página: "+
        JSON.stringify({...snapshot,firstPartyAssetFailures:firstPartyAssetFailures.slice(-8),
          javascriptErrors:browserErrors.slice(-5)}));
    }
  };
  await check("catálogo renderizado",async()=>{
    await visit("/programas");
    assert.equal(await page.locator(".program-catalog-grid article").count(),9);
    assert.equal(await page.locator("#public-program-query").getAttribute("type"),"search");
    assert.equal(await page.locator(".public-program-explorer__summary").getAttribute("aria-live"),"polite");
  });
  await check("búsqueda real y borrado tras hidratación",async()=>{
    await waitForCatalogHydration();
    const field=page.locator("#public-program-query");
    await field.fill("soporte");
    await page.waitForFunction(()=>document.querySelectorAll(".program-catalog-grid article").length===2);
    await field.fill("cuentas");
    await page.waitForFunction(()=>document.querySelectorAll(".program-catalog-grid article").length===2);
    await field.fill("comptes");
    await page.waitForFunction(()=>document.querySelectorAll(".program-catalog-grid article").length===2);
    await field.fill("zzzx-sin-coincidencia");
    await page.waitForFunction(()=>document.querySelectorAll(".program-catalog-grid article").length===0);
    assert.equal(await page.locator(".public-program-explorer__empty").isVisible(),true);
    await page.getByRole("button",{name:"Limpiar búsqueda"}).first().click();
    await page.waitForFunction(()=>document.querySelectorAll(".program-catalog-grid article").length===9);
    assert.equal(await field.inputValue(),"");
  });
  await check("navegación de catálogo al temario",async()=>{
    await page.locator(".program-catalog-grid article").first().getByRole("link").click();
    await page.waitForURL(/\/programas\/customer_success$/);
    assert.equal(await page.locator(".program-level-jump a").count(),15);
    assert.equal(await page.locator(".program-syllabus article[id^='nivel-']").count(),15);
    await page.locator('.program-level-jump a[href="#nivel-15"]').click();
    assert.equal(new URL(page.url()).hash,"#nivel-15");
    assert.equal(await page.locator("#nivel-15").count(),1);
  });
  await check("cuatro viewports sin desplazamiento horizontal",async()=>{
    for(const width of [320,360,390,412]){
      await page.setViewportSize({width,height:850});
      for(const path of ["/programas","/programas/customer_success"]){
        await page.goto(origin+path,{waitUntil:"domcontentloaded",timeout:20000});
        await page.waitForTimeout(220);
        const metrics=await page.evaluate(()=>({document:document.documentElement.scrollWidth,
          viewport:window.innerWidth,body:document.body.scrollWidth}));
        assert.ok(metrics.document<=metrics.viewport+1,
          width+" "+path+" width "+metrics.document+" > "+metrics.viewport);
      }
    }
  });
  await check("teclado y foco visibles en catálogo",async()=>{
    await page.setViewportSize({width:1280,height:800});
    await visit("/programas");
    const field=page.locator("#public-program-query");
    await field.focus();
    assert.equal(await field.evaluate(el=>el===document.activeElement),true);
    await waitForCatalogHydration();
    // React may initialize between navigation and user input; verify behavior
    // instead of assuming that server-rendered cards imply interactivity.
    let responsive=false;
    // A fast DOMContentLoaded can precede React hydration. Retry the *input*
    // (not only the assertion) so an event sent too early is not mistaken for a defect.
    for(let attempt=0;attempt<3 && !responsive;attempt++){
      await field.fill("qa-no-results-keyboard-readiness");
      try {
        await page.waitForFunction(()=>{
          return document.querySelectorAll(".program-catalog-grid article").length===0 &&
            !!document.querySelector(".public-program-explorer__empty");
        },null,{timeout:4500});
        responsive=true;
      } catch {
        await page.waitForTimeout(350);
      }
    }
    if(!responsive){
      const diagnostic=await page.evaluate(()=>{
        const input=document.querySelector("#public-program-query");
        return {readyState:document.readyState,searchText:input?.value??null,
          cards:document.querySelectorAll(".program-catalog-grid article").length,
          emptyState:!!document.querySelector(".public-program-explorer__empty"),
          scriptTags:document.scripts.length};
      });
      throw new Error("La búsqueda no responde tras 3 intentos de hidratación; revisar JavaScript del portal. "+JSON.stringify({
        ...diagnostic,firstPartyAssetFailures:firstPartyAssetFailures.slice(-8),
        javascriptErrors:browserErrors.slice(-5)}));
    }
    await field.fill("customer success");
    await page.waitForFunction(()=>{
      const cards=document.querySelectorAll(".program-catalog-grid article");
      return cards.length===1 && !!cards[0].querySelector('a[href="/programas/customer_success"]');
    },null,{timeout:12000});
    assert.equal(await field.inputValue(),"customer success");
    await field.press("Tab");
    assert.equal(await page.getByRole("button",{name:"Limpiar búsqueda"}).evaluate(el=>el===document.activeElement),true);
  });
  await check("contraste estructural y movimiento reducido",async()=>{
    await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
    await page.goto(origin+"/programas",{waitUntil:"domcontentloaded"});
    assert.ok(await page.locator(".public-program-explorer").isVisible());
    assert.equal(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),true);
  });
  await check("precios sin llamada a la antigua lista de espera",async()=>{
    const response=await page.goto(origin+"/pricing",{waitUntil:"domcontentloaded"});
    assert.equal(response?.status(),200);
    assert.equal(await page.getByText("Consultar lista de espera").count(),0);
    assert.equal(await page.getByRole("link",{name:"Ver estado de los complementos"}).getAttribute("href"),"/roadmap");
  });
  if(process.env.GARCILOGA_PORTAL_AXE==="1"){
    await check("WCAG axe-core 2.0/2.1/2.2 AA, móvil, luz y oscuridad",async()=>{
      const {readFileSync}=await import("node:fs");
      const axe=readFileSync(new URL("../sandbox-runtime/node_modules/axe-core/axe.min.js",import.meta.url),"utf8");
      const audits=[
        {path:"/programas",width:1280},
        {path:"/programas",width:320},
        {path:"/programas/customer_success",width:390},
        {path:"/pricing",width:1280}
      ];
      const violations=[];
      for(const theme of ["light","dark"]){
        for(const {path,width} of audits){
          await page.setViewportSize({width,height:850});
          await page.emulateMedia({colorScheme:theme,reducedMotion:"reduce"});
          const response=await page.goto(origin+path,{waitUntil:"load",timeout:25000});
          assert.equal(response?.status(),200,path+" status");
          if(path==="/programas") await waitForCatalogHydration();
          await page.addScriptTag({content:axe});
          const result=await page.evaluate(async()=>globalThis.axe.run(document,{
            runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}
          }));
          violations.push(...result.violations.map(v=>({
            page:path,theme,width,id:v.id,impact:v.impact,
            affected:v.nodes.length,
            targets:v.nodes.slice(0,5).map(node=>node.target)
          })));
        }
      }
      assert.deepEqual(violations,[],"WCAG violations; fix before promotion");
    });
  }
  await check("sin errores JavaScript ni fallos de assets propios",async()=>{
    assert.deepEqual(browserErrors,[]);
    assert.deepEqual(firstPartyAssetFailures,[]);
  });
  await context.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify({sha:process.env.GARCILOGA_PORTAL_QA_SHA??"not-supplied",
  url:origin,browser:engineName,axeEnabled:process.env.GARCILOGA_PORTAL_AXE==="1",pass:checks,fail:findings.length,ignoredVercelFeedback,firstPartyAssetFailures,failures:findings},null,2));
if(findings.length) process.exitCode=1;
