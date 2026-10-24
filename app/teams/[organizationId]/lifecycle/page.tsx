import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {companyMemberLifecycleEnabled} from '../../../../lib/company-member-lifecycle-feature';
import LocalizedContent from '../../../components/localization/server';
import './lifecycle.css';
export default async function CompanyLifecycle({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{page?:string;result?:string}>}){
 if(!companyMemberLifecycleEnabled())notFound();
 const {organizationId:org}=await params,context=await companyContext(org);if(!context?.manager)notFound();
 const query=await searchParams;
 const page=query.page===undefined?1:/^[1-9]\d{0,5}$/.test(query.page)?Number(query.page):0;
 if(!page)redirect(`/teams/${org}/lifecycle`);
 const admin=createAdminSupabase(),start=(page-1)*25;
 // Inactive memberships are intentionally hidden by client RLS. This server-only query
 // follows the live organization-manager check and always binds the exact organization.
 const [roster,managers,history]=await Promise.all([
  admin.from('organization_memberships').select('user_id,display_name,role,active',{count:'exact'}).eq('organization_id',org).order('display_name').order('user_id').range(start,start+24),
  admin.from('organization_memberships').select('user_id,display_name',{count:'exact'}).eq('organization_id',org).eq('active',true).in('role',['owner','admin','manager','supervisor']).order('display_name').limit(1000),
  context.supabase.from('organization_audit_log').select('id,action,created_at,target_id').eq('organization_id',org).in('action',['member_offboard','member_reactivate']).order('created_at',{ascending:false}).limit(25),
 ]);
 if(roster.error||managers.error||history.error||roster.count===null||managers.count===null||managers.count>1000||managers.data.length!==managers.count)throw Error('COMPANY_DATA_UNAVAILABLE');
 const pages=Math.max(1,Math.ceil(roster.count/25));if(page>pages)redirect(`/teams/${org}/lifecycle?page=${pages}`);
 if(roster.data.length!==Math.min(25,Math.max(0,roster.count-start)))throw Error('COMPANY_DATA_UNAVAILABLE');
 return <LocalizedContent><main className="wrap company-lifecycle"><h1>Bajas y reactivaciones</h1><p translate="no">{context.company.name}</p><Link href={`/teams/${org}/settings`}>Compañía y equipos de trabajo</Link>
 <p>La baja conserva el historial y retira los permisos de equipo. La reactivación requiere contrato vigente y cupo disponible.</p>
 {query.result==='saved'&&<p role="status">Cambios guardados.</p>}
 {query.result==='failed'&&<p role="alert">No se pudo completar el movimiento. Revisa permisos, responsable, contrato y cupo; después actualiza la página.</p>}
 <p><Link href={`/teams/${org}/departures`}>Bajas programadas y reservas de asientos</Link></p><p><Link href={`/teams/${org}/lifecycle/history`}>Ver historial completo</Link></p>
 {!roster.data.length&&<p>No hay colaboradores registrados.</p>}
 {roster.data.map(member=><section className="card" key={member.user_id}><h2 translate="no">{member.display_name}</h2><p>{member.active?'Activo':'Inactivo'}</p>
 <form action="/api/company/lifecycle" method="post">
 <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="user_id" value={member.user_id}/><input type="hidden" name="action" value={member.active?'offboard':'reactivate'}/>
 <label>Motivo administrativo<input name="reason" minLength={3} maxLength={500} required autoComplete="off"/></label>
 <label>{member.active?'Responsable de los subordinados':'Responsable al reactivar'}<select name="manager_id" defaultValue=""><option value="">Sin responsable</option>{managers.data.filter(m=>m.user_id!==member.user_id).map(m=><option key={m.user_id} value={m.user_id} translate="no">{m.display_name}</option>)}</select></label>
 <p>Si existen subordinados, selecciona un responsable antes de dar de baja.</p>
 <button className="btn secondary">{member.active?'Confirmar baja':'Reactivar colaborador'}</button>
 </form></section>)}
 <nav aria-label="Paginación de colaboradores">{page>1&&<Link href={`/teams/${org}/lifecycle?page=${page-1}`}>Anterior</Link>}{page<pages&&<Link href={`/teams/${org}/lifecycle?page=${page+1}`}>Siguiente</Link>}</nav>
 <section className="card"><h2>Últimos movimientos</h2>{!history.data.length?<p>No hay movimientos registrados.</p>:<ul>{history.data.map(event=><li key={event.id}><time dateTime={event.created_at}>{event.created_at.slice(0,10)}</time>{' · '}{event.action==='member_offboard'?'Baja':'Reactivación'}{' · '}<span translate="no">{event.target_id}</span></li>)}</ul>}</section>
 </main></LocalizedContent>;
}
