/** Read exact pinned historical reports; no network or production calls. */
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {EVIDENCE} from './nara-architecture-audit-v40.mjs';
export function loadAuditRecords(){
 const root=new URL('../../docs/nara/',import.meta.url);
 return EVIDENCE.map(e=>{
  const b=readFileSync(new URL(e.file,root)),sha=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
  if(sha!==e.sha)throw Error('V40_BLOB_MISMATCH:'+e.version);
  const raw=b.toString('utf8');
  if(e.kind==='documented_count'){
   if(!raw.includes(e.count+'/'+e.count))throw Error('V40_DOCUMENTED_COUNT_MISSING:'+e.version);
   // These two pinned documents explicitly record the limited JS runs and no production/live verification.
   return {version:e.version,sha,kind:e.kind,passed:e.count,total:e.count,productionApproved:false,liveVerified:false,facts:{}};
  }
  const d=JSON.parse(raw);if(d.id!=='nara-v'+e.version+'-executed-diagnostic'||d.schema!==1)throw Error('V40_REPORT_ID:'+e.version);
  let facts={};
  if(e.version===24)facts={fullBankExecuted:d.fullBankExecuted,actualEditorialPreviewExecuted:d.actualEditorialPreviewExecuted};
  if(e.version===30)facts={trainingPerformed:d.trainingPerformed,weightsChanged:d.weightsChanged,trainingIsolationVerified:d.trainingIsolationVerified};
  if(e.version===33)facts={...d.historicalCoverage,consciousnessPercent:d.consciousnessPercent};
  if(e.version===34)facts={...d.catalog,tenantStateKnown:d.tenantStateKnown};
  if(e.version===35)facts={persistentStorageDeployed:d.persistentStorageDeployed,authenticatedStorage:d.authenticatedStorage};
  if(e.version===39)facts={fullAssemblyExecuted:d.fullAssemblyExecuted,fullEditorialPipelineExecuted:d.fullEditorialPipelineExecuted,fullBankExecuted:d.fullBankExecuted};
  return {version:e.version,sha,kind:e.kind,passed:d.diagnostics?.passed,total:d.diagnostics?.total,productionApproved:d.productionApproved,liveVerified:d.liveVerified,facts};
 });
}
