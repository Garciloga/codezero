import {corporatePrismaSession,prismaLaboratoryEnabled} from '../../../../lib/detroid/enterprise/runtime-server';
import {privateJson} from '../../../../lib/detroid/http';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export const dynamic='force-dynamic';
export async function GET(req:Request){
 if(!prismaLaboratoryEnabled())return privateJson({error:'NOT_FOUND'},404);
 const q=new URL(req.url).searchParams,org=q.get('organization_id'),month=q.get('month');
 if([...q.keys()].some(k=>!['organization_id','month'].includes(k))||q.getAll('organization_id').length!==1||q.getAll('month').length!==1||
  !org||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(org)||!month||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return privateJson({error:'INVALID_REQUEST'},400);
 try{
  const session=await corporatePrismaSession();if(!session)return privateJson({error:'UNAUTHENTICATED'},401);
  const rate=await consumeRateLimit('prisma-laboratory:'+session.actorId,30,600);
  if(!rate.allowed)return privateJson({error:'RATE_LIMITED'},429);
  return privateJson(await session.analytics.report(session.actorId,org,month));
 }catch(error){
  const code=error instanceof Error?error.message:'';
  return ['NOT_FOUND','FORBIDDEN'].includes(code)?privateJson({error:'NOT_FOUND'},404):privateJson({error:'LABORATORY_UNAVAILABLE'},503);
 }
}
