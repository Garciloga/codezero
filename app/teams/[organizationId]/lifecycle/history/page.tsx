import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {companyContext} from '../../../../../lib/company-server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {companyMemberLifecycleEnabled} from '../../../../../lib/company-member-lifecycle-feature';
import {parseCompanyLifecycleHistoryQuery,companyLifecycleHistoryHref,companyLifecycleAuditReason} from '../../../../../lib/company-lifecycle-history';
import LocalizedContent from '../../../../components/localization/server';
import '../lifecycle.css';
export default async function CompanyLifecycleHistory({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{page?:string|string[];action?:string|string[]}>}){
 if(!companyMemberLifecycleEnabled())notFound();
 const {organizationId:org}=await params,context=await companyContext(org);if(!context?.manager)notFound();
 const query=parseCompanyLifecycleHistoryQuery(await searchParams);if(!query)redirect(`/teams/${org}/lifecycle/history`);
 const start=(query.page-1)*25;
 let request=context.supabase.from('organization_audit_log').select('id,actor_id,target_id,action,metadata,created_at',{count:'exact'}).eq('organization_id',org);
 request=query.action==='all'?request.in('action',['member_offboard','member_reactivate']):request.eq('action','member_'+query.action);
 const {data:events,error,count}=await request.order('created_at',{ascending:false}).order('id',{ascending:false}).range(start,start+24);
 if(error||count===null||!events)throw Error('COMPANY_DATA_UNAVAILABLE');
 const pages=Math.max(1,Math.ceil(count/25));if(query.page>pages)redirect(companyLifecycleHistoryHref(org,{...query,page:pages}));
 if(events.length!==Math.min(25,Math.max(0,count-start)))throw Error('COMPANY_DATA_UNAVAILABLE');
 const ids=[...new Set(events.flatMap(event=>[event.actor_id,event.target_id]).filter((id):id is string=>typeof id==='string'))];
 const names=new Map<string,string>();
 if(ids.length){
  // Inactive identities are looked up only after the live manager check and the RLS audit read.
  const {data:people,error:identityError}=await createAdminSupabase().from('organization_memberships').select('user_id,display_name').eq('organization_id',org).in('user_id',ids);
  if(identityError||!people)throw Error('COMPANY_DATA_UNAVAILABLE');
  for(const person of people){if(!ids.includes(person.user_id)||names.has(person.user_id)||typeof person.display_name!=='string')throw Error('COMPANY_DATA_UNAVAILABLE');names.set(person.user_id,person.display_name);}
 }
 const date=new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeStyle:'short',timeZone:'America/Mexico_City'});
 return <LocalizedContent><main className="wrap company-lifecycle"><h1>Historial de bajas y reactivaciones</h1><p translate="no">{context.company.name}</p><Link href={`/teams/${org}/lifecycle`}>Bajas y reactivaciones</Link>
 <form method="get"><label>Tipo de movimiento<select name="action" defaultValue={query.action}><option value="all">Todos los movimientos</option><option value="offboard">Bajas</option><option value="reactivate">Reactivaciones</option></select></label><button className="btn secondary">Filtrar movimientos</button></form>
 <p>Fecha y hora de Ciudad de México. El historial se conserva después de la baja.</p>
 {!events.length&&<p role="status">No hay movimientos para este filtro.</p>}
 {events.map(event=>{const reason=companyLifecycleAuditReason(event.metadata),targetName=names.get(event.target_id??''),actorName=names.get(event.actor_id??'');return <article className="card history-card" key={event.id}><h2>{event.action==='member_offboard'?'Baja':'Reactivación'}{' · '}{targetName?<span translate="no">{targetName}</span>:'Colaborador no disponible'}</h2>
 <dl><dt>Fecha y hora</dt><dd><time dateTime={event.created_at}>{date.format(new Date(event.created_at))}</time></dd><dt>Registrado por</dt><dd>{actorName?<span translate="no">{actorName}</span>:'Colaborador no disponible'}</dd><dt>Motivo administrativo</dt><dd>{reason?<span translate="no">{reason}</span>:'Sin motivo registrado'}</dd></dl>
 </article>;})}
 <nav aria-label="Paginación del historial">{query.page>1&&<Link href={companyLifecycleHistoryHref(org,{...query,page:query.page-1})}>Anterior</Link>}{query.page<pages&&<Link href={companyLifecycleHistoryHref(org,{...query,page:query.page+1})}>Siguiente</Link>}</nav>
 </main></LocalizedContent>;
}
