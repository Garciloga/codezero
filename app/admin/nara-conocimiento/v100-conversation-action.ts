'use server';
import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../lib/admin';
import {consumeRateLimit} from '../../../lib/rate-limit';
import {getBrain} from '../../../lib/nara/brain';
import {approvedSiteLearningStorage} from '../../../lib/nara/site-storage-guard.mjs';
import {analyzeOwnerQuestion} from '../../../lib/nara/experimental-v100/conversation-core';
import {safeQuestion,questionKey,freshPublicPages,withTopic,verifiedSource,currentMemory} from '../../../lib/nara/experimental-v100/conversation-policy.mjs';
import {siteUrl} from '../../../lib/nara/site-brain.mjs';
type Topic={source_url:string;expires_at:string;question_key:string|null};
type Result={answer:string;status:string;sources:{url:string;title:string}[];alternatives:{url:string;title:string}[];diagnostic:ReturnType<typeof analyzeOwnerQuestion>;remembered:boolean;usedContext:boolean;correctionApplied:boolean;memoryAvailable:boolean;learningSaved:boolean};
export type ConversationResponse={ok:true;result:Result}|{ok:false;message:string};
const disabled=()=>process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1'||process.env.GARCILOGA_NARA_V100_CONVERSATION_ENABLED!=='1';
async function authorized(){
 if(disabled())throw Error('DISABLED');
 const supabase=await createServerSupabase();
 const {data:{user},error}=await supabase.auth.getUser();
 if(error||!user)throw Error('UNAUTHORIZED');
 await requireOwner(user.id);
 const rate=await consumeRateLimit('nara-v100-conversation:'+user.id,20,600);
 if(!rate.allowed)throw Error('RATE_LIMIT');
 return user.id;
}
const memoryAllowed=()=>process.env.GARCILOGA_NARA_V100_MEMORY_ENABLED==='1'&&approvedSiteLearningStorage();
const table='nara_v100_owner_context';
export async function clearV100Context():Promise<{ok:boolean}>{
 try{const owner=await authorized();if(!memoryAllowed())return {ok:false};const db=createAdminSupabase();const {error}=await db.from(table).delete().eq('owner_id',owner);return {ok:!error};}catch{return {ok:false};}
}
export async function converseV100(input:unknown):Promise<ConversationResponse>{
 try{
 const owner=await authorized();
 if(!input||typeof input!=='object'||Array.isArray(input))throw Error('INVALID');
 const p=input as {question?:unknown;remember?:unknown;useContext?:unknown;approveSource?:unknown};
 if(!safeQuestion(p.question)||typeof p.remember!=='boolean'||typeof p.useContext!=='boolean'||(p.approveSource!==undefined&&(typeof p.approveSource!=='string'||siteUrl(p.approveSource)!==p.approveSource)))throw Error('INVALID');
 const db=createAdminSupabase(),brain=getBrain();const question=p.question.trim();
 let memoryAvailable=memoryAllowed(),remembered=false,usedContext=false,correctionApplied=false,learningSaved=false;
 const getRow=async(kind:string):Promise<Topic|null>=>{
  const {data,error}=await db.from(table).select('source_url,expires_at,question_key').eq('owner_id',owner).eq('kind',kind).maybeSingle();
  if(error){memoryAvailable=false;return null;}return currentMemory(data)?data as Topic:null;
 };
 const saveRow=async(kind:string,url:string,key:string|null)=>{
  if(!memoryAvailable||siteUrl(url)!==url)return false;
  const {error}=await db.from(table).upsert({owner_id:owner,kind,source_url:url,question_key:key,expires_at:new Date(Date.now()+30*86400000).toISOString()},{onConflict:'owner_id,kind'});
  return !error;
 };
 let effective=question;
 if(memoryAvailable){
  const {error}=await db.from(table).delete().eq('owner_id',owner).lte('expires_at',new Date().toISOString());
  if(error)memoryAvailable=false;
 }
 if(memoryAvailable&&p.useContext){
  const topic=await getRow('topic');
  if(topic){
   const {data,error}=await db.from('nara_site_pages').select('url,title,page_text,last_checked_at').eq('url',topic.source_url).maybeSingle();
   if(!error&&data){
    const page=freshPublicPages([{source_url:data.url,source_title:data.title,source_text:data.page_text,source_checked_at:data.last_checked_at}])[0];
    if(page){effective=withTopic(question,page);usedContext=effective!==question;}
   }
  }
 }
 const diagnostic=analyzeOwnerQuestion(effective,owner);
 const understanding=brain.entender(effective);
 const key=questionKey(effective);
 const blocked=diagnostic.abstained||diagnostic.contradictions>0;
 let pages:ReturnType<typeof freshPublicPages>=[];
 if(!blocked&&understanding.intencion==='consulta'&&understanding.terminos.length){
  const {data,error}=await db.rpc('nara_site_search',{p_terms:understanding.terminos,p_limit:40});
  if(error||!Array.isArray(data))throw Error('KNOWLEDGE_UNAVAILABLE');
  pages=freshPublicPages(data);
 }
 if(p.approveSource!==undefined){
  if(blocked||!memoryAvailable||!verifiedSource(pages,p.approveSource))throw Error('CORRECTION_NOT_VERIFIED');
  const correction=brain.responder({entendimiento:understanding,paginas:pages.filter(x=>x.url===p.approveSource)});
  if(correction.status!=='grounded_excerpt'||!correction.sources.some(x=>x.url===p.approveSource))throw Error('CORRECTION_NO_EVIDENCE');
  learningSaved=await saveRow('correction',p.approveSource,key);
  if(!learningSaved)throw Error('CORRECTION_NOT_SAVED');
 }
 let reply=brain.responder({entendimiento:understanding,paginas:blocked?[]:pages});
 if(memoryAvailable&&!blocked&&understanding.intencion==='consulta'){
  const correction=await getRow('correction');
  if(correction?.question_key===key&&verifiedSource(pages,correction.source_url)){
   const approved=brain.responder({entendimiento:understanding,paginas:pages.filter(x=>x.url===correction.source_url)});
   if(approved.status==='grounded_excerpt'&&approved.sources.some(x=>x.url===correction.source_url)){reply=approved;correctionApplied=true;}
  }
 }
 const sources=blocked?[]:reply.sources.filter(x=>verifiedSource(pages,x.url)).map(x=>({url:x.url,title:x.title}));
 const supported=reply.status==='grounded_excerpt'&&(sources.length>0||understanding.intencion==='saludo'||understanding.intencion==='identidad');
 const status=!blocked&&supported?'grounded_excerpt':'insufficient_evidence';
 const answer=status==='grounded_excerpt'?reply.answer:diagnostic.contradictions>0?'Detecté una contradicción. No puedo proporcionar una conclusión verificada.':'No tengo evidencia pública verificada suficiente para responder con el núcleo experimental.';
 if(memoryAvailable&&p.remember&&status==='grounded_excerpt'&&sources[0])remembered=await saveRow('topic',sources[0].url,null);
 const alternatives=blocked?[]:pages.filter((x,i,a)=>a.findIndex(y=>y.url===x.url)===i).filter(x=>brain.responder({entendimiento:understanding,paginas:[x]}).sources.some(y=>y.url===x.url)).slice(0,5).map(x=>({url:x.url,title:x.title}));
 return {ok:true,result:{answer,status,sources:status==='grounded_excerpt'?sources:[],alternatives,diagnostic,remembered,usedContext,correctionApplied,memoryAvailable,learningSaved}};
 }catch{return {ok:false,message:'Consulta no disponible, bloqueada o sin autorización. No se realizaron acciones operativas.'};}
}
