import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {csvResponse} from '../../../../../../lib/crm-csv';

export const runtime='nodejs';
export const dynamic='force-dynamic';
type Contact={full_name:string|null;email:string|null;phone:string|null};
type Account={id:string;name:string;source:string;stage:string;next_step:string|null;crm_contacts:Contact[]};
const BATCH=200,MAX=10000;

/** Full owner-only export, including archived identities but never activating outreach. */
export async function GET(req:Request){
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const quota=await consumeRateLimit('harkat-prospects-export:'+staff.user.id,10,3600);
 if(!quota.allowed)return new Response(null,{status:429});
 const archivo=new URL(req.url).searchParams.get('archivo')??'activas';
 if(!['activas','archivadas','todas'].includes(archivo))return new Response(null,{status:400});
 try{
  const admin=createAdminSupabase();
  const archived=new Set<string>();
  for(let offset=0;offset<MAX;offset+=BATCH){
   const r=await admin.from('crm_outbound_account_archives').select('account_id').order('account_id').range(offset,offset+BATCH-1);
   if(r.error)throw Error('ARCHIVE_READ_UNAVAILABLE');
   for(const x of r.data??[])archived.add(x.account_id as string);
   if((r.data??[]).length<BATCH)break;
   if(offset+BATCH===MAX)throw Error('ARCHIVE_EXPORT_LIMIT');
  }
  const rows:unknown[][]=[['ID cuenta','Empresa','Etapa comercial','Origen','Archivado','Contacto','Correo','Teléfono','Próximo paso']];
  for(let offset=0;offset<MAX;offset+=BATCH){
   const r=await admin.from('crm_accounts')
    .select('id,name,source,stage,next_step,crm_contacts(full_name,email,phone)')
    .order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+BATCH-1);
   if(r.error)throw Error('ACCOUNTS_READ_UNAVAILABLE');
   const batch=(r.data??[]) as Account[];
   for(const a of batch){
    const isArchived=archived.has(a.id);
    if(archivo==='activas'&&isArchived||archivo==='archivadas'&&!isArchived)continue;
    const contacts=a.crm_contacts?.length?a.crm_contacts:[{full_name:null,email:null,phone:null}];
    for(const c of contacts)rows.push([a.id,a.name,a.stage,a.source,isArchived?'Sí':'No',c.full_name,c.email,c.phone,a.next_step]);
   }
   if(batch.length<BATCH)break;
   if(offset+BATCH===MAX)throw Error('ACCOUNT_EXPORT_LIMIT');
  }
  return csvResponse(rows,'garciloga_harkat_prospectos_'+archivo+'.csv');
 }catch{return new Response('No se pudo exportar la cartera completa.',{status:503});}
}
