import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {assessNaraInput} from '../../../../lib/nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../../../../lib/nara/site-question-scope.mjs';
import {getBrain} from '../../../../lib/nara/brain.ts';
import {supabaseMemoryStore} from '../../../../lib/nara/memory-store.ts';
import {issueFeedbackReceipt} from '../../../../lib/nara/feedback-receipt';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'
}});

/**
 * Logged-in, read-only, evidence-based public Garciloga content search.
 * No LLM API, internet search, tenant tables, employee records, actions or external providers.
 *
 * The route only talks to Nara's brain interface (lib/nara/brain.ts): entender → responder → aprender.
 * Unanswered or low-confidence questions are remembered ONLY after redaction, with no user id or tenant
 * (see lib/nara/question-memory.mjs). With GARCILOGA_NARA_SITE_BRAIN_ENABLED≠'1' the route is hidden (404).
 */
export async function POST(req:Request){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')
    return respond({error:'NOT_FOUND'},404);
  if(!trustedWorkspaceMutation(req))return respond({error:'FORBIDDEN'},403);
  const session=await createServerSupabase();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return respond({error:'UNAUTHORIZED'},401);
  const limit=await consumeRateLimit('nara-native-brain:'+user.id,30,600);
  if(!limit.allowed)return respond({error:'RATE_LIMITED'},429);
  let body:unknown;
  try{body=await boundedJson(req,1500);}catch{return respond({error:'INVALID_BODY'},400);}
  const question=(body as {question?:unknown})?.question;
  const assessment=assessNaraInput(question);
  if(!assessment.allowed)return respond({error:'INVALID_OR_SENSITIVE_QUESTION',
    warning:assessment.warning||'Escribe una pregunta sobre Garciloga.'},400);
  if(!publicOnlyQuestionSafe(question))
    return respond({error:'PUBLIC_KNOWLEDGE_ONLY',
      warning:'Nara Conocimiento solo consulta información pública de Garciloga; no contraseñas, cuentas, empleados ni datos privados.'},400);
  const brain=getBrain();
  const understanding=brain.entender(question as string);
  try{
    const db=createAdminSupabase();
    const store=supabaseMemoryStore(db);
    // Greetings, «¿quién eres?», «¿qué sabes?» and «¿qué no sabes?» never search the site index.
    if(understanding.intencion!=='consulta'){
      const own=understanding.intencion.startsWith('autoconocimiento')?await store.readSelfKnowledge():null;
      const reply=brain.responder({entendimiento:understanding,paginas:[],conocimiento:own??undefined});
      return respond({...reply,provenance:'nara_own_profile_and_index',learningType:'rules_over_own_index_not_pretrained_model'});
    }
    // Question terms plus their approved synonyms, so a page that only uses the published wording is still a candidate.
    const tokens=understanding.terminos;
    if(!tokens.length)return respond({error:'QUESTION_TOO_GENERIC'},400);
    const {data,error:queryError}=await db.rpc('nara_site_search',{p_terms:tokens,p_limit:40});
    if(queryError||!Array.isArray(data))return respond({error:'KNOWLEDGE_UNAVAILABLE'},503);
    const pages=data.map(p=>({url:p.source_url,title:p.source_title,text:p.source_text}));
    const verified=new Map<string,string|null>();
    for(const item of data){
      if(typeof item.source_url==='string'){
        verified.set(item.source_url,
          typeof item.source_checked_at==='string'?item.source_checked_at:null);
      }
    }
    const answer=brain.responder({entendimiento:understanding,paginas:pages});
    // Learn from gaps: redacted text + day + counter only; never blocks or changes the answer.
    const reason=answer.status==='insufficient_evidence'?'sin_respuesta':answer.confidence?.level==='low'?'baja_confianza':null;
    if(reason){
      const effect=brain.aprender({tipo:reason,pregunta:question as string});
      if(effect.aceptado&&effect.guardar?.kind==='pregunta')
        await store.saveQuestion(effect.guardar.texto,effect.guardar.motivo);
    }
    return respond({...answer,
      feedbackReceipt:issueFeedbackReceipt(answer.sources[0]?.url??null,user.id),
      sources:answer.sources.map(source=>({
        ...source,lastVerifiedAt:verified.get(source.url)??null
      })),
      ...(answer.segments?{segments:answer.segments.map(segment=>({
        ...segment,lastVerifiedAt:verified.get(segment.url)??null
      }))}:{}),
      indexedCandidates:data.length,provenance:'public_garciloga_website_only',
      learningType:'website_document_index_not_pretrained_model'});
  }catch{return respond({error:'KNOWLEDGE_UNAVAILABLE'},503);}
}
