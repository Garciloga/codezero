import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../../../lib/organization-server';
import {localeContext} from '../../../../lib/localization/server';
import {courseAssignmentsEnabled} from '../../../../lib/course-assignments';
import {courseAssignmentContext} from '../../../../lib/course-assignments-server';
import {trainingCampaigns} from '../../../../lib/growth-suite/training-campaigns';
import {isUuid} from '../../../../lib/workspace-sandbox';
import styles from '../../../suite-desarrollo/suite.module.css';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import { Button } from "../../../ui";
export const dynamic='force-dynamic';
export const metadata={title:'Training Campaigns | Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{title:'Training Campaigns',intro:'Campañas de formación sobre asignaciones reales: cursos, fechas y progreso de lectura del equipo al que puedes acceder.',total:'Asignaciones visibles',done:'Completadas',overdue:'Vencidas',none:'No hay asignaciones visibles para formar campañas.',month:'Mes objetivo',course:'Curso',activity:'Asignadas',progress:'Lecciones leídas',manage:'Gestionar cursos y asignaciones',plans:'Planes de formación',back:'Diez módulos',notice:'Los datos son formativos. Las campañas notifican dentro de Garciloga; el correo solo se encola si la persona dio consentimiento y está habilitado el servicio. La lectura no equivale a una certificación y no revela resultados de equipos ajenos.'},
 en:{title:'Training Campaigns',intro:'Training campaigns grounded in existing course assignments, deadlines and authorized team reading progress.',total:'Visible assignments',done:'Completed',overdue:'Overdue',none:'No visible assignments to group into campaigns.',month:'Target month',course:'Course',activity:'Assigned',progress:'Lessons read',manage:'Manage course assignments',plans:'Training plans',back:'Ten modules',notice:'These are learning metrics. Email is queued only for verified opt-in recipients when the email service is enabled; in-app reminders require an active course assignment. Reading progress is not certification or employee ranking.'},
 pt:{title:'Training Campaigns',intro:'Campanhas de formação baseadas em atribuições reais, prazos e progresso autorizado.',total:'Atribuições visíveis',done:'Concluídas',overdue:'Atrasadas',none:'Não há atribuições visíveis.',month:'Mês objetivo',course:'Curso',activity:'Atribuídas',progress:'Lições lidas',manage:'Gerenciar atribuições',plans:'Planos de formação',back:'Dez módulos',notice:'Dados de aprendizagem. O e-mail só é colocado na fila com consentimento e serviço ativado; não representa entrega, certificação nem classificação profissional.'},
 fr:{title:'Training Campaigns',intro:'Campagnes de formation fondées sur les cours attribués, échéances et progrès autorisés.',total:'Affectations visibles',done:'Terminées',overdue:'En retard',none:'Aucune affectation visible.',month:'Mois cible',course:'Cours',activity:'Attribuées',progress:'Leçons lues',manage:'Gérer les affectations',plans:'Plans de formation',back:'Dix modules',notice:'Indicateurs pédagogiques seulement. E-mail uniquement avec consentement et service activé, ni certification.'}
} as const;
export default async function TrainingCampaignsPage({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org)||!courseAssignmentsEnabled())notFound();
 const account=await accountNavigation();if(!account)redirect('/login');if(account.profile?.status!=='active')redirect('/profile');
 const mine=account.organizations.find(o=>o.organization_id===org);if(!mine)notFound();
 const c=await courseAssignmentContext(org);if(!c)redirect('/dashboard');
 const {locale}=await localeContext(),t=copy[locale];
 const rows=trainingCampaigns(c.assignments);
 const changeText={
 es:{start:'Nueva fecha de aviso (UTC)',due:'Nueva fecha objetivo (UTC)',save:'Reprogramar antes del envío'},
 en:{start:'New notification time (UTC)',due:'New due date (UTC)',save:'Reschedule before dispatch'},
 pt:{start:'Novo aviso (UTC)',due:'Nova data alvo (UTC)',save:'Reprogramar antes do envio'},
 fr:{start:'Nouvel avis (UTC)',due:'Nouvelle échéance (UTC)',save:'Reprogrammer avant envoi'}
 }[locale];

 const advanced=growthAdvancedEnabled();
 const registered=advanced?await c.supabase.from('suite_training_campaigns').select('id,title,course_id,starts_at,due_at,state,recipient_ids,updated_at').eq('organization_id',org).order('starts_at',{ascending:false}).limit(100):null;
 const ids=(registered?.data??[]).map(row=>row.id);
 const results=advanced&&ids.length?await c.supabase.from('suite_training_campaign_results')
  .select('campaign_id,decision,email_queued').eq('organization_id',org).in('campaign_id',ids).limit(5000):null;
 if(results?.error)throw Error('CAMPAIGN_PROCESSING_REPORT_UNAVAILABLE');
 const campaignOutcomes=(id:string)=>{
  const rows=(results?.data??[]).filter(r=>r.campaign_id===id);
  return {processed:rows.length,
   internal:rows.filter(r=>r.decision==='internal_created').length,
   notCreated:rows.filter(r=>r.decision==='not_created_or_suppressed').length,
   ineligible:rows.filter(r=>r.decision==='not_eligible').length,
   emailsQueued:rows.filter(r=>r.email_queued).length};
 };
 const reportCopy={
 es:{processed:'Destinatarios procesados',internal:'Avisos internos creados',notCreated:'Avisos no creados o suprimidos',ineligible:'Asignación o membresía no válida',email:'Correos encolados (no entregados)',warning:'Estos datos describen la ejecución del sistema. No confirman que el destinatario leyó el aviso ni que un correo llegó.'},
 en:{processed:'Recipients processed',internal:'In-app notices created',notCreated:'Not created or suppressed',ineligible:'No active assignment or membership',email:'Emails queued (not delivered)',warning:'These values describe processing, not whether someone read the notice or received an email.'},
 pt:{processed:'Destinatários processados',internal:'Avisos internos criados',notCreated:'Não criados ou suprimidos',ineligible:'Atribuição ou vínculo inativo',email:'E-mails enfileirados (não entregues)',warning:'Estes números representam o processamento, não a leitura ou entrega de e-mails.'},
 fr:{processed:'Destinataires traités',internal:'Avis créés dans l’application',notCreated:'Non créés ou supprimés',ineligible:'Affectation ou adhésion inactive',email:'E-mails en file (non livrés)',warning:'Ces chiffres décrivent le traitement, et non la lecture ou livraison des messages.'}
 }[locale];

 const campaignUi={
  es:{heading:'Programar una campaña de formación',intro:'Programa avisos internos para personas con cursos asignados. Introduce las horas en UTC. El correo requiere el consentimiento de la persona y la activación explícita del servicio.',name:'Nombre de campaña',course:'Curso previamente asignado',recipients:'Personas con asignaciones existentes',starts:'Notificar a partir de (UTC)',due:'Fecha objetivo (UTC)',submit:'Programar notificación interna',list:'Campañas programadas',readError:'No se pudieron consultar las campañas.',empty:'No hay campañas programadas.',people:'destinatarios',cancel:'Cancelar',state:{draft:'Borrador',scheduled:'Programada',processing:'Procesando',dispatched:'Procesada',cancelled:'Cancelada'}},
  en:{heading:'Schedule a training campaign',intro:'Schedule in-app reminders for people with assigned courses. Enter times in UTC. Email requires the recipient’s consent and explicit service activation.',name:'Campaign name',course:'Previously assigned course',recipients:'People with existing assignments',starts:'Notify from (UTC)',due:'Due date (UTC)',submit:'Schedule in-app reminder',list:'Scheduled campaigns',readError:'Campaigns could not be loaded.',empty:'No campaigns scheduled.',people:'recipients',cancel:'Cancel',state:{draft:'Draft',scheduled:'Scheduled',processing:'Processing',dispatched:'Processed',cancelled:'Cancelled'}},
  pt:{heading:'Programar campanha de formação',intro:'Programe avisos internos para pessoas com cursos atribuídos. Insira os horários em UTC. E-mails exigem consentimento do destinatário e ativação explícita do serviço.',name:'Nome da campanha',course:'Curso já atribuído',recipients:'Pessoas com atribuições existentes',starts:'Notificar a partir de (UTC)',due:'Data limite (UTC)',submit:'Programar aviso interno',list:'Campanhas programadas',readError:'Não foi possível consultar as campanhas.',empty:'Não há campanhas programadas.',people:'destinatários',cancel:'Cancelar',state:{draft:'Rascunho',scheduled:'Programada',processing:'Em processamento',dispatched:'Processada',cancelled:'Cancelada'}},
  fr:{heading:'Programmer une campagne de formation',intro:'Programmez des rappels internes pour les personnes ayant des cours attribués. Saisissez les heures en UTC. Les e-mails nécessitent le consentement du destinataire et une activation explicite du service.',name:'Nom de la campagne',course:'Cours déjà attribué',recipients:'Personnes avec des cours attribués',starts:'Notifier à partir de (UTC)',due:'Date d’échéance (UTC)',submit:'Programmer un rappel interne',list:'Campagnes programmées',readError:'Impossible de charger les campagnes.',empty:'Aucune campagne programmée.',people:'destinataires',cancel:'Annuler',state:{draft:'Brouillon',scheduled:'Programmée',processing:'En cours de traitement',dispatched:'Traitée',cancelled:'Annulée'}}
 } as const;
 const u=campaignUi[locale];
 const number=(v:number)=>new Intl.NumberFormat({es:'es-MX',en:'en-US',pt:'pt-BR',fr:'fr-FR'}[locale]).format(v);
 const total=rows.reduce((n,c)=>n+c.assigned,0),done=rows.reduce((n,c)=>n+c.completed,0),overdue=rows.reduce((n,c)=>n+c.overdue,0);
 return <main className={'wrap '+styles.page}>
  <header className={styles.hero}><span className={styles.eyebrow}>GARCILOGA · CORPORATE LEARNING</span><header className="gx-heading"><h1>{t.title}</h1></header><p>{t.intro}</p><Link prefetch={false} href="/suite-desarrollo">{t.back} →</Link></header>
  <section className="gds-kpis" aria-label={t.title}><div className="card gds-kpi"><span className="gds-kpi-label">{t.total}</span><strong className="gds-kpi-value">{number(total)}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">{t.done}</span><strong className="gds-kpi-value">{number(done)}</strong></div><div className="card gds-kpi"><span className="gds-kpi-label">{t.overdue}</span><strong className="gds-kpi-value">{number(overdue)}</strong></div></section>
  <section className={styles.panel}><h2>{t.course} · {t.month}</h2>
   {rows.length?<ul className={styles.focus}>{rows.map(row=><li key={row.id}><strong>{row.title} · {row.month}</strong><small>{t.activity}: {number(row.assigned)} · {t.done}: {number(row.completed)} · {t.overdue}: {number(row.overdue)}</small><small>{t.progress}: {number(row.lessonsRead)} / {number(row.lessonsTotal)}</small></li>)}</ul>:<p className={styles.muted}>{t.none}</p>}
  </section>
  {advanced&&<section className={styles.panel}><h2>{u.heading}</h2>
   <p className={styles.muted}>{u.intro}</p>
   <form method="post" action="/api/teams/training-campaigns" className={styles.form}>
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="create"/>
    <label>{u.name}<input name="title" required minLength={5} maxLength={120}/></label>
    <label>{u.course}<select name="course_id" required>{c.courses.map(course=><option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
    <fieldset><legend>{u.recipients}</legend>{c.people.map(p=><label key={p.user_id} style={{display:'flex',gap:8,alignItems:'center',minHeight:44}}><input type="checkbox" name="target" value={p.user_id}/>{p.name}</label>)}</fieldset>
    <label>{u.starts}<input name="starts_at" type="datetime-local" required/></label>
    <label>{u.due}<input name="due_at" type="datetime-local" required/></label>
    <button className={styles.primary} disabled={c.courses.length===0||c.people.length===0}>{u.submit}</button>
   </form>
   <h3>{u.list}</h3>
   {registered&&'error' in registered&&registered.error?<p role="alert">{u.readError}</p>:
    (registered&&'data' in registered&&registered.data?.length)?<ul className={styles.focus}>{registered.data.map(row=><li key={row.id}>
     <strong>{row.title} · {u.state[row.state as keyof typeof u.state]??row.state}</strong><small>{row.starts_at.slice(0,16).replace('T',' ')} UTC · {row.recipient_ids.length} {u.people}</small>
     {row.state==='dispatched'&&<div style={{display:'grid',gap:3,marginTop:10}}>
      <small>{reportCopy.processed}: {campaignOutcomes(row.id).processed}/{row.recipient_ids.length}</small>
      <small>{reportCopy.internal}: {campaignOutcomes(row.id).internal}</small>
      <small>{reportCopy.notCreated}: {campaignOutcomes(row.id).notCreated}</small>
      <small>{reportCopy.ineligible}: {campaignOutcomes(row.id).ineligible}</small>
      <small>{reportCopy.email}: {campaignOutcomes(row.id).emailsQueued}</small>
      <p className={styles.muted}>{reportCopy.warning}</p>
     </div>}

     {row.state==='scheduled'&&<form className={styles.form} action="/api/teams/training-campaigns" method="post">
      <input type="hidden" name="organization_id" value={org}/>
      <input type="hidden" name="campaign_id" value={row.id}/>
      <input type="hidden" name="updated_at" value={row.updated_at}/>
      <label>{changeText.start}<input type="datetime-local" name="starts_at" defaultValue={row.starts_at.slice(0,16)} required/></label>
      <label>{changeText.due}<input type="datetime-local" name="due_at" defaultValue={row.due_at.slice(0,16)} required/></label>
      <button className={styles.primary} name="action" value="reschedule">{changeText.save}</button>
     </form>}

     {row.state==='scheduled'&&<form method="post" action="/api/teams/training-campaigns"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="campaign_id" value={row.id}/><Button variant="secondary" type="submit" name="action" value="cancel">{u.cancel}</Button></form>}
    </li>)}</ul>:<p className={styles.muted}>{u.empty}</p>}
  </section>}
  <nav className={styles.actions}><Link href={'/teams/'+org+'/courses'} prefetch={false}>{t.manage}</Link><Link href={'/teams/'+org+'/plans'} prefetch={false}>{t.plans}</Link></nav>
  <p className={styles.footnote}>{t.notice}</p>
 </main>;
}
