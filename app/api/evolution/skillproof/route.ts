import 'server-only';
import {createServerSupabase} from '../../../../lib/supabase-server';
import {trustedWorkspaceMutation, isUuid} from '../../../../lib/workspace-sandbox';
import {evolutionFeatureEnabled} from '../../../../lib/roadmap-foundations/evolution-feature-policy';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {boundedJson} from '../../../../lib/bounded-json';
import {openPendingSkillProof, decideSkillProof} from '../../../../lib/future-modules/skillproof-application';
import {supabaseSkillProofRepository} from '../../../../lib/future-modules/skillproof-supabase-repository';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const respond=(body:Record<string,unknown>,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const enabled=()=>evolutionFeatureEnabled('F1');

/** Sandbox-only, strictly off by default; SQL must be installed and verified
 * in a disposable test database before feature activation is considered. */
export async function POST(req:Request){
  if(!enabled())return respond({error:'NOT_FOUND'},404);
  if(!trustedWorkspaceMutation(req))return respond({error:'FORBIDDEN'},403);
  const session=await createServerSupabase();
  const {data:{user},error:authError}=await session.auth.getUser();
  if(authError||!user)return respond({error:'UNAUTHORIZED'},401);
  const limit=await consumeRateLimit('evolution-skillproof:'+user.id,12,300);
  if(!limit.allowed)return respond({error:'RATE_LIMITED'},429);
  let body:Record<string,unknown>;
  try{
    const json=await boundedJson(req,16384);
    if(!json||typeof json!=='object'||Array.isArray(json))return respond({error:'INVALID_REQUEST'},400);
    body=json as Record<string,unknown>;
  }catch{return respond({error:'INVALID_REQUEST'},400);}
  const org=body.organizationId,proof=body.proofId;
  if(!isUuid(org)||!isUuid(proof))return respond({error:'INVALID_REQUEST'},400);
  // No trusted identity, actor role, timestamps or audit status from request JSON.
  const principal={userId:user.id,authenticated:true as const};
  const store=supabaseSkillProofRepository(session);
  const now=new Date().toISOString();
  if(body.action==='open'){
    if(typeof body.competencyId!=='string'||!Array.isArray(body.evidenceIds)||
       body.evidenceIds.length<2||body.evidenceIds.length>50||
       body.evidenceIds.some(id=>!isUuid(id)))return respond({error:'INVALID_REQUEST'},400);
    const result=await openPendingSkillProof(store,principal,{
      organizationId:org,proofId:proof,subjectUserId:user.id,
      competencyId:body.competencyId,evidenceIds:body.evidenceIds as string[],now,
    });
    if(!result.ok)return respond({error:result.reason},result.reason==='CONFLICT'?409:
      result.reason==='UNAVAILABLE'?503:result.reason==='FORBIDDEN'?403:400);
    return respond({proofId:result.value.proofId,status:result.value.status,
      revision:result.value.revision},201);
  }
  if(body.action==='decide'){
    if(!isUuid(body.actionId)||!['approve','reject','revoke'].includes(String(body.kind))||
       !Number.isSafeInteger(body.expectedRevision)||typeof body.reasonCode!=='string'||
       body.reasonCode.length>120)return respond({error:'INVALID_REQUEST'},400);
    const result=await decideSkillProof(store,principal,{
      organizationId:org,proofId:proof,actionId:body.actionId,
      kind:body.kind as 'approve'|'reject'|'revoke',
      expectedRevision:body.expectedRevision as number,reasonCode:body.reasonCode,now,
    });
    if(!result.ok)return respond({error:result.reason},result.reason==='CONFLICT'?409:
      result.reason==='UNAVAILABLE'?503:result.reason==='NOT_FOUND'?404:
      result.reason==='FORBIDDEN'?403:400);
    return respond({proofId:result.value.proofId,status:result.value.status,
      revision:result.value.revision},200);
  }
  return respond({error:'INVALID_ACTION'},400);
}
