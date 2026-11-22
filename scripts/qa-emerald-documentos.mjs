#!/usr/bin/env node
/**
 * QA local de Documentos Emerald Premium. No crea PR, no hace merge,
 * no despliega, no toca Supabase ni servicios de cobro.
 *
 * Uso en una copia completa del repo (rama de trabajo):
 *   node scripts/qa-emerald-documentos.mjs
 *   node scripts/qa-emerald-documentos.mjs --install
 *
 * El reporte se escribe fuera del árbol Git, en el directorio temporal.
 */
import {spawnSync} from "node:child_process";
import {mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";

const steps = [
  ["TypeScript", "npm", ["run", "typecheck"]],
  ["Emerald Premium", "node", ["--test", "tests/employee-documents-emerald-premium.test.mjs"]],
  ["Documentos y firmas", "npm", ["run", "test:employee-documents"]],
  ["Guías y cobertura Nara", "node", ["--test",
    "tests/nara-usage-guides.test.mjs",
    "tests/nara-usage-guides-questions.test.mjs",
    "tests/nara-guide-coverage.test.mjs"]],
  ["Compilación Next.js", "npm", ["run", "build"]],
];

let branch="desconocida", commit="desconocido";
try {
  branch=execFileSync("git", ["branch", "--show-current"], {encoding:"utf8"}).trim();
  commit=execFileSync("git", ["rev-parse", "HEAD"], {encoding:"utf8"}).trim();
} catch {}
const expectedBranch="feat/emerald-premium-documentos-20261121";
if (branch !== expectedBranch) {
  console.error("ABORTADO: ejecuta sobre "+expectedBranch+"; rama actual: "+branch);
  process.exit(2);
}
const results=[];
if (process.argv.includes("--install")) steps.unshift(["Dependencias", "npm", ["ci", "--ignore-scripts"]]);
for (const [name, command, args] of steps) {
  console.log("\n══ "+name+" ══\n$ "+[command,...args].join(" "));
  const started=Date.now();
  const run=spawnSync(command,args,{cwd:process.cwd(),env:{...process.env,CI:"1",NEXT_TELEMETRY_DISABLED:"1"},stdio:"inherit",shell:process.platform==="win32"});
  const ok=run.status===0;
  results.push({name,pass:ok,exitCode:run.status,seconds:Math.round((Date.now()-started)/1000)});
  if (!ok) {
    console.error("FAIL: "+name);
    // Nara tiene una regresión independiente documentada; aun así compilamos
    // para obtener el resultado de Next.js. El estado global permanece FAIL.
    if (name !== "Guías y cobertura Nara") break;
  }
}
const complete=results.length===steps.length&&results.every(r=>r.pass);
const report={branch,commit,status:complete?"PASS":"FAIL",completed:results.length===steps.length,checks:results,productionUntouched:true};
const directory=mkdtempSync(join(tmpdir(),"garciloga-emerald-qa-"));
const path=join(directory,"result.json");
writeFileSync(path,JSON.stringify(report,null,2)+"\n");
console.log("\nQA_RESULT status="+report.status+" pass="+results.filter(x=>x.pass).length+" fail="+results.filter(x=>!x.pass).length);
console.log("Reporte local: "+path);
process.exit(complete?0:1);
