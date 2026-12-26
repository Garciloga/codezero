import {compareExpandedCoverage} from './lib/nara-coverage-v43.mjs';
const r=compareExpandedCoverage();
console.log(JSON.stringify(r,null,2));
if(r.current.candidate!==102||r.current.abstained!==898||r.current.rejected!==0||r.added.length!==33||r.lost.length||r.answerChanges.length||r.negativeDiagnostics.passed!==4)process.exitCode=1;
