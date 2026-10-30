// Gate for synthetic test coverage ONLY, not certification of customer operations.
import {NARA_LAB_SCENARIOS} from '../data/nara-learning-scenarios.mjs';
import {evaluateNaraLab} from './nara-learning-lab.mjs';
import {normalizeNaraText} from './nara-guidance.mjs';
const FLOORS=Object.freeze({route:14,status:2,article:6,blocked:4,allowed:4,fallback:4});
const INVALID=Object.freeze({syntheticGatePassed:false,scope:'synthetic-only',total:0,passed:0,failed:0,reasons:Object.freeze(['invalid-corpus'])});
export function auditNaraSyntheticReadiness(scenarios=NARA_LAB_SCENARIOS){
 if(!Array.isArray(scenarios)||scenarios.length>500)return INVALID;
 const report=evaluateNaraLab(scenarios);
 if(!report)return INVALID;
 const reasons=[];
 if(report.total<36)reasons.push('minimum-scenario-coverage');
 const ids=new Set(),prompts=new Set();
 for(const s of scenarios){
   if(typeof s?.id!=='string'||!/^[a-z][a-z0-9-]{3,60}$/.test(s.id))reasons.push('invalid-scenario-id');
   if(ids.has(s.id))reasons.push('duplicate-scenario-id');
   ids.add(s.id);
   const fingerprint=s.kind+'|'+normalizeNaraText(s.message).replace(/\s+/g,' ').trim();
   if(prompts.has(fingerprint))reasons.push('duplicate-scenario-content');
   prompts.add(fingerprint);
 }
 for(const [kind,minimum] of Object.entries(FLOORS)){
   if((report.byKind[kind]?.total??0)<minimum)reasons.push('missing-'+kind+'-coverage');
   if((report.byKind[kind]?.passed??0)!==(report.byKind[kind]?.total??0))reasons.push('failed-'+kind+'-checks');
 }
 if(report.failed>0)reasons.push('failed-scenarios');
 const unique=Object.freeze([...new Set(reasons)]);
 return Object.freeze({syntheticGatePassed:unique.length===0,scope:'synthetic-only',total:report.total,passed:report.passed,failed:report.failed,reasons:unique});
}
