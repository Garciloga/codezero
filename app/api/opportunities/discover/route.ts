import {createAdminSupabase} from '../../../../lib/admin';
import {workspaceUser} from '../../../../lib/workspace-server';
import {trustedWorkspaceMutation,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {hasOpportunitiesAccess,opportunitiesEnabled} from '../../../../lib/opportunities-server';
import {discoveryQuery} from '../../../../lib/opportunity-discovery';
import {discoverVacancies} from '../../../../lib/opportunity-discovery-server';
import {cleanRecord} from '../../../../lib/opportunities';

const reply=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(req:Request){
  if(!workspaceEnabled()||!opportunitiesEnabled())return reply({error:'No disponible'},404);
  if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return reply({error:'Origen no permitido'},403);
  const session=await workspaceUser();if(!session)return reply({error:'Inicia sesión con una cuenta activa'},401);
  if(!await hasOpportunitiesAccess(session))return reply({error:'Mis oportunidades es un módulo premium'},402);
  const text=await req.text();if(text.length>16000)return reply({error:'Solicitud demasiado grande'},413);
  let body:Record<string,unknown>;try{body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}catch{return reply({error:'Solicitud inválida'},400);}
  if(body.action!=='search'&&body.action!=='import')return reply({error:'Acción inválida'},400);
  let query;try{query=discoveryQuery(body);}catch{return reply({error:'Escribe un puesto y revisa los filtros'},400);}
  const ids=body.ids;
  if(body.action==='import'&&(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>typeof id!=='string'||id.length>500)))return reply({error:'Selecciona entre 1 y 20 vacantes'},400);
  try{
    const result=await discoverVacancies(query);
    if(body.action==='search')return reply(result);
    const selected=new Set(ids as string[]);
    const jobs=result.jobs.filter(job=>selected.has(job.id));
    if(jobs.length!==selected.size)return reply({error:'Los resultados cambiaron. Busca de nuevo antes de importar.'},409);
    // Re-read provider data server-side: the client cannot forge vacancy fields or another owner.
    const items=jobs.map(job=>({key:job.id,data:cleanRecord('vacancy',{company:job.company,title:job.title,location:job.location,url:job.url,source:job.source,publishedOn:job.publishedOn,salary:job.salary,note:job.note,category:query.query.slice(0,80),status:'pending'}).data}));
    const {data,error}=await createAdminSupabase().rpc('import_opportunity_vacancies',{p_user_id:session.user.id,p_items:items});
    if(error){if(error.message?.includes('RECORD_LIMIT'))return reply({error:'Llegaste al límite de registros. Libera espacio antes de importar.'},409);return reply({error:'No se pudo guardar la selección. Inténtalo nuevamente.'},503);}
    return reply(data??{records:[],skipped:0});
  }catch(e){return reply({error:e instanceof Error&&e.message==='PROVIDER_BUSY'?'La fuente está ocupada. Inténtalo en unos minutos.':'No pudimos consultar las vacantes. Inténtalo de nuevo o usa las bolsas de empleo.'},503);}
}
