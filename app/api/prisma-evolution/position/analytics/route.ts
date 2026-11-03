import {positionTreesEnabled,readOrganizationPositionAnalytics,readTeamPositionProgress} from '../../../../../lib/prisma-evolution/position-server';
import {privateJson} from '../../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
export const dynamic='force-dynamic';
const STATUS:Record<string,number>={NOT_FOUND:404,UNAUTHENTICATED:401,FORBIDDEN:403};
export async function GET(req:Request){
 if(!positionTreesEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams,org=q.get('org')??'',level=q.get('level'),groupBy=q.get('groupBy')??'position';
 if([...q.keys()].some(k=>!['org','level','groupBy'].includes(k))||!['team','organization'].includes(level??'')||!['position','team','period'].includes(groupBy)
   ||(level==='team'&&q.has('groupBy')))return privateJson({error:'INVALID_REQUEST'},400);
 if(!(await consumeRateLimit('prisma-position-analytics:'+org,30,600)).allowed)return privateJson({error:'RATE_LIMITED'},429);
 try{
  return privateJson(level==='team'?await readTeamPositionProgress(org):await readOrganizationPositionAnalytics(org,groupBy as 'position'|'team'|'period'));
 }catch(error){const m=error instanceof Error?error.message:'';
  // Out-of-scope and unauthorized look identical to avoid org enumeration.
  const status=STATUS[m]??500;return privateJson({error:status===403?'NOT_FOUND':status===500?'ANALYTICS_UNAVAILABLE':m},status===403?404:status);}
}
