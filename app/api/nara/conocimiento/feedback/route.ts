import {createServerSupabase} from '../../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedJson} from '../../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {getBrain} from '../../../../../lib/nara/brain.ts';
import {supabaseMemoryStore} from '../../../../../lib/nara/memory-store.ts';
import {derivar} from '../../../../../lib/nara/identity.ts';
import {verifyFeedbackReceipt} from '../../../../../lib/nara/feedback-receipt';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'
}});

/**
 * «Me sirvió / No me sirvió». Stores ONLY the vote and the source that was shown,
 * aggregated per day (nara_source_votes). No question text, no user id, no tenant.
 * Same feature flag, session and CSRF boundary as the question route.
 */
export async function POST(req:Request){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')
    return respond({error:'NOT_FOUND'},404);
  if(!trustedWorkspaceMutation(req))return respond({error:'FORBIDDEN'},403);
  const session=await createServerSupabase();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return respond({error:'UNAUTHORIZED'},401);
  // The limiter key carries the user id only inside the rate-limit table, never in what Nara learns.
  const limit=await consumeRateLimit('nara-native-feedback:'+user.id,60,600);
  if(!limit.allowed)return respond({error:'RATE_LIMITED'},429);
  let body:unknown;
  try{body=await boundedJson(req,1800);}catch{return respond({error:'INVALID_BODY'},400);}
  const input=body as {helpful?:unknown;source?:unknown;receipt?:unknown};
  if(typeof input?.helpful!=='boolean')return respond({error:'INVALID_VOTE'},400);
  if(input.source!==null&&input.source!==undefined&&typeof input.source!=='string')
    return respond({error:'INVALID_SOURCE'},400);
  const effect=getBrain().aprender({tipo:'voto',fuente:(input.source as string|null|undefined)??null,sirvio:input.helpful});
  if(!effect.aceptado||effect.guardar?.kind!=='voto')return respond({error:'INVALID_SOURCE'},400);
  const nonce=verifyFeedbackReceipt(input.receipt,(input.source as string|null|undefined)??null,user.id);
  if(!nonce)return respond({error:'INVALID_OR_EXPIRED_RECEIPT'},400);
  // Atomic database limiter: one vote for this issued answer, across tabs and instances.
  // The receipt expires before this bucket can reset. No identity enters learning tables.
  try{
    const once=await consumeRateLimit('nara-feedback-answer:'+nonce,1,86400);
    if(!once.allowed)return respond({error:'ALREADY_VOTED'},409);
  }catch{return respond({error:'FEEDBACK_UNAVAILABLE'},503);}
  let stored=false;
  try{stored=await supabaseMemoryStore(createAdminSupabase()).saveVote(effect.guardar.fuente,effect.guardar.sirvio);}
  catch{stored=false;}
  return respond({ok:true,stored,
    ...(input.helpful?{}:{handoff:derivar('no_me_sirvio')})});
}
