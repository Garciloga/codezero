import {createAdminSupabase} from '../../../../../lib/admin';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {tokenHash} from '../../../../../lib/passport-connect';
import {SCIM_LIST,SCIM_USER,applyScimPatch,integrationsEnabled,parseScimUser,scimError,scimFilter,scimUser,type Identity} from '../../../../../lib/integrations-core';
import {isUuid} from '../../../../../lib/workspace-sandbox';
export const dynamic='force-dynamic';
const H={'Content-Type':'application/scim+json','Cache-Control':'no-store'};
const COLS='id,user_name,external_id,display_name,active,created_at,updated_at';
const SQL_ERRORS:Record<string,[number,string|undefined]>={SEAT_LIMIT:[409,undefined],NO_ACTIVE_CONTRACT:[409,undefined],ALREADY_MEMBER:[409,'uniqueness'],INVITATION_EXISTS:[409,'uniqueness'],INVALID_INPUT:[400,'invalidValue'],FORBIDDEN:[403,undefined],OWNER:[409,undefined]};

/** RV-3 · SCIM 2.0 (RFC 7643/7644) para Okta, Microsoft Entra ID, Google Workspace y JumpCloud. Solo recurso User. */
async function handle(req:Request,{params}:{params:Promise<{path:string[]}>}){
 if(!integrationsEnabled())return new Response(null,{status:404});
 const token=/^Bearer\s+(scim_[a-z0-9]{6}_[a-f0-9]{64})$/.exec(req.headers.get('authorization')??'')?.[1];
 if(!token)return scimError(401,'Token SCIM requerido.');
 const admin=createAdminSupabase();
 const auth=await admin.rpc('authenticate_scim_token',{p_hash:tokenHash(token)});const row=(auth.data??[])[0] as {organization_id:string;actor_id:string}|undefined;
 if(auth.error||!row)return scimError(401,'Token SCIM inválido o revocado.');
 const rate=await consumeRateLimit('scim:'+row.organization_id,300,60);if(!rate.allowed)return scimError(429,'Demasiadas solicitudes.');
 const org=row.organization_id,base=new URL('/api/scim/v2',process.env.NEXT_PUBLIC_APP_URL??req.url).toString();
 const [resource,id,...rest]=(await params).path;if(rest.length)return scimError(404,'Recurso no encontrado.');
 const json=(data:unknown,status=200)=>Response.json(data,{status,headers:H});
 const fail=(e:{message?:string})=>{const k=Object.keys(SQL_ERRORS).find(x=>e.message?.includes(x));const [s,t]=k?SQL_ERRORS[k]:[500,undefined];return scimError(s,k??'No se pudo guardar.',t);};
 const one=async(identity:string)=>{const r=await admin.from('scim_identities').select(COLS).eq('organization_id',org).eq('id',identity).maybeSingle();return r.data as Identity|null;};
 const upsert=async(u:{userName:string;externalId:string|null;displayName:string|null;active:boolean})=>admin.rpc('scim_upsert_identity',{p_org:org,p_actor:row.actor_id,p_user_name:u.userName,p_external:u.externalId,p_display:u.displayName,p_active:u.active,p_source:'scim'});

 if(resource==='ServiceProviderConfig'&&!id)return json({schemas:['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'],patch:{supported:true},bulk:{supported:false,maxOperations:0,maxPayloadSize:0},filter:{supported:true,maxResults:200},changePassword:{supported:false},sort:{supported:false},etag:{supported:false},
  authenticationSchemes:[{type:'oauthbearertoken',name:'OAuth Bearer Token',description:'Token SCIM de la organización',primary:true}]});
 if(resource==='ResourceTypes'&&!id)return json({schemas:[SCIM_LIST],totalResults:1,Resources:[{schemas:['urn:ietf:params:scim:schemas:core:2.0:ResourceType'],id:'User',name:'User',endpoint:'/Users',schema:SCIM_USER}]});
 if(resource==='Schemas'&&!id)return json({schemas:[SCIM_LIST],totalResults:1,Resources:[{id:SCIM_USER,name:'User',attributes:['userName','externalId','displayName','emails','active'].map(name=>({name,type:name==='active'?'boolean':name==='emails'?'complex':'string',multiValued:name==='emails',required:name==='userName',mutability:'readWrite',returned:'default',uniqueness:name==='userName'?'server':'none'}))}]});
 if(resource==='Groups')return scimError(501,'Los grupos no están soportados; usa equipos dentro de Garciloga.');
 if(resource!=='Users')return scimError(404,'Recurso no encontrado.');

 if(!id){
  if(req.method==='GET'){
   const url=new URL(req.url),filter=scimFilter(url.searchParams.get('filter'));if(filter===undefined)return scimError(400,'Filtro no soportado.','invalidFilter');
   const start=Math.max(1,Number(url.searchParams.get('startIndex')??1)||1),count=Math.min(200,Math.max(0,Number(url.searchParams.get('count')??100)||0));
   let q=admin.from('scim_identities').select(COLS,{count:'exact'}).eq('organization_id',org).order('created_at').range(start-1,start-2+Math.max(count,1));
   if(filter)q=q.eq(filter.field,filter.value);
   const r=await q;if(r.error)return scimError(500,'No disponible.');
   const list=count?(r.data??[]) as Identity[]:[];
   return json({schemas:[SCIM_LIST],totalResults:r.count??0,startIndex:start,itemsPerPage:list.length,Resources:list.map(i=>scimUser(i,base))});
  }
  if(req.method==='POST'){
   const u=parseScimUser(await req.json().catch(()=>null));if(!u)return scimError(400,'userName o email inválido.','invalidValue');
   const exists=await admin.from('scim_identities').select('id').eq('organization_id',org).eq('user_name',u.userName).maybeSingle();
   if(exists.data)return scimError(409,'El usuario ya existe.','uniqueness');
   const r=await upsert(u);if(r.error)return fail(r.error);
   const created=await one(r.data as string);return created?json(scimUser(created,base),201):scimError(500,'No disponible.');
  }
  return scimError(405,'Método no permitido.');
 }
 if(!isUuid(id))return scimError(404,'Usuario no encontrado.');
 const cur=await one(id);if(!cur)return scimError(404,'Usuario no encontrado.');
 if(req.method==='GET')return json(scimUser(cur,base));
 if(req.method==='DELETE'){const r=await upsert({userName:cur.user_name,externalId:null,displayName:null,active:false});return r.error?fail(r.error):new Response(null,{status:204});}
 const next=req.method==='PUT'?parseScimUser(await req.json().catch(()=>null)):req.method==='PATCH'?applyScimPatch({userName:cur.user_name,externalId:cur.external_id,displayName:cur.display_name,active:cur.active},await req.json().catch(()=>null)):undefined;
 if(next===undefined)return scimError(405,'Método no permitido.');
 if(!next)return scimError(400,'Operación inválida.','invalidSyntax');
 if(next.userName!==cur.user_name)return scimError(400,'userName no se puede cambiar; crea un usuario nuevo.','mutability');
 const r=await upsert(next);if(r.error)return fail(r.error);
 const updated=await one(id);return updated?json(scimUser(updated,base)):scimError(500,'No disponible.');
}
export {handle as GET,handle as POST,handle as PUT,handle as PATCH,handle as DELETE};
