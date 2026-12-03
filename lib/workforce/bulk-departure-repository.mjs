/** Server adapter for the atomic bulk-departure candidate RPC.
 * Requires authenticated owner/admin session, confirmed server preview, trusted
 * membership versions and a stable request ID. Never retry with a new ID after
 * ambiguous transport failure; reconcile using the same immutable request.
 * Called after server preview; the database migration applies the entire batch atomically.
 */
export async function commitAtomicBulkDeparture(db,request){
 const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
 const result=(status,reason)=>({status,reason});
 if(typeof db?.rpc!=='function'||!request||!uuid(request.organizationId)||!uuid(request.actorId)||!uuid(request.requestId)||!Number.isSafeInteger(request.expectedUsed)||request.expectedUsed<0||!Array.isArray(request.rows)||request.rows.length<1||request.rows.length>100)return result('REJECTED','INVALID_REQUEST');
 const targets=new Set(),rows=[];
 for(const row of request.rows){
  if(!row||!uuid(row.target_id)||!['left_company','role_change','other'].includes(row.reason)||!Object.hasOwn(row,'expected_activated_at')||(row.expected_activated_at!==null&&(typeof row.expected_activated_at!=='string'||!Number.isFinite(Date.parse(row.expected_activated_at))))||(row.successor_id!=null&&!uuid(row.successor_id)))return result('REJECTED','INVALID_ROW');
  const target=row.target_id.toLowerCase();
  if(target===request.actorId.toLowerCase()||targets.has(target))return result('REJECTED','INVALID_TARGET');
  targets.add(target);
  rows.push({target_id:target,successor_id:row.successor_id?.toLowerCase()??null,reason:row.reason,expected_activated_at:row.expected_activated_at});
 }
 let response;
 try{response=await db.rpc('company_execute_bulk_departures',{p_org:request.organizationId,p_actor:request.actorId,p_request:request.requestId,p_expected_used:request.expectedUsed,p_rows:rows});}catch{return result('UNKNOWN','RECONCILE_REQUEST_ID');}
 const definitive=new Set(['INVALID_BATCH','ORGANIZATION_UNAVAILABLE','FORBIDDEN','REQUEST_ID_CONFLICT','SEAT_USAGE_CHANGED','INVALID_ROW','INVALID_TARGET_OR_REASON','PROTECTED_OR_INACTIVE_TARGET','MEMBER_VERSION_CHANGED','SUCCESSOR_REQUIRED','INVALID_SUCCESSOR','HIERARCHY_CYCLE','INVALID_SUCCESSOR_HIERARCHY','DEPARTURE_HIERARCHY_CYCLE','ATTENDANCE_SESSION_OPEN']);
 if(response?.error){const e=response.error;return e.code==='P0001'&&definitive.has(e.message)?result('REJECTED',e.message):result('UNKNOWN','RECONCILE_REQUEST_ID');}
 const d=response?.data;
 if(d?.status!=='COMPLETED'||d.request_id?.toLowerCase()!==request.requestId.toLowerCase()||d.used_before!==request.expectedUsed||!Number.isSafeInteger(d.used_after)||d.used_after<0||!Array.isArray(d.rows)||d.rows.length!==rows.length)return result('UNKNOWN','INVALID_RECEIPT');
 const seen=new Set();
 for(const row of d.rows){const id=uuid(row?.target_id)?row.target_id.toLowerCase():null;if(!id||!targets.has(id)||seen.has(id)||row.status!=='APPLIED')return result('UNKNOWN','INVALID_RECEIPT');seen.add(id);}
 return {status:'COMPLETED',requestId:d.request_id,usedBefore:d.used_before,usedAfter:d.used_after,rows:d.rows};
}
