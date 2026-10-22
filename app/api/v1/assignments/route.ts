import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
import {apiEnabled,bearerKey,envelope,hashApiKey,requestId} from '../../../../lib/expansion/api-contract.mjs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
const PAGE=200;

/** 5.4 · GET /api/v1/assignments — read-only, scoped to the key's organization, cursor-paginated and audited. */
export async function GET(req:Request){
 if(!apiEnabled())return new Response(null,{status:404});
 const key=bearerKey(req.headers.get('authorization'));
 if(!key)return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 const admin=createAdminSupabase(),id=requestId(req.headers.get('x-request-id'));
 const auth=await admin.rpc('authenticate_api_key',{p_hash:hashApiKey(key)});
 const row=(auth.data??[])[0] as {key_id:string;organization_id:string;scopes:string[]}|undefined;
 if(auth.error||!row)return Response.json({error:'UNAUTHORIZED'},{status:401,headers});
 const log=(status:number)=>admin.from('organization_api_requests').insert({key_id:row.key_id,organization_id:row.organization_id,endpoint:'GET /v1/assignments',status,request_id:id});
 if(!row.scopes.includes('assignments.read')){await log(403);return Response.json({error:'INSUFFICIENT_SCOPE'},{status:403,headers});}
 const rate=await consumeRateLimit('api-key:'+row.key_id,120,60);if(!rate.allowed){await log(429);return Response.json({error:'RATE_LIMITED'},{status:429,headers:{...headers,'Retry-After':'60'}});}
 const cursor=new URL(req.url).searchParams.get('cursor')??'';
 const [after]=cursor?[Buffer.from(cursor,'base64url').toString('utf8')]:[''];
 if(cursor&&!/^[0-9a-f-]{36}\|[a-z_]+:\d+$/.test(after)){await log(400);return Response.json({error:'INVALID_CURSOR'},{status:400,headers});}
 let q=admin.from('learning_assignments').select('user_id,activity_key,title,due_at,created_at').eq('organization_id',row.organization_id).order('user_id').order('activity_key').limit(PAGE+1);
 if(after){const [u,k]=after.split('|');q=q.or(`user_id.gt.${u},and(user_id.eq.${u},activity_key.gt.${k})`);}
 const a=await q;if(a.error){await log(503);return Response.json({error:'UNAVAILABLE'},{status:503,headers});}
 const page=(a.data??[]).slice(0,PAGE),more=(a.data??[]).length>PAGE;
 const ids=[...new Set(page.map(r=>r.user_id))];
 const [m,e]=ids.length?await Promise.all([
  admin.from('organization_memberships').select('user_id,display_name').eq('organization_id',row.organization_id).in('user_id',ids),
  admin.from('learning_evidence').select('user_id,activity_key,completed').eq('organization_id',row.organization_id).in('user_id',ids),
 ]):[{data:[],error:null},{data:[],error:null}];
 if(m.error||e.error){await log(503);return Response.json({error:'UNAVAILABLE'},{status:503,headers});}
 const names=new Map((m.data??[]).map(x=>[x.user_id,x.display_name])),done=new Set((e.data??[]).filter(x=>x.completed).map(x=>x.user_id+'|'+x.activity_key));
 const data=page.map(r=>({person_id:r.user_id,person_name:names.get(r.user_id)??null,activity_key:r.activity_key,title:r.title,due_at:r.due_at,assigned_at:r.created_at,completed:done.has(r.user_id+'|'+r.activity_key)}));
 const last=page.at(-1);
 await log(200);
 return Response.json(envelope(data,{requestId:id,nextCursor:more&&last?Buffer.from(last.user_id+'|'+last.activity_key).toString('base64url'):null}),{headers});
}
