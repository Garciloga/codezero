import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../lib/admin';
import {companyContext} from '../../../../lib/company-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import LocalizedContent from '../../../components/localization/server';
import {Button,TextArea,buttonClass} from '../../../ui';
import styles from './message-board.module.css';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
export default async function CompanyMessages({params,searchParams}:{params:Promise<{organizationId:string}>,searchParams:Promise<{team?:string;result?:string}>}){
 const {organizationId:org}=await params,query=await searchParams,team=query.team||null;
 if(team&&!isUuid(team))notFound();const session=await companyContext(org);if(!session)notFound();
 const {data:plan,error:planError}=await createAdminSupabase().rpc('company_learning_plan',{p_actor:session.user.id,p_org:org});
 if(planError)throw Error('COMPANY_DATA_UNAVAILABLE');
 if(plan!=='enterprise')return <LocalizedContent><main className={`wrap ${styles.page}`}><header className="gx-heading"><h1>Comunicador de compañía</h1></header><p className={styles.notice} role="status">No se pudo guardar. Comprueba tus permisos y el contrato Enterprise vigente.</p></main></LocalizedContent>;
 const [teamResult,memberResult,grantResult]=await Promise.all([
 session.supabase.from('organization_teams').select('id,name').eq('organization_id',org).order('name'),
 session.supabase.from('organization_team_members').select('team_id').eq('organization_id',org).eq('user_id',session.user.id),
 session.supabase.from('organization_team_grants').select('team_id,can_view').eq('organization_id',org).eq('user_id',session.user.id)]);
 if(teamResult.error||memberResult.error||grantResult.error)throw Error('COMPANY_DATA_UNAVAILABLE');
 const memberships=new Set((memberResult.data??[]).map(t=>t.team_id)),viewable=new Set((grantResult.data??[]).filter(g=>g.can_view).map(g=>g.team_id));
 const teams=(teamResult.data??[]).filter(t=>session.manager||memberships.has(t.id)||viewable.has(t.id));
 if(team&&!teams.some(t=>t.id===team))notFound();
 const canPost=session.manager||(team!==null&&memberships.has(team));
 let messagesQuery=session.supabase.from('organization_messages').select('id,body,author_id,created_at,deleted_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(100);
 messagesQuery=team?messagesQuery.eq('team_id',team):messagesQuery.is('team_id',null);const {data:messages,error:messageError}=await messagesQuery;if(messageError)throw Error('MESSAGES_UNAVAILABLE');
 const {data:authors}=await session.supabase.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('active',true);
 const hidden=<><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="team_id" value={team??''}/></>;
 return <LocalizedContent><main className={`wrap gds-app ${styles.page}`}><header className="gx-heading"><p className="gx-eyebrow" translate="no">{session.company.name}</p><h1>Comunicador de compañía</h1><p>Mensajes de práctica y coordinación entre los canales a los que tienes acceso.</p></header>
 <nav className={styles.channels} aria-label="Canales"><Link className={buttonClass({variant:team?'secondary':'primary'})} aria-current={team?undefined:'page'} href={`/teams/${org}/messages`}>Avisos de compañía</Link>{teams.map(t=><Link key={t.id} className={buttonClass({variant:team===t.id?'primary':'secondary'})} aria-current={team===t.id?'page':undefined} href={`?team=${t.id}`} translate="no">{t.name}</Link>)}</nav>
 <p className={styles.context}>Solo se muestran canales permitidos. El historial visible cubre 90 días; los mensajes antiguos se depuran al enviar uno nuevo. Puedes escribir emojis directamente. Evita datos sensibles.</p>
 {query.result&&<p className={styles.notice} role={query.result==='saved'?'status':'alert'}>{query.result==='saved'?'Cambios guardados.':'No se pudo guardar. Comprueba tus permisos y el contrato Enterprise vigente.'}</p>}
 {canPost&&<form className={`card ${styles.composer}`} action="/api/company/messages" method="post">{hidden}<input type="hidden" name="action" value="send"/><input type="hidden" name="request_id" value={randomUUID()}/><TextArea label={team?'Mensaje al equipo':'Aviso a toda la compañía'} name="body" maxLength={4000} rows={4} mark="required"/><Button type="submit">Enviar mensaje</Button></form>}
 <section className={`card gds-message-list ${styles.timeline}`} aria-label="Mensajes"><div className={styles.timelineHead}><h2>Mensajes</h2><Button variant="secondary" href={'?'+(team?'team='+team:'')}>Actualizar mensajes</Button></div><ol>{[...(messages??[])].reverse().map(m=><li key={m.id}><div className={styles.meta}><strong translate="no">{authors?.find(a=>a.user_id===m.author_id)?.display_name??'Miembro de tu equipo'}</strong><time dateTime={m.created_at}>{m.created_at.slice(0,16).replace('T',' ')}</time></div>{m.deleted_at?<p className={styles.deleted}>Mensaje eliminado.</p>:<p className={styles.body} translate="no">{m.body}</p>}{!m.deleted_at&&(m.author_id===session.user.id||session.manager)&&<form action="/api/company/messages" method="post">{hidden}<input type="hidden" name="action" value="remove"/><input type="hidden" name="message_id" value={m.id}/><Button type="submit" variant="secondary">Eliminar mensaje</Button></form>}</li>)}</ol>{!messages?.length&&<p className={styles.empty}>No hay mensajes disponibles en este canal.</p>}</section>
 </main></LocalizedContent>;
}
