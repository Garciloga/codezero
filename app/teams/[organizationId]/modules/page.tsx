import LocalizedContent from '../../../components/localization/server';
import {readWorkspacePages} from '../../../../lib/workspace-pages';
import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {notFound} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {suiteModulesEnabled} from '../../../../lib/suite/modules-server';
import {buttonClass} from '../../../ui/button';
import '../company-console.css';
export default async function CompanyModules({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{result?:string;reason?:string}>}){
 const {organizationId:org}=await params,ctx=await companyContext(org);if(!ctx)notFound();
 const internal=await isPlatformInternalOrganization(org);
 // The founder's internal company must never depend on the optional add-ons
 // catalog flag or on its RLS-backed license rows to render this hub.
 if(internal){
  if(!ctx.manager)notFound();
  return <LocalizedContent><main className="wrap company-console">
   <Link href={'/teams/'+org}>Volver a mi organización</Link>
   <p><Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org+'/capabilities'}>Catálogo de capacidades por suite</Link> · <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org+'/mi-plan'}>Mi plan</Link></p>
   <header className="editorial-hero">
    <header className="gx-heading"><p className="gx-eyebrow">Garciloga · Enterprise interno · Sin cargo</p><h1>Módulos de mi organización</h1></header>
    <p>Tu organización tiene permisos empresariales internos y no requiere comprar licencias. El uso de cada área continúa sujeto a sus permisos operativos y disponibilidad real; no se muestran cargos de Stripe.</p>
   </header>
   <section className="card">
    <h2>Control de asistencia y tiempo</h2>
    <p>Abre el registro de jornada para fichar entrada, descansos y salida. Como responsable también puedes consultar los registros del equipo. Las reglas, turnos y festivos se administran desde Ajustes.</p>
    <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
     <Link className={buttonClass({})} href={'/asistencia?empresa='+encodeURIComponent(org)}>Clock In · Time Tracking</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/asistencia/equipo?empresa='+encodeURIComponent(org)}>Time Tracking de mi equipo</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/time-off?empresa='+encodeURIComponent(org)}>Time Off · Vacaciones y ausencias</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/time-off/configuracion?empresa='+encodeURIComponent(org)}>Configurar políticas de Time Off</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/ajustes?empresa='+encodeURIComponent(org)+'#asistencia'}>Configurar en Ajustes</Link>
    </div>
    <p className="muted" style={{marginTop:12}}>Tu historial de solicitudes de ausencia del antiguo plan Free permanece disponible como consulta. Las solicitudes nuevas se gestionarán mediante las funciones empresariales que estén implementadas y configuradas, sin simular políticas ni nómina.</p>
    <p><Link href={'/organizations/free/'+org+'/work'}>Consultar historial Free de Time Off y jornadas</Link></p>
   </section>
   <section className="card">
    <h2>Personas y desarrollo</h2>
    <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
     <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org}>Panel de mi empresa</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org+'/organization'}>Organigrama</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org+'/academy'}>Academia empresarial</Link>
     <Link className={buttonClass({variant:'secondary'})} href="/desempeno">Desempeño y evaluaciones</Link>
    </div>
   </section>
   <section className="card">
    <h2>Operación y análisis</h2>
    <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
     <Link className={buttonClass({variant:'secondary'})} href={'/business/operations/'+org}>Operaciones 360</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/business/intelligence/'+org}>Inteligencia empresarial</Link>
     <Link className={buttonClass({variant:'secondary'})} href="/admin/crm">Harkat · CRM comercial</Link>
     <Link className={buttonClass({variant:'secondary'})} href={'/ajustes?empresa='+encodeURIComponent(org)+'#empresa'}>Configurar empresa y permisos en Ajustes</Link>
    </div>
   </section>
   <section className="card">
    <h2>Plan y licencias internas</h2>
    <p>Empresa interna Enterprise: sin tarjeta, sin compras de módulos ni restricción comercial de cinco empleados. Los módulos que todavía estén en desarrollo no se consideran terminados o certificados por aparecer en este centro.</p>
    <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org+'/ampliar'}>Ver mi acceso Enterprise interno</Link>
   </section>
  </main></LocalizedContent>;
 }
 if(!suiteModulesEnabled())notFound();const p=await searchParams,db=ctx.supabase;
 const [licenses,seats,catalog,members]=await Promise.all([db.from('organization_addons').select('addon_key,status,seat_limit,valid_until').eq('organization_id',org),readWorkspacePages<{addon_key:string;user_id:string}>((a,b)=>db.from('organization_addon_seats').select('addon_key,user_id').eq('organization_id',org).order('addon_key').order('user_id').range(a,b)),db.from('addons').select('key,label,entry_path'),ctx.manager?readWorkspacePages<{user_id:string;display_name:string}>((a,b)=>db.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('active',true).order('user_id').range(a,b)):Promise.resolve({data:[],error:null})]);
 if([licenses,seats,catalog,members].some(r=>r.error))return <LocalizedContent><main className="wrap company-console"><header className="gx-heading"><h1>Licencias empresariales</h1></header><p role="alert">No pudimos consultar las licencias. Intenta de nuevo.</p></main></LocalizedContent>;
 return <LocalizedContent><main className="wrap company-console"><nav aria-label="Secciones empresariales" className="public-actions"><Link href="/my-modules">Mis módulos</Link><Link href={'/teams/'+org+'/capabilities'}>Capacidades por suite</Link>{ctx.manager&&<Link href={'/teams/'+org+'/mi-plan'}>Mi plan</Link>}</nav><header className="gx-heading"><p className="gx-eyebrow">EMPRESA · LICENCIAS</p><h1>Licencias de {ctx.company.name}</h1></header>
 {p.result&&<p role={p.result==='saved'?'status':'alert'}>{p.result==='saved'?'Asignación guardada.':p.reason==='SEAT_LIMIT_REACHED'?'Se alcanzó el límite de licencias. Libera una asignación antes de continuar.':'No se pudo guardar. Revisa vigencia, capacidad y permisos.'}</p>}
 {licenses.data?.map(l=>{const item=catalog.data?.find(c=>c.key===l.addon_key),assigned=seats.data?.filter(s=>s.addon_key===l.addon_key)??[],own=assigned.some(s=>s.user_id===ctx.user.id),active=l.status==='active'&&Date.parse(l.valid_until)>Date.now();return <section className="card" key={l.addon_key}><h2>{item?.label??l.addon_key}</h2><p>{active?'Licencia activa':'Licencia sin acceso vigente'} · Hasta {new Date(l.valid_until).toLocaleDateString('es-MX')} · {l.seat_limit} licencias contratadas o concedidas.</p>{own&&active&&item?.entry_path&&<Link className={buttonClass({})} href={item.entry_path}>Abrir módulo</Link>}
 {ctx.manager?<><p>{assigned.length} asignadas.</p><ul>{assigned.map(s=><li key={s.user_id}>{members.data?.find(m=>m.user_id===s.user_id)?.display_name??'Miembro'}<form action="/api/suite/modules" method="post"><input type="hidden" name="action" value="seat"/><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="addon_key" value={l.addon_key}/><input type="hidden" name="user_id" value={s.user_id}/><input type="hidden" name="operation" value="remove"/><button className={buttonClass({variant:'secondary'})}>Liberar licencia</button></form></li>)}</ul>{active&&<form action="/api/suite/modules" method="post"><input type="hidden" name="action" value="seat"/><input type="hidden" name="request_id" value={randomUUID()}/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="addon_key" value={l.addon_key}/><input type="hidden" name="operation" value="assign"/><label>Asignar a integrante<select name="user_id" required>{members.data?.filter(m=>!assigned.some(s=>s.user_id===m.user_id)).map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></label><button className={buttonClass({})} disabled={assigned.length>=l.seat_limit}>Asignar licencia</button></form>}</>:<p>{own?'Tienes una licencia asignada.':'Solicita una licencia a la persona responsable de tu empresa.'}</p>}</section>;})}{!licenses.data?.length&&!internal&&<section className="card"><h2>Todavía no hay complementos contratados</h2><p>Esta empresa no tiene complementos registrados aquí. Su contrato y plan actuales se conservan.</p><div className="public-actions">{ctx.manager&&<Link className={buttonClass({})} href={'/teams/'+org+'/ampliar'}>Ver opciones para ampliar</Link>}<Link className={buttonClass({variant:'secondary'})} href={'/teams/'+org+'/capabilities'}>Capacidades por suite</Link></div></section>}</main></LocalizedContent>;
}
