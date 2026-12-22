import {createServerSupabase} from '../../../../lib/supabase-server';
import {trustedWorkspaceMutation,isUuid} from '../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export const dynamic='force-dynamic';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'cache-control':'private, no-store'}});
const validScope=(s:unknown):s is string=>s==='personal'||isUuid(String(s??''));
// Only internal app paths are stored; the client re-filters against the items it is allowed to show.
const validHref=(h:unknown):h is string=>typeof h==='string'&&h.length<=200&&h.startsWith('/')&&!h.startsWith('//');
export async function GET(req:Request){
 const scope=new URL(req.url).searchParams.get('scope');
 if(!validScope(scope))return json({error:'INVALID_REQUEST'},400);
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return json({error:'UNAUTHENTICATED'},401);
 const {data,error}=await supabase.from('user_mobile_favorites').select('hrefs,updated_at').eq('user_id',user.id).eq('scope',scope).maybeSingle();
 if(error)return json({error:'UNAVAILABLE'},503);
 return json({hrefs:data?.hrefs??null,updatedAt:data?.updated_at??null});
}
export async function PUT(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return json({error:'FORBIDDEN_ORIGIN'},403);
 let body:{scope?:unknown;hrefs?:unknown};
 try{body=await req.json();}catch{return json({error:'INVALID_REQUEST'},400);}
 if(!validScope(body.scope)||!Array.isArray(body.hrefs)||body.hrefs.length>4||!body.hrefs.every(validHref))return json({error:'INVALID_REQUEST'},400);
 const supabase=await createServerSupabase();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)return json({error:'UNAUTHENTICATED'},401);
 if(!(await consumeRateLimit('mobile-favorites:'+user.id,30,600)).allowed)return json({error:'RATE_LIMITED'},429);
 const hrefs=[...new Set(body.hrefs as string[])];
 const {error}=await supabase.from('user_mobile_favorites').upsert({user_id:user.id,scope:body.scope,hrefs,updated_at:new Date().toISOString()},{onConflict:'user_id,scope'});
 if(error)return json({error:'UNAVAILABLE'},503);
 return json({hrefs});
}
