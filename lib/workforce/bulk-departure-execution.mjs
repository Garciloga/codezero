import {previewBulkDepartures} from './bulk-departure-preview.mjs';
/** Server-side orchestration core, not an API or transactional database implementation.
 * A caller must authenticate, verify explicit confirmation, persist batch/row receipts
 * and serialize or atomically guard concurrent mutations. No automatic retry or rollback.
 * commitRow must call the existing offboard_company_member RPC with current authorization.
 * The adapter must distinguish definitive rejection from ambiguous transport failure.
 * A stopped batch requires reconciliation before resumption; no billing operations.
 */
async function executeApprovedBulkDepartures({rows,organizationId,actorId,readContext,commitRow,preview}){
 // Only the server constructs this object after authenticating the request and explicit confirmation.
 const unavailable=(reason)=>({status:'BLOCKED',reason,results:[],pending:Array.isArray(rows)?rows.length:null});
 if(typeof readContext!=='function'||typeof commitRow!=='function'||typeof preview!=='function')return unavailable('ADAPTER_UNAVAILABLE');
 let snapshot;
 try{snapshot=await readContext();}catch{return unavailable('CONTEXT_UNAVAILABLE');}
 if(snapshot?.organizationId!==organizationId||snapshot?.actorId!==actorId)return unavailable('CONTEXT_MISMATCH');
 const plan=preview(rows,snapshot);
 if(!plan.ready)return {...unavailable('PREVIEW_REJECTED'),issues:plan.issues};
 const pending=new Map(plan.rows.map(r=>[r.target_id,r]));
 const results=[];
 const finish=(status,reason)=>({status,reason,results,pending:pending.size});
 // Process reports before their departing supervisors so the existing single-row RPC
 // does not move a departing report to a different team unnecessarily.
 while(pending.size){
  try{snapshot=await readContext();}catch{return finish('STOPPED','CONTEXT_UNAVAILABLE');}
  if(snapshot?.organizationId!==organizationId||snapshot?.actorId!==actorId)return finish('STOPPED','CONTEXT_MISMATCH');
  const current=preview([...pending.values()],snapshot);
  if(!current.ready)return {...finish('STOPPED','STATE_CHANGED'),issues:current.issues};
  const parents=new Set();
  for(const m of snapshot.members){
   if(m.active&&pending.has(String(m.user_id).toLowerCase())&&pending.has(String(m.reports_to).toLowerCase()))parents.add(String(m.reports_to).toLowerCase());
  }
  const next=[...pending.values()].find(r=>!parents.has(r.target_id));
  if(!next)return finish('STOPPED','DEPARTURE_HIERARCHY_CYCLE');
  // Adapter must use existing authorized RPC; a success is only a durable, confirmed result.
  // A network error or unknown outcome is never retried automatically.
  let outcome;
  try{outcome=await commitRow({organizationId,actorId,targetId:next.target_id,successorId:next.successor_id,reason:next.reason});}
  catch{results.push({row:next.row,target_id:next.target_id,status:'UNKNOWN'});return finish('STOPPED','RECONCILE_UNKNOWN_RESULT');}
  if(outcome?.status==='APPLIED'){
   results.push({row:next.row,target_id:next.target_id,status:'APPLIED'});
   pending.delete(next.target_id);
  }else{
   const status=outcome?.status==='REJECTED'?'REJECTED':'UNKNOWN';
   results.push({row:next.row,target_id:next.target_id,status});
   return finish('STOPPED',status==='REJECTED'?'ROW_REJECTED':'RECONCILE_UNKNOWN_RESULT');
  }
 }
 return finish('COMPLETED',null);
}
export function runBulkDepartures(options){return executeApprovedBulkDepartures({...options,preview:previewBulkDepartures});}
