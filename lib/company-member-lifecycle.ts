import {isUuid} from './workspace-sandbox.ts';
export type CompanyMemberLifecycle={organizationId:string;targetId:string;action:'offboard'|'reactivate';reason:string;managerId:string|null};
/** Server and UI share one text-only, bounded, unambiguous input contract. */
export function parseCompanyMemberLifecycle(form:FormData):CompanyMemberLifecycle|null{
 const allowed=new Set(['organization_id','user_id','action','reason','manager_id']);const seen=new Set<string>();
 for(const [key,value] of form.entries()){
  if(!allowed.has(key)||seen.has(key)||typeof value!=='string')return null;
  seen.add(key);
 }
 const org=form.get('organization_id'),target=form.get('user_id'),action=form.get('action'),reason=form.get('reason'),manager=form.get('manager_id');
 if(!isUuid(org)||!isUuid(target)||(action!=='offboard'&&action!=='reactivate')||typeof reason!=='string')return null;
 const cleanReason=reason.trim();
 if(cleanReason.length<3||cleanReason.length>500||/[\u0000-\u001f\u007f]/.test(cleanReason))return null;
 if(manager!==null&&manager!==''&&(!isUuid(manager)||manager===target))return null;
 return {organizationId:org,targetId:target,action,reason:cleanReason,managerId:typeof manager==='string'&&manager!==''?manager:null};
}
export function companyMemberLifecycleError(message:string):{status:number;code:string}{
 if(['FORBIDDEN','OWNER_ONLY'].includes(message))return {status:403,code:'FORBIDDEN'};
 if(['UNKNOWN_MEMBER','ORGANIZATION_UNAVAILABLE'].includes(message))return {status:404,code:'MEMBER_UNAVAILABLE'};
 if(['MEMBER_STATE_CONFLICT','LAST_ACTIVE_OWNER','REPLACEMENT_MANAGER_REQUIRED','INVALID_MANAGER','HIERARCHY_CYCLE','NO_ACTIVE_CONTRACT','CONTRACT_SEAT_CAPACITY_EXCEEDED','COMPANY_CONTRACT_INACTIVE','MEMBER_PROFILE_INACTIVE','SEAT_LIMIT','SCHEDULED_DEPARTURE_PENDING','RESERVED_SEAT_RECONCILIATION_REQUIRED','MEMBER_LIFECYCLE_REQUIRED','SELF_CHANGE_FORBIDDEN','SEAT_CAPACITY_EXCEEDED','SEAT_LIMIT_NOT_CONFIGURED'].includes(message))return {status:409,code:message};
 if(message==='INVALID_LIFECYCLE_INPUT')return {status:400,code:'INVALID_INPUT'};
 return {status:503,code:'MEMBER_UPDATE_UNAVAILABLE'};
}
