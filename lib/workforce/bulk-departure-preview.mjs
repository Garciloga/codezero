/** Pure preview for bulk offboarding; no DB writes or authorization grants.
 * Context must be loaded server-side from the complete, tenant-scoped membership snapshot
 * and current seat usage (including invitations/reservations under the existing policy).
 * Recheck every row and capacity in the existing authorized RPC at execution time.
 * All rows must pass before a caller may offer confirmation. No billing changes.
 */
export function previewBulkDepartures(rows, context) {
 const MAX=100;
 const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const key=v=>typeof v==="string"?v.toLowerCase():"";
 const roles=new Set(["owner","admin","manager","supervisor"]);
 const reasons=new Set(["left_company","role_change","other"]);
 const rejected=(code)=>({ready:false,issues:[{row:null,code}],rows:[],capacity:null});
 if(!Array.isArray(rows)||rows.length===0||rows.length>MAX)return rejected("INVALID_BATCH_SIZE");
 if(!context||!uuid(context.organizationId)||!uuid(context.actorId)||!Array.isArray(context.members)||!Number.isSafeInteger(context.used)||context.used<0||!Number.isSafeInteger(context.seatLimit)||context.seatLimit<0)return rejected("INVALID_CONTEXT");
 const members=new Map();
 for(const member of context.members){
  if(!member||key(member.organization_id)!==key(context.organizationId)||!uuid(member.user_id)||members.has(key(member.user_id))||typeof member.active!=="boolean")return rejected("INVALID_CONTEXT");
  members.set(key(member.user_id),member);
 }
 const actor=members.get(key(context.actorId));
 if(!actor?.active||!["owner","admin"].includes(actor.role))return rejected("FORBIDDEN");
 const activeCount=[...members.values()].filter(m=>m.active).length;
 if(context.used<activeCount)return rejected("INVALID_CONTEXT");
 const selected=new Set(),duplicates=new Set(),issues=[],valid=[];
 for(const r of rows){if(uuid(r?.target_id)){const id=key(r.target_id);if(selected.has(id))duplicates.add(id);selected.add(id);}}
 for(let i=0;i<rows.length;i++){
  const r=rows[i],row=i+1,fail=code=>issues.push({row,code});
  if(!r||!uuid(r.target_id)){fail("INVALID_TARGET");continue;}
  const id=key(r.target_id),member=members.get(id);
  if(duplicates.has(id)){fail("DUPLICATE_TARGET");continue;}
  if(!member?.active){fail("TARGET_UNAVAILABLE");continue;}
  if(id===key(context.actorId)||member.role==="owner"){fail("PROTECTED_TARGET");continue;}
  if(!reasons.has(r.reason)){fail("INVALID_REASON");continue;}
  const hasSuccessor=r.successor_id!==undefined&&r.successor_id!==null&&r.successor_id!=="";
  const successor=hasSuccessor?members.get(key(r.successor_id)):null;
  if(hasSuccessor&&(!uuid(r.successor_id)||!successor?.active||!roles.has(successor.role)||selected.has(key(r.successor_id)))){fail("INVALID_SUCCESSOR");continue;}
  const reports=[...members.values()].filter(m=>m.active&&key(m.reports_to)===id&&!selected.has(key(m.user_id)));
  if(reports.length&&!successor){fail("SUCCESSOR_REQUIRED");continue;}
  // A successor must not be below the departing member, even through another departing member.
  if(successor){let cursor=successor,visited=new Set();let cycle=false;
   while(cursor){const current=key(cursor.user_id);if(current===id||visited.has(current)){cycle=true;break;}visited.add(current);const parent=key(cursor.reports_to);if(!parent)break;cursor=members.get(parent);if(!cursor?.active){cycle=true;break;}}
   if(cycle){fail("INVALID_SUCCESSOR_HIERARCHY");continue;}
  }
  valid.push({row,target_id:id,successor_id:successor?key(successor.user_id):null,reason:r.reason});
 }
 const ready=issues.length===0&&valid.length===rows.length;
 return {ready,issues,rows:valid,capacity:ready?{usedBefore:context.used,usedAfter:context.used-valid.length,seatLimit:context.seatLimit,availableAfter:Math.max(0,context.seatLimit-context.used+valid.length)}:null};
}
