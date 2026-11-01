/**
 * Nara QA · evidence ledger and certification state machine.
 * Records are append-only JSON lines. States: PASS, FAIL, BLOCKED, NOT_COVERED,
 * REGRESSION (previously PASS, now FAIL) and CERTIFIED (every required
 * acceptance PASS on the same SHA AND an explicit human review record).
 * A Vercel READY deployment or a passing contract is never CERTIFIED.
 */
import {appendFileSync,existsSync,mkdirSync,readFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {sanitize} from './diagnosis.mjs';

export const STATES=Object.freeze(['PASS','FAIL','BLOCKED','NOT_COVERED','CERTIFIED','REGRESSION']);
const FIELDS=['module','feature','testType','test','sha','branch','environment','startedAt','durationMs','result',
 'evidence','error','severity','cause','proposal','pr','retryOf','reviewedBy'];

export function record(fields){
 if(!['PASS','FAIL','BLOCKED','NOT_COVERED'].includes(fields.result))throw Error('LEDGER_INVALID_RESULT');
 if(!/^[0-9a-f]{7,40}$|^unavailable$/.test(fields.sha??''))throw Error('LEDGER_SHA_REQUIRED');
 const r={schemaVersion:1};
 for(const k of FIELDS)if(fields[k]!==undefined)r[k]=typeof fields[k]==='string'?sanitize(fields[k]):fields[k];
 return r;
}
export function append(file,rec){mkdirSync(dirname(file),{recursive:true});appendFileSync(file,JSON.stringify(rec)+'\n',{mode:0o600});}
export function load(file){
 if(!existsSync(file))return [];
 return readFileSync(file,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l);}catch{return null;}}).filter(Boolean);
}

/** Current state of one test key (module+test) across its history, oldest first. */
export function testState(history){
 if(!history.length)return 'NOT_COVERED';
 const last=history.at(-1).result;
 if(last==='FAIL'&&history.slice(0,-1).some(h=>h.result==='PASS'))return 'REGRESSION';
 return last;
}

/** Module certification: requirements must all PASS on the given SHA plus a review record. */
export function moduleState(records,{module,sha,requirements}){
 const mine=records.filter(r=>r.module===module);
 const byTest=new Map();for(const r of mine)(byTest.get(r.test)??byTest.set(r.test,[]).get(r.test)).push(r);
 const states=[...byTest].map(([test,h])=>({test,state:testState(h)}));
 if(states.some(s=>s.state==='REGRESSION'))return {state:'REGRESSION',states};
 if(states.some(s=>s.state==='FAIL'))return {state:'FAIL',states};
 const atSha=mine.filter(r=>r.sha===sha);
 const missing=requirements.filter(q=>!atSha.some(r=>r.testType===q&&r.result==='PASS'));
 const reviewed=atSha.some(r=>r.testType==='human-review'&&r.result==='PASS'&&r.reviewedBy);
 if(!mine.length)return {state:'NOT_COVERED',states,missing};
 if(missing.length)return {state:states.some(s=>s.state==='BLOCKED')?'BLOCKED':'NOT_COVERED',states,missing};
 return {state:reviewed?'CERTIFIED':'PASS',states,missing:reviewed?[]:['human-review']};
}
export function lastGreen(records,module){return records.filter(r=>r.module===module&&r.result==='PASS').at(-1)?.sha??null;}
