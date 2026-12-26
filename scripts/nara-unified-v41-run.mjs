import {runIntegratedDiagnostics} from './lib/nara-integrated-diagnostics-v41.mjs';
const result=runIntegratedDiagnostics();
console.log(JSON.stringify(result,null,2));
if(result.checks.some(x=>!x.passed))process.exitCode=1;
