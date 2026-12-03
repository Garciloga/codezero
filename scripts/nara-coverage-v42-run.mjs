import {compareUpdatedCoverage} from './lib/nara-coverage-v42.mjs';
const r=compareUpdatedCoverage();
console.log(JSON.stringify(r,null,2));
if(r.old.candidate!==69||r.current.candidate!==69||r.current.abstained!==931||r.current.rejected!==0||r.lost.length||r.answerChanges.length||r.negativeDiagnostics.passed!==4)process.exitCode=1;
