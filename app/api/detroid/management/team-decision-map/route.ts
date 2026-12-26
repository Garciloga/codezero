import {corporateManagementSession,corporateTeamDecisionMapEnabled} from '../../../../../lib/detroid/enterprise/management-server';
import {managementFailure} from '../../../../../lib/detroid/enterprise/management-http';
import {privateJson} from '../../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../../lib/rate-limit';

export const dynamic='force-dynamic';

/**
 * Read-only manager/admin endpoint for a corporate SHARED lab assignment.
 * The authenticated member's own personal attempts stay strictly owner-only.
 * No raw commands or full scenario are ever serialized.
 */
export async function GET(req:Request){
 if(!corporateTeamDecisionMapEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams;
 const keys=['organizationId','teamId','assignmentId','memberId'];
 if([...q.keys()].some(key=>!keys.includes(key)||q.getAll(key).length!==1)||
    keys.some(key=>!q.has(key)))return privateJson({error:'INVALID_REQUEST'},400);
 const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
 const id=/^[A-Za-z0-9_-]{1,100}$/;
 const organizationId=q.get('organizationId')!,teamId=q.get('teamId')!,
   assignmentId=q.get('assignmentId')!,memberId=q.get('memberId')!;
 if(!uuid.test(organizationId)||!uuid.test(teamId)||!uuid.test(memberId)||
    !id.test(assignmentId)||['constructor','__proto__','prototype'].includes(assignmentId))
   return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const session=await corporateManagementSession();
  if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-team-map:'+session.actorId,30,600)).allowed)
    return privateJson({error:'RATE_LIMITED'},429);
  const snapshot=await session.decisionMap(organizationId,teamId,assignmentId,memberId);
  return privateJson(snapshot);
 }catch(error){return managementFailure(error);}
}
