/** Server-side read adapter for the candidate presence-policy RPC.
 * Caller must authenticate and authorize the employee/kiosk first. Never accept
 * a policy snapshot from a client. INHERIT is an explicit successful read;
 * transport failure is BLOCKED and must never fall back to legacy presence.
 * Not wired to the punch API until the migration, integration and guides are ready.
 */
export async function readEmployeePresenceSnapshot(db,{organizationId,employeeId}){
 const valid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const same=(a,b)=>valid(a)&&valid(b)&&a.toLowerCase()===b.toLowerCase();
 const blocked=reason=>({status:'BLOCKED',reason});
 if(!valid(organizationId)||!valid(employeeId)||typeof db?.rpc!=='function')return blocked('INVALID_CONTEXT');
 let result;
 try{result=await db.rpc('tt_read_employee_presence_policy',{p_org:organizationId,p_employee:employeeId});}catch{return blocked('PRESENCE_POLICY_UNAVAILABLE');}
 if(!result||result.error||!result.data)return blocked('PRESENCE_POLICY_UNAVAILABLE');
 const d=result.data;
 if(!same(d.employee?.organization_id,organizationId)||!same(d.employee?.id,employeeId)||d.employee.active!==true)return blocked('EMPLOYEE_INACTIVE');
 if(!Number.isSafeInteger(d.version)||d.version<0||!['INHERIT','REQUIRED','NOT_REQUIRED'].includes(d.mode)||!Array.isArray(d.branches)||d.branches.length>100)return blocked('INVALID_POLICY_SNAPSHOT');
 if(d.version===0&&d.mode!=='INHERIT')return blocked('INVALID_POLICY_SNAPSHOT');
 if(d.mode==='INHERIT')return d.branches.length===0?{status:'INHERIT',version:d.version}:blocked('INVALID_POLICY_SNAPSHOT');
 const seen=new Set();
 for(const b of d.branches){
  if(!valid(b?.id)||!same(b.organization_id,organizationId)||typeof b.active!=='boolean'||typeof b.presence_enabled!=='boolean'||seen.has(b.id.toLowerCase()))return blocked('INVALID_POLICY_SNAPSHOT');
  seen.add(b.id.toLowerCase());
 }
 if(d.mode==='REQUIRED'&&seen.size===0)return blocked('INVALID_POLICY_SNAPSHOT');
 return {status:'EXPLICIT',version:d.version,input:{organizationId,employeeId,employee:d.employee,policy:{organization_id:organizationId,employee_id:employeeId,mode:d.mode,authorized_branch_ids:[...seen]},branches:d.branches}};
}
