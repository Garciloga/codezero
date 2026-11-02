#!/usr/bin/env node
/** Read-only critical E2E gap report for the Nara QA PR, never a launch gate. */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {QA_MODULES} from '../lib/qa-master/catalog.mjs';
import {buildCriticalReport} from '../lib/qa-master/critical-journeys.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(root,'reports/qa-master');
let browser=null;
try{browser=JSON.parse(readFileSync(resolve(out,'browser-evidence.json'),'utf8'));}
catch{/* No executed authenticated browser: coverage remains NOT_COVERED. */}
const report=buildCriticalReport({modules:QA_MODULES,browser,
 expectedTargetSha:process.env.GARCILOGA_QA_BROWSER_TARGET_SHA??null,
 expectedDeploymentId:process.env.GARCILOGA_QA_BROWSER_TARGET_DEPLOYMENT_ID??null});
report.generatedAt=new Date().toISOString();
report.runnerSha=process.env.GITHUB_SHA??null;
mkdirSync(out,{recursive:true});
writeFileSync(resolve(out,'critical-coverage.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600});
const md=['# Nara QA · recorridos críticos de plataforma','',
 'Este inventario consolida las obligaciones E2E del Master independiente #398.',
 'No sustituye las pruebas reales ni autoriza producción.','',
 'Escenarios críticos: '+report.criticalJourneys,
 'Faltantes de E2E integral: '+report.notCovered,
 'Bloqueados por catálogo: '+report.blocked,
 'Señales autenticadas del Preview verificables: '+(report.browserEvidenceAttested?'SÍ (parciales)':'NO'),'',
 '| Recorrido | Módulos | Estado | Evidencia parcial |',
 '| --- | --- | --- | --- |',
 ...report.rows.map(r=>'| '+r.title+' | '+r.modules.join(', ')+' | '+r.status+
  ' | '+r.partialBrowserSignals.map(s=>s.id+':'+s.status).join(', ').replaceAll('|','/')+' |'),'',
 'Los contratos y los smoke checks no pueden convertir NOT_COVERED en PASS.'].join('\n');
writeFileSync(resolve(out,'critical-coverage.md'),md+'\n',{mode:0o600});
if(process.env.GITHUB_STEP_SUMMARY){
 const {appendFileSync}=await import('node:fs');
 appendFileSync(process.env.GITHUB_STEP_SUMMARY,md+'\n');
}
console.log('NARA_QA_CRITICAL_GAPS · total='+report.criticalJourneys+
 ' · not_covered='+report.notCovered+' · blocked='+report.blocked+
 ' · partial_attestation='+report.browserEvidenceAttested+' · certified=false');
