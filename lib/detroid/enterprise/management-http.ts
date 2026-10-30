import {privateJson} from '../http.ts';
export function managementFailure(error:unknown){
 const code=error instanceof Error?error.message:'';
 if(['FORBIDDEN','NOT_FOUND','TEMPLATE_UNAVAILABLE'].includes(code))return privateJson({error:'NOT_FOUND'},404);
 if(/^(INVALID_|UNASSIGNED_)/.test(code))return privateJson({error:'INVALID_REQUEST'},400);
 if(['REVISION_CONFLICT','IDEMPOTENCY_CONFLICT','IMMUTABLE_EDITORIAL_VERSION','INVALID_EDITORIAL_TRANSITION','IMMUTABLE_COMPANY_VERSION','INVALID_COMPANY_TRANSITION','SEPARATION_OF_DUTIES','HUMAN_APPROVAL_REQUIRED','SCENARIO_NOT_PUBLISHED','TEAM_ATTEMPT_INCOMPLETE','TEAM_EVALUATION_UNAVAILABLE','FORK_REQUIRED','COHORT_SEALED'].includes(code))return privateJson({error:code},409);
 return privateJson({error:'OPERATION_STATUS_UNKNOWN'},503);
}
export function decodeManagementRead(q:URLSearchParams){
 const keys=['kind','organizationId','teamId','resourceId','version','participantId'];
 if([...q.keys()].some(k=>!keys.includes(k)||q.getAll(k).length!==1))return null;
 const kind=q.get('kind')??'context',organizationId=q.get('organizationId')??undefined,teamId=q.get('teamId')??undefined,
  resourceId=q.get('resourceId')??undefined,version=Number(q.get('version')??1),participantId=q.get('participantId')??undefined;
 const uuid=(v:string)=>/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
 if(!['context','company','scenario','template','team','evaluation','collaboration'].includes(kind)||organizationId!==undefined&&!uuid(organizationId)||teamId!==undefined&&!uuid(teamId)||participantId!==undefined&&!uuid(participantId)||
  !Number.isSafeInteger(version)||version<1||version>100||resourceId!==undefined&&(!/^[A-Za-z0-9_-]{1,100}$/.test(resourceId)||['__proto__','constructor','prototype'].includes(resourceId)))return null;
 if(kind==='context'){if(resourceId||participantId||q.has('version')||teamId&&!organizationId)return null;}
 else if(!organizationId||!resourceId||(['team','evaluation','collaboration'].includes(kind)&&!teamId)||(kind!=='evaluation'&&participantId)||kind==='company'&&teamId)return null;
 return {kind,organizationId,teamId,resourceId,version,participantId};
}
