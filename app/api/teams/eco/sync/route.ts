import {ecoContext,ITEM_COLUMNS} from '../../../../../lib/eco/server';
import {createServerSupabase} from '../../../../../lib/supabase-server';
import {collapseQueue,type QueuedOp} from '../../../../../lib/eco/ecosystem';
import {isUuid,trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../lib/rate-limit';

const json=(b:unknown,status=200)=>Response.json(b,{status,headers:{'cache-control':'private, no-store'}});

/**
 * Offline (módulo 27). GET: paquetes descargados vigentes (contenido + caducidad) y revocaciones para borrar.
 * Web y Android/iOS usan el mismo contrato; el almacenamiento local protegido es responsabilidad de cada cliente.
 */
export async function GET(req:Request){
 const org=new URL(req.url).searchParams.get('organization_id')??'';if(!isUuid(org))return json({error:'BAD_REQUEST'},400);
 const c=await ecoContext(org);if(!c)return json({error:'NOT_FOUND'},404);
 if(!c.modules.find(m=>m.key==='offline')?.enabled)return json({error:'MODULE_DISABLED'},403);
 const g=await c.admin.from('eco_offline_grants').select('item_id,version,expires_at,revoked_at').eq('organization_id',org).eq('user_id',c.user.id).limit(200);
 if(g.error)return json({error:'UNAVAILABLE'},503);
 const now=Date.now(),grants=g.data??[];
 const live=grants.filter(x=>!x.revoked_at&&Date.parse(x.expires_at)>now);
 // Con el cliente de la persona: RLS (eco_can_view) excluye lo que dejó de ver aunque el permiso offline siga vigente.
 const items=live.length?await (await createServerSupabase()).from('eco_items').select(ITEM_COLUMNS).eq('organization_id',org).eq('state','published').in('id',live.map(x=>x.item_id)):{data:[],error:null};
 if(items.error)return json({error:'UNAVAILABLE'},503);
 const packages=(items.data??[]).map(i=>{const r=i as unknown as {id:string;version:number;meeting_url?:string|null};const gr=live.find(x=>x.item_id===r.id)!;
  // Nunca se descarga el enlace de reunión.
  const {meeting_url:_omit,...rest}=r;void _omit;return {...rest,expires_at:gr.expires_at,granted_version:gr.version};});
 const visible=new Set((items.data??[]).map(i=>(i as unknown as {id:string}).id));
 const remove=grants.filter(x=>x.revoked_at||Date.parse(x.expires_at)<=now||!visible.has(x.item_id)).map(x=>x.item_id);
 return json({server_time:new Date().toISOString(),packages,remove});
}

/** POST: aplica la cola offline. Colapsa conflictos y deja que SQL deduplique por op_id. */
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return json({error:'FORBIDDEN'},403);
 const raw=await req.text();if(raw.length>200000)return json({error:'TOO_LARGE'},413);
 let body:{organization_id?:string;ops?:QueuedOp[]};try{body=JSON.parse(raw);}catch{return json({error:'BAD_REQUEST'},400);}
 const org=String(body.organization_id??'');if(!isUuid(org)||!Array.isArray(body.ops))return json({error:'BAD_REQUEST'},400);
 const c=await ecoContext(org);if(!c)return json({error:'NOT_FOUND'},404);
 const rate=await consumeRateLimit('eco-sync:'+c.user.id,60,600);if(!rate.allowed)return json({error:'RATE_LIMITED'},429);
 const ops=collapseQueue(body.ops.slice(0,500).map(o=>({op_id:String(o?.op_id??''),item_id:String(o?.item_id??''),status:o?.status==='completed'?'completed':'in_progress',
  score:typeof o?.score==='number'&&o.score>=0&&o.score<=100?o.score:null,answers:o?.answers&&typeof o.answers==='object'&&!Array.isArray(o.answers)?o.answers:{},recorded_at:String(o?.recorded_at??'')})));
 const results:{op_id:string;item_id:string;result:string}[]=[];
 for(const op of ops){
  const answers=JSON.stringify(op.answers).length<=20000?op.answers:{};
  const {data,error}=await c.admin.rpc('eco_record_progress',{p_org:org,p_actor:c.user.id,p_item:op.item_id,p_status:op.status,p_score:op.score,p_answers:answers,p_source:'offline',p_op:op.op_id});
  results.push({op_id:op.op_id,item_id:op.item_id,result:error?(error.message.match(/[A-Z_]{6,}/)?.[0]??'FAILED'):String(data)});
 }
 return json({applied:results.length,results});
}
