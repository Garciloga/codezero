import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const script=fileURLToPath(new URL("./portal-browser-qa.mjs",import.meta.url));
const engines=["chromium","firefox","webkit"];
const checks=[];
for(const browser of engines){
  console.log("\n=== GARCILOGA QA "+browser.toUpperCase()+" + WCAG ===");
  const run=spawnSync(process.execPath,[script],{
    stdio:"inherit",timeout:240000,
    env:{...process.env,GARCILOGA_PORTAL_BROWSER:browser,GARCILOGA_PORTAL_AXE:"1"}
  });
  checks.push({browser,exitCode:run.status,error:run.error?.code??null,
    passed:run.status===0&&!run.error});
}
console.log("\nGARCILOGA CROSS-BROWSER MATRIX");
console.log(JSON.stringify({sha:process.env.GARCILOGA_PORTAL_QA_SHA??"not-supplied",
  engines:checks,pass:checks.filter(x=>x.passed).length,
  fail:checks.filter(x=>!x.passed).length},null,2));
if(checks.some(x=>!x.passed))process.exitCode=1;
