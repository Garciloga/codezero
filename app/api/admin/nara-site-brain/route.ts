import {createServerSupabase} from '../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../lib/admin';
import {boundedJson} from '../../../../lib/bounded-json';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {crawlSite,discoverSitePages} from '../../../../lib/nara/site-crawler.mjs';
import {normalizeText} from '../../../../lib/nara/site-brain.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
const respond=(data:unknown,status=200)=>Response.json(data,{status,headers:{
  'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow'
}});
async function owner(){
  const session=await createServerSupabase();
  const {data:{user},error}=await session.auth.getUser();
  if(error||!user)return null;
  try{await requireOwner(user.id);return user.id;}catch{return null;}
}

/** Owner-only coverage dashboard. Service-role data never reaches other users. */
export async function GET(){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')return respond({error:'NOT_FOUND'},404);
  const actor=await owner();
  if(!actor)return respond({error:'FORBIDDEN'},403);
  const db=createAdminSupabase();
  const {count,error}=await db.from('nara_site_pages').select('url',{count:'exact',head:true});
  if(error)return respond({error:'STORAGE_NOT_READY'},503);
  return respond({source:'https://garciloga.com',storedPages:count??0,
    privatePagesIndexed:false,externalModelUsed:false,autoSyncEnabled:false,
    note:'Coverage is limited to publicly rendered Garciloga pages; run batched sync to refresh.'});
}

/**
 * Owner-initiated bounded sync. Controlled list is the public sitemap,
 * NOT a user-supplied URL. Never reads authenticated pages or cookies.
 */
export async function POST(req:Request){
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')return respond({error:'NOT_FOUND'},404);
  if(!trustedWorkspaceMutation(req))return respond({error:'FORBIDDEN'},403);
  const actor=await owner();
  if(!actor)return respond({error:'FORBIDDEN'},403);
  const limit=await consumeRateLimit('nara-native-site-sync:'+actor,12,600);
  if(!limit.allowed)return respond({error:'RATE_LIMITED'},429);
  let body:unknown;
  try{body=await boundedJson(req,800);}catch{return respond({error:'INVALID_BODY'},400);}
  const request=body as {offset?:unknown;batch?:unknown};
  const offset=typeof request?.offset==='number'?request.offset:request?.offset===undefined?0:-1;
  const batch=typeof request?.batch==='number'?request.batch:request?.batch===undefined?5:-1;
  if(!Number.isSafeInteger(offset)||offset<0||offset>5000||
    !Number.isSafeInteger(batch)||batch<1||batch>8)
    return respond({error:'INVALID_BATCH'},400);

  let discovered:string[];
  try{discovered=await discoverSitePages({strict:true});}
  catch{return respond({error:'SITEMAP_UNAVAILABLE',complete:false},503);}
  const selected=discovered.slice(offset,offset+batch);
  if(!selected.length)return respond({source:'https://garciloga.com',
    discovered:discovered.length,indexed:0,failures:0,nextOffset:null,complete:true});
  const scan=await crawlSite({seedUrls:selected,maxPages:selected.length,followLinks:false,timeoutMs:8000});
  const db=createAdminSupabase();
  const ids=scan.pages.map(p=>p.url);
  let existingRows:{url:string;content_sha256:string;first_seen_at:string;last_changed_at:string}[]=[];
  if(ids.length){
    const existing=await db.from('nara_site_pages')
      .select('url,content_sha256,first_seen_at,last_changed_at').in('url',ids);
    if(existing.error||!Array.isArray(existing.data))return respond({error:'STORAGE_NOT_READY'},503);
    existingRows=existing.data;
  }
  const previous=new Map(existingRows.map(p=>[p.url,p]));
  const now=new Date().toISOString();
  const upserts=scan.pages.map(p=>{
    const old=previous.get(p.url);
    return {
      url:p.url,title:p.title,page_text:p.text,
      search_text:normalizeText(p.title+' '+p.text),content_sha256:p.hash,
      first_seen_at:old?.first_seen_at??now,
      last_changed_at:old?.content_sha256===p.hash?(old.last_changed_at??now):now,
      last_checked_at:now
    };
  });
  if(upserts.length){
    const write=await db.from('nara_site_pages').upsert(upserts,{onConflict:'url'});
    if(write.error)return respond({error:'STORAGE_WRITE_FAILED'},503);
  }
  const nextOffset=offset+selected.length;
  return respond({
    discovered:discovered.length,visited:scan.scanned,indexed:scan.indexed,
    failures:scan.failures.length,failedUrls:scan.failures.map(f=>f.url),
    nextOffset:nextOffset<discovered.length?nextOffset:null,
    complete:nextOffset>=discovered.length&&scan.failures.length===0,
    source:'https://garciloga.com',privatePagesIndexed:false,externalModelUsed:false,
    sideEffects:'public_knowledge_index_only'
  },scan.failures.length?207:200);
}
