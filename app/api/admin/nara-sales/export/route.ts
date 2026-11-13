import {createAdminSupabase} from '../../../../../lib/admin';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {csvResponse} from '../../../../../lib/crm-csv';
import {readBoundedOffsetRows} from '../../../../../lib/bounded-offset-rows';

export const runtime='nodejs';
export const dynamic='force-dynamic';
type Contact={id:string;full_name:string|null;email:string|null;phone:string|null};
type Account={id:string;name:string;stage:string;source:string;next_step:string|null;crm_contacts:Contact[]};
type Note={id:string;account_id:string;metadata:Record<string,unknown>};
const BATCH=100,MAX_ACCOUNTS=10000;
/** Entire owner-only Harkat outbound contact export, never enrolling or messaging contacts. */
export async function GET(req:Request){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const rate=await consumeRateLimit('admin-nara-sales-export:'+staff.user.id,10,3600);
 if(!rate.allowed)return new Response(null,{status:429});
 try{
  const admin=createAdminSupabase();
  const view=new URL(req.url).searchParams.get('vista')??'todas';
  if(!['todas','activas','archivadas'].includes(view))return new Response(null,{status:400});
  const archived=new Map<string,string>();
  const archiveResult=await readBoundedOffsetRows<{account_id:string;archived_at:string}>(async(from,to,first)=>{
   const res=await admin.from('crm_outbound_account_archives').select('account_id,archived_at',first?{count:'exact'}:undefined)
    .order('account_id').range(from,to);
   if(first&&typeof res.count==='number'&&res.count>=MAX_ACCOUNTS)throw Error('ARCHIVE_LIMIT');
   return res;
  },{maximum:MAX_ACCOUNTS,pageSize:BATCH,key:a=>a.account_id,errorCode:'ARCHIVE_UNAVAILABLE',retainRows:false,
   onPage:items=>{for(const item of items)archived.set(item.account_id,item.archived_at);}});
  if(archiveResult.truncated)throw Error('ARCHIVE_LIMIT');
  const rows:unknown[][]=[['ID cuenta','Empresa','Etapa','Archivada','Fecha de archivo','ID contacto','Nombre','Correo profesional','Teléfono','Departamento publicado','URL de fuente','Próximo paso','Advertencia']];
  const accountResult=await readBoundedOffsetRows<Account>(async(from,to,first)=>{
   const res=await admin.from('crm_accounts').select('id,name,stage,source,next_step,crm_contacts(id,full_name,email,phone)',first?{count:'exact'}:undefined)
    .eq('source','outbound').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to);
   if(first&&typeof res.count==='number'&&res.count>=MAX_ACCOUNTS)throw Error('ACCOUNT_LIMIT');
   return res;
  },{maximum:MAX_ACCOUNTS,pageSize:BATCH,key:a=>a.id,errorCode:'ACCOUNTS_UNAVAILABLE',retainRows:false,onPage:async accounts=>{
   const ids=accounts.map(a=>a.id);
   const sourceByEmail=new Map<string,{department:string|null;url:string|null}>();
   if(ids.length){
    const contactKeys=new Set(accounts.flatMap(a=>(a.crm_contacts??[]).map(c=>a.id+'|'+(c.email??'').toLowerCase())));
    // Aggregate only references that can appear in this CSV batch. Never emit
    // a response until every required page has passed validation.
    const evidence=await readBoundedOffsetRows<Note>(async(offset,to,first)=>{
     const n=await admin.from('crm_activities').select('id,account_id,metadata',first?{count:'exact'}:undefined)
      .in('account_id',ids).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,to);
     if(first&&typeof n.count==='number'&&n.count>=10000)throw Error('EVIDENCE_LIMIT');
     return n;
    },{maximum:10000,pageSize:500,key:note=>note.id,errorCode:'EVIDENCE_UNAVAILABLE',retainRows:false,onPage:notes=>{
     for(const note of notes){
      const m=note.metadata??{},email=m.contact_email??m.email;
      if(typeof email!=='string')continue;
      const k=note.account_id+'|'+email.trim().toLowerCase();
      if(contactKeys.has(k)&&!sourceByEmail.has(k))sourceByEmail.set(k,{department:typeof m.department==='string'?m.department:null,
       url:typeof m.source_url==='string'&&m.source_url.startsWith('https://')?m.source_url:null});
     }
    }});
    if(evidence.truncated)throw Error('EVIDENCE_LIMIT');
   }
   for(const a of accounts){
    const archivedAt=archived.get(a.id)??null;
    if((view==='activas'&&archivedAt)||(view==='archivadas'&&!archivedAt))continue;
    if(!a.crm_contacts?.length)rows.push([a.id,a.name,a.stage,archivedAt?'Sí':'No',archivedAt,null,null,null,null,null,null,a.next_step,'Sin contactos registrados']);
    for(const c of a.crm_contacts??[]){
     const evidence=sourceByEmail.get(a.id+'|'+(c.email??'').toLowerCase());
     rows.push([a.id,a.name,a.stage,archivedAt?'Sí':'No',archivedAt,c.id,c.full_name,c.email,c.phone,
      evidence?.department??null,evidence?.url??null,a.next_step,'Contacto no verificado para envíos']);
    }
   }
  }});
  if(accountResult.truncated)throw Error('ACCOUNT_LIMIT');
  return csvResponse(rows,'garciloga_nara_sales_contactos_'+view+'.csv');
 }catch{return new Response('No se pudo exportar la cartera completa.',{status:503});}
}
