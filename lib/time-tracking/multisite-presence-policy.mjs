/** Pure, deny-by-default authorization for an explicit employee presence policy.
 * The caller must construct all employee, policy and branch records from a trusted
 * tenant-scoped server snapshot, never from the request. Not an authentication guard.
 * VERIFY_GPS_QR authorizes an attempt only; the existing Presence Shield verifier
 * still must validate GPS, precision, geofence and QR, and handle offline review.
 * A policy is mandatory to call this function; legacy-policy resolution belongs
 * in the integration layer. This module neither changes data nor marks attendance.
 */
export function resolveMultisitePresence(input) {
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const same=(a,b)=>uuid(a)&&uuid(b)&&a.toLowerCase()===b.toLowerCase();
 const deny=reason=>({decision:'BLOCKED',branchId:null,reason});
 if(!input||!uuid(input.organizationId)||!uuid(input.employeeId)||!Array.isArray(input.branches))return deny('INVALID_CONTEXT');
 const {organizationId,employeeId,employee,policy,branches,requestedBranchId}=input;
 if(!employee||!same(employee.organization_id,organizationId)||!same(employee.id,employeeId)||employee.active!==true)return deny('EMPLOYEE_INACTIVE');
 if(!policy||!same(policy.organization_id,organizationId)||!same(policy.employee_id,employeeId)||!['REQUIRED','NOT_REQUIRED'].includes(policy.mode)||!Array.isArray(policy.authorized_branch_ids))return deny('PRESENCE_POLICY_UNAVAILABLE');
 const map=new Map();
 for(const branch of branches){if(!branch||!uuid(branch.id)||!same(branch.organization_id,organizationId)||typeof branch.active!=='boolean'||typeof branch.presence_enabled!=='boolean'||map.has(branch.id.toLowerCase()))return deny('INVALID_BRANCH_CONTEXT');map.set(branch.id.toLowerCase(),branch);}
 const authorized=new Set();
 for(const branchId of policy.authorized_branch_ids){if(!uuid(branchId)||!map.has(branchId.toLowerCase()))return deny('INVALID_AUTHORIZED_BRANCH');authorized.add(branchId.toLowerCase());}
 const requested=requestedBranchId===undefined||requestedBranchId===null?null:requestedBranchId;
 if(requested!==null&&!uuid(requested))return deny('INVALID_BRANCH');
 if(policy.mode==='REQUIRED'&&requested===null)return deny('AUTHORIZED_BRANCH_REQUIRED');
 if(requested===null)return {decision:'NOT_REQUIRED',branchId:null,reason:'EMPLOYEE_POLICY_NOT_REQUIRED'};
 const branchId=requested.toLowerCase(),branch=map.get(branchId);
 if(!branch?.active||!authorized.has(branchId))return deny('BRANCH_NOT_AUTHORIZED');
 if(policy.mode==='NOT_REQUIRED')return {decision:'NOT_REQUIRED',branchId,reason:'EMPLOYEE_POLICY_NOT_REQUIRED'};
 if(!branch.presence_enabled)return deny('BRANCH_PRESENCE_NOT_CONFIGURED');
 return {decision:'VERIFY_GPS_QR',branchId,reason:'AUTHORIZED_BRANCH'};
}
