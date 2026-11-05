import LocalizedContent from '../../../components/localization/server';
import {readWorkspacePages} from '../../../../lib/workspace-pages';
import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {suiteModulesEnabled} from '../../../../lib/suite/modules-server';
export default async function CompanyModules({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string;reason?:string}>}){
 const {organizationId:org}=await params,ctx=await companyContext(org);if(!ctx)notFound();
 const internal=await isPlatformInternalOrganization(org);
 if(!suiteModulesEnabled()&&!internal)notFound();const p=await searchParams,db=ctx.supabase;
 const [licenses,seats,catalog,members]=await Promise.all([db.from('organization_addons').select('addon_key,status,seat_limit,valid_until').eq('organization_id',org),readWorkspacePages<{addon_key:string;user_id:string}>((a,b)=>db.from('organization_addon_seats').select('addon_key,user_id').eq('organization_id',org).order('addon_key').order('user_id').range(a,b)),db.from('addons').select('key,label,entry_path'),ctx.manager?readWorkspacePages<{user_id:string;display_name:string}>((a,b)=>db.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('active',true).order('user_id').range(a,b)):Promise.resolve({data:[],error:null})]);
 if([licenses,seats,catalog,members].some(r=>r.error))return <LocalizedContent><main className="wrap"><h1>Licencias empresariales</h1><p role="alert">No pudimos consultar las licencias. Intenta de nuevo.</p></main></LocalizedContent>;
 return <LocalizedContent><main className="wrap"><Link href="/my-modules">Mis módulos</Link><h1>Licencias de {ctx.company.name}</h1>
 {internal&&<section className="card">
  <h2>Garciloga · Acceso completo interno</h2>
  <p>Sin compras, renovación ni cupos comerciales. Tu organización puede utilizar los módulos publicados y operativos, conservando los roles y permisos de cada empleado.</p>
  <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
   <Link className="btn" href={'/asistencia?empresa='+org}>Time Tracking empresarial</Link>
   <Link className="btn secondary" href={'/business/operations/'+org}>Suite operativa</Link>
   <Link className="btn secondary" href={'/business/intelligence/'+org}>Inteligencia empresarial</Link>
   <Link className="btn secondary" href="/desempeno">Desempeño</Link>
   <Link className="btn secondary" href="/admin/crm">Harkat</Link>
   <Link className="btn secondary" href={'/teams/'+org+'/settings'}>Equipos y permisos</Link>
  </div>
 </section>}
 {p.result&&<p role={p.result==='saved'?'status':'alert'}>{p.result==='saved'?'Asignación guardada.':p.reason==='SEAT_LIMIT_REACHED'?'Se alcanzó el límite de licencias. Libera una asignación antes de continuar.':'No se pudo guardar. Revisa vigencia, capacidad y permisos.'}</p>}
 {licenses.data?.map(l=>{const item=catalog.data?.find(c=>c.key===l.addon_key),assigned=seats.data?.filter(s=>s.addon_key===l.addon_key)??[],own=assigned.some(s=>s.user_id===ctx.user.id),active=l.status==='active'&&Date.parse(l.valid_until)>Date.now();return <section className="card" key={l.addon_key}><h2>{item?.label??l.addon_key}</h2><p>{active?'Licencia activa':'Licencia sin acceso vigente'} · Hasta {new Date(l.valid_until).toLocaleDateString('es-MX')} · {l.seat_limit} licencias contratadas o concedidas.</p>{own&&active&&item?.entry_path&&<Link className="btn" href={item.entry_path}>Abrir módulo</Link>}
 {ctx.manager?<><p>{assigned.length} asignadas.</p><ul>{assigned.map(s=><li key={s.user_id}>{members.data?.find(m=>m.user_id===s.user_id)?.display_name??'Miembro'}<form action="/api/suite/modules" method="post"><input type="hidden" name="action" value="seat"/><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="addon_key" value={l.addon_key}/><input type="hidden" name="user_id" value={s.user_id}/><input type="hidden" name="operation" value="remove"/><button className="btn secondary">Liberar licencia</button></form></li>)}</ul>{active&&<form action="/api/suite/modules" method="post"><input type="hidden" name="action" value="seat"/><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="addon_key" value={l.addon_key}/><input type="hidden" name="operation" value="assign"/><label>Asignar a integrante<select name="user_id" required>{members.data?.filter(m=>!assigned.some(s=>s.user_id===m.user_id)).map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label><button className="btn" disabled={assigned.length>=l.seat_limit}>Asignar licencia</button></form>}</>:<p>{own?'Tienes una licencia asignada.':'Solicita una licencia a la persona responsable de tu empresa.'}</p>}</section>;})}{!licenses.data?.length&&!internal&&<p>Esta empresa no tiene complementos registrados aquí. Su contrato y plan actuales se conservan.</p>}</main></LocalizedContent>;
}
