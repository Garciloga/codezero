import 'server-only';
import {randomUUID} from 'node:crypto';
import {notFound} from 'next/navigation';
import {companyContext} from '../company-server';
import {createAdminSupabase} from '../admin';
import {isUuid} from '../workspace-sandbox';
import {sniffDocument,safeName} from '../finance-documents';
import {localeContext} from '../localization/server';
import {buildBusinessContext,isLeadRole,isAdminRole,type BusinessContextV1} from './contracts.mjs';

export const OPS_BUCKET='business-ops';
const ALLOWED_MIME=new Set(['application/pdf','image/png','image/jpeg','image/webp']);
export type ResourceType='handoff'|'task'|'article'|'onboarding';
export const RESOURCE_TABLE:Record<ResourceType,string>={handoff:'business_ops_handoffs',task:'business_ops_tasks',article:'business_ops_articles',onboarding:'business_ops_onboardings'};

/**
 * Resuelve el contexto autorizado en servidor. El organizationId de la URL sólo selecciona;
 * la autoridad proviene de la membresía activa verificada con la sesión (RLS).
 */
export async function opsContext(organizationId:string,product:'operations'|'intelligence'='operations'){
 if(!isUuid(organizationId))return null;
 const company=await companyContext(organizationId);
 if(!company)return null;
 if(process.env.VERCEL_ENV==='production'){
  const globalFlag=product==='operations'?process.env.GARCILOGA_BUSINESS_OPERATIONS_ENABLED:process.env.GARCILOGA_BUSINESS_INTELLIGENCE_ENABLED;
  if(globalFlag!=='1')return null;
  const {data:entitlement,error}=await company.supabase.from('business_module_entitlements').select('operations_enabled,intelligence_enabled').eq('organization_id',company.company.id).maybeSingle();
  if(error||!entitlement||(product==='operations'?!entitlement.operations_enabled:!entitlement.intelligence_enabled))return null;
 }
 const {locale}=await localeContext();
 const ctx:BusinessContextV1=buildBusinessContext({organizationId:company.company.id,actorId:company.user.id,role:company.membership.role,locale,correlationId:randomUUID()});
 return {ctx,supabase:company.supabase,companyName:company.company.name as string,lead:isLeadRole(company.membership.role),admin:isAdminRole(company.membership.role)};
}
export type OpsContext=NonNullable<Awaited<ReturnType<typeof opsContext>>>;
export async function requireOps(organizationId:string,product:'operations'|'intelligence'='operations'){const c=await opsContext(organizationId,product);if(!c)notFound();return c;}

export type Member={user_id:string;display_name:string;role:string;position_key:string|null};
export async function directory(c:OpsContext):Promise<Member[]>{
 const {data,error}=await c.supabase.rpc('business_ops_directory',{p_org:c.ctx.organizationId});
 if(error)throw Error('DIRECTORY_UNAVAILABLE');
 return (data??[]) as Member[];
}
export function nameOf(members:Member[],id:string|null|undefined){return members.find(m=>m.user_id===id)?.display_name??(id?'—':'Sin asignar');}

/** Verifica con RLS del usuario que el recurso existe y es visible en su organización. */
export async function visibleResource(c:OpsContext,type:ResourceType,id:string){
 if(!isUuid(id))return null;
 const {data,error}=await c.supabase.from(RESOURCE_TABLE[type]).select('id,organization_id').eq('id',id).eq('organization_id',c.ctx.organizationId).maybeSingle();
 return error||!data?null:data;
}

/** Guarda un archivo tras validar tipo por firma binaria. Devuelve la ruta y el nombre seguro. */
export async function storeOpsFile(c:OpsContext,type:ResourceType|'onboarding_task',resourceId:string,file:File){
 if(!(file instanceof File)||file.size===0||file.size>5*1024*1024)throw Error('INVALID_FILE');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const kind=sniffDocument(bytes);
 if(!kind||!ALLOWED_MIME.has(kind.mime))throw Error('UNSUPPORTED_FILE');
 const path=`${c.ctx.organizationId}/${type}/${resourceId}/${randomUUID()}`;
 const admin=createAdminSupabase();
 const up=await admin.storage.from(OPS_BUCKET).upload(path,bytes,{contentType:kind.mime,upsert:false,cacheControl:'0'});
 if(up.error)throw Error('UPLOAD_FAILED');
 return {path,name:safeName(file.name)};
}
export async function removeOpsFile(path:string){await createAdminSupabase().storage.from(OPS_BUCKET).remove([path]);}
export async function signedOpsUrl(path:string,downloadName:string){
 const s=await createAdminSupabase().storage.from(OPS_BUCKET).createSignedUrl(path,60,{download:downloadName});
 return s.error?null:s.data.signedUrl;
}

/** Errores de BD → códigos estables para la interfaz. */
const KNOWN=['INVALID_TRANSITION','FORBIDDEN','LOCKED','NOT_A_MEMBER','REASON_REQUIRED','CHECKLIST_PENDING','DEPENDENCY_PENDING','DEPENDENCY_CYCLE','INVALID_DEPENDENCY','SUBTASKS_PENDING','APPROVAL_REQUIRED','APPROVER_FORBIDDEN','APPROVAL_NOT_REQUIRED','EDITORIAL_REVIEW_REQUIRED','INVALID_RELATION','EVIDENCE_REQUIRED','TASKS_PENDING','NOT_FOUND','INVALID_REASON','IMMUTABLE_FIELD'];
export function errorCode(error:unknown){
 const msg=error&&typeof error==='object'&&'message' in error?String((error as {message:unknown}).message):String(error);
 const hit=KNOWN.find(k=>msg.includes(k));if(hit)return hit;
 if(/row-level security|permission denied/i.test(msg))return 'FORBIDDEN';
 if(/duplicate key|unique/i.test(msg))return 'DUPLICATE';
 if(/check constraint|violates|invalid input/i.test(msg))return 'INVALID_INPUT';
 return 'UNAVAILABLE';
}
