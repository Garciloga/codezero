import 'server-only';
import {createAdminSupabase} from '../admin';
import {requireMetaConfig,openMetaToken} from './meta-oauth-server';
import {inspectMetaPages} from './meta-pages.mjs';

/** Fixed-host requests only. Never trust a caller-provided endpoint or return a Page token. */
async function graphRead(config:NonNullable<ReturnType<typeof requireMetaConfig>>,token:string,
 endpoint:'me/accounts'|'me/permissions',params:Record<string,string>):Promise<unknown>{
 const url=new URL('https://graph.facebook.com/'+config.apiVersion+'/'+endpoint);
 for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
 const response=await fetch(url,{
  method:'GET',cache:'no-store',redirect:'error',
  headers:{Authorization:'Bearer '+token,Accept:'application/json'},
  signal:AbortSignal.timeout(10000)
 });
 if(!response.ok)throw Error('META_GRAPH_UNAVAILABLE');
 const text=await response.text();
 if(text.length>131072)throw Error('META_GRAPH_RESPONSE_TOO_LARGE');
 try{return JSON.parse(text);}catch{throw Error('META_GRAPH_BAD_JSON');}
}

/** Server-exclusive result includes Page tokens, never return it through a Next response. */
export async function getVerifiedMetaCatalog(actorId:string,requestUrl:string){
 const config=requireMetaConfig(requestUrl);
 if(!config)throw Error('META_NOT_CONFIGURED');
 const db=createAdminSupabase();
 const {data,error}=await db.from('nara_social_connections')
  .select('status,token_ciphertext,token_iv,token_tag,token_expires_at')
  .eq('actor_user_id',actorId).eq('provider','meta').maybeSingle();
 if(error)throw Error('META_STORAGE_UNAVAILABLE');
 if(!data||!['pending_page_selection','pending_publish_review'].includes(data.status))
  throw Error('META_CONNECTION_UNAVAILABLE');
 if(data.token_expires_at===null||!Number.isFinite(Date.parse(data.token_expires_at))||
   Date.parse(data.token_expires_at)<=Date.now()+120000)
  throw Error('META_TOKEN_EXPIRED_OR_UNVERIFIED');
 const token=openMetaToken(data,actorId,config);
 const [permissions,accounts]=await Promise.all([
  graphRead(config,token,'me/permissions',{limit:'50'}),
  graphRead(config,token,'me/accounts',{fields:'id,name,tasks,instagram_business_account,access_token',limit:'50'}),
 ]);
 const catalog=inspectMetaPages(accounts,permissions);
 return {catalog,config};
}
