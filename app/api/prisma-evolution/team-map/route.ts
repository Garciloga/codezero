import {readSharedSeasonMap,sharedSeasonList,individualTeamMapEnabled} from '../../../../lib/prisma-evolution/narrative/team-sharing-server';
import {workspaceUser} from '../../../../lib/workspace-server';
import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export const dynamic='force-dynamic';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ID=/^[A-Za-z0-9_-]{1,100}$/;
export async function GET(req:Request){
 if(!individualTeamMapEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams,keys=['organizationId','memberId','attemptId'];
 if([...q.keys()].some(k=>!keys.includes(k)||q.getAll(k).length!==1)||
    !UUID.test(q.get('organizationId')??'')||!UUID.test(q.get('memberId')??'')||
    (q.has('attemptId')&&!ID.test(q.get('attemptId')??'')))
    return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const s=await workspaceUser();
  if(!s)return privateJson({error:'UNAUTHENTICATED'},401);
  if(!(await consumeRateLimit('prisma-shared-map:'+s.user.id,30,600)).allowed)
   return privateJson({error:'RATE_LIMITED'},429);
  const org=q.get('organizationId')!,member=q.get('memberId')!;
  return privateJson(q.has('attemptId')?
    await readSharedSeasonMap(org,member,q.get('attemptId')!):
    {attempts:await sharedSeasonList(org,member)});
 }catch(error){
  const code=error instanceof Error?error.message:'';
  return privateJson({error:code==='UNAUTHENTICATED'?code:code==='NOT_FOUND'?'NOT_FOUND':'TEAM_MAP_UNAVAILABLE'},
   code==='UNAUTHENTICATED'?401:code==='NOT_FOUND'?404:503);
 }
}
