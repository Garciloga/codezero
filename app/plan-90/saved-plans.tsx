import Link from 'next/link';
import {createServerSupabase} from '../../lib/supabase-server';
import {validDevelopmentGoals,type DevelopmentPlan,type DevelopmentGoal} from '../../lib/development-plan';
import {COMPETENCIES} from '../../lib/competency-matrix';
import type {SuiteLocale} from '../../lib/growth-suite/catalog';
import styles from '../suite-desarrollo/suite.module.css';
import {growthAdvancedEnabled} from '../../lib/growth-suite/advanced-feature';
import {currentGrowthWeek,growthPlanAcceptedAt} from '../../lib/growth-suite/weekly-checkins';
import { Select, TextArea } from "../ui";
type Checkin={id:string;plan_id:string;week_number:number;reflection:string;blocker:string;next_action:string;shared_with_manager:boolean};
const copy={
 es:{title:'Mis planes propuestos y aceptados',description:'Tu líder puede proponerte objetivos con evidencia. Tú decides aceptarlos o pedir ajustes; esta decisión queda registrada en el historial del plan.',proposed:'Propuesto',accepted:'Aceptado',commented:'Con comentarios',goals:'Objetivos acordables',level:'Nivel de partida documentado',target:'Objetivo',date:'Fecha límite',accept:'Aceptar plan',comment:'Pedir ajustes',note:'Tu comentario (obligatorio para pedir ajustes)',unavailable:'No se pudieron consultar tus planes. No se mostrarán ceros inventados.',none:'Todavía no tienes planes propuestos.',done:'Tu respuesta fue registrada.',error:'No se pudo guardar la respuesta; revisa el estado y permisos del plan.',manage:'Ir al espacio de mi empresa'},
 en:{title:'My proposed and accepted plans',description:'Your leader may propose evidence-based goals. You may accept or request changes; the choice is recorded.',proposed:'Proposed',accepted:'Accepted',commented:'Changes requested',goals:'Suggested objectives',level:'Documented starting level',target:'Target',date:'Due date',accept:'Accept plan',comment:'Request changes',note:'Your comment (required for changes)',unavailable:'Unable to load plans. Missing data will not be shown as zero.',none:'No plans proposed yet.',done:'Your response was recorded.',error:'Unable to save your response. Check the plan status and permissions.',manage:'Open company workspace'},
 pt:{title:'Meus planos propostos e aceitos',description:'Seu líder pode propor metas com evidências. Você decide aceitar ou pedir mudanças.',proposed:'Proposto',accepted:'Aceito',commented:'Com comentários',goals:'Objetivos propostos',level:'Nível inicial documentado',target:'Meta',date:'Prazo',accept:'Aceitar plano',comment:'Pedir ajustes',note:'Comentário (obrigatório para pedir ajustes)',unavailable:'Não foi possível consultar os planos.',none:'Ainda não há planos propostos.',done:'Sua resposta foi registrada.',error:'Não foi possível salvar.',manage:'Abrir espaço empresarial'},
 fr:{title:'Mes plans proposés et acceptés',description:'Votre responsable peut proposer des objectifs fondés sur des preuves. Vous pouvez accepter ou demander des modifications.',proposed:'Proposé',accepted:'Accepté',commented:'Commentaires reçus',goals:'Objectifs proposés',level:'Niveau initial documenté',target:'Objectif',date:'Échéance',accept:'Accepter',comment:'Demander des modifications',note:'Commentaire requis',unavailable:'Impossible de consulter les plans.',none:'Aucun plan proposé.',done:'Votre réponse a été enregistrée.',error:'Impossible d’enregistrer.',manage:'Ouvrir espace entreprise'}
} as const;
export default async function SavedGrowthPlans({userId,org,locale,done,error}:{userId:string;org:string;locale:SuiteLocale;done?:string;error?:string}){
 const t=copy[locale];const client=await createServerSupabase();
 const result=await client.from('learning_development_plans')
  .select('id,organization_id,user_id,proposed_by,goals,due_at,state,revision,history,created_at,updated_at')
  .eq('organization_id',org).eq('user_id',userId).order('created_at',{ascending:false}).limit(20);
 if(result.error)return <section className={styles.panel} role="status">{t.unavailable}</section>;
 const plans:DevelopmentPlan[]=((result.data??[]) as DevelopmentPlan[]).filter(p=>validDevelopmentGoals(p.goals)&&['proposed','accepted','commented'].includes(p.state)&&Number.isSafeInteger(p.revision)&&p.revision>=1);
 const enabled=growthAdvancedEnabled();
 const checkins=enabled&&plans.length?await client.from('suite_growth_checkins')
  .select('id,plan_id,week_number,reflection,blocker,next_action,shared_with_manager')
  .eq('organization_id',org).eq('owner_id',userId).in('plan_id',plans.map(p=>p.id))
  .order('week_number',{ascending:true}).limit(260):null;
 const weekCopy={
  es:{title:'Seguimiento semanal',week:'Semana',reflection:'Qué practiqué y aprendí',blocker:'Bloqueos o apoyos necesarios',next:'Mi siguiente paso',share:'Compartir este registro con mi responsable',save:'Guardar seguimiento',notice:'Tu reflexión es privada por defecto. Compartirla no convierte tu texto en evidencia certificada.',none:'Todavía no hay registros de seguimiento.',error:'El seguimiento semanal no está disponible en este momento.'},
  en:{title:'Weekly check-ins',week:'Week',reflection:'What I practiced and learned',blocker:'Support or blockers',next:'My next action',share:'Share this entry with my manager',save:'Save check-in',notice:'Private by default. Sharing does not certify your notes.',none:'No weekly check-ins yet.',error:'Weekly check-ins are currently unavailable.'},
  pt:{title:'Acompanhamento semanal',week:'Semana',reflection:'O que pratiquei e aprendi',blocker:'Obstáculos e apoio',next:'Próxima ação',share:'Compartilhar com meu líder',save:'Guardar registro',notice:'Privado por padrão. Compartilhar não certifica sua reflexão.',none:'Ainda não há registros.',error:'Acompanhamento indisponível.'},
  fr:{title:'Suivi hebdomadaire',week:'Semaine',reflection:'Mes apprentissages et pratiques',blocker:'Obstacles ou besoins',next:'Prochaine action',share:'Partager avec mon responsable',save:'Enregistrer',notice:'Privé par défaut. Partager ne certifie pas la réflexion.',none:'Aucun suivi enregistré.',error:'Suivi hebdomadaire indisponible.'}
 }[locale];
 const allCheckins=((checkins?.data??[]) as Checkin[]);
 const pendingRevisions=enabled&&plans.length?await client.from('suite_growth_amendments')
  .select('id,plan_id,goals,due_at,proposed_by,expected_revision,state,created_at')
  .eq('organization_id',org).eq('user_id',userId).eq('state','proposed')
  .order('created_at',{ascending:false}).limit(20):null;
 const amendmentsCopy={
  es:{title:'Revisiones propuestas por tu líder',description:'El plan original sigue activo. Los cambios se aplicarán solo cuando los aceptes.',accept:'Aceptar cambios',comment:'Pedir ajustes a la revisión',input:'Comentario para tu líder',due:'Nuevo plazo'},
  en:{title:'Revisions proposed by your manager',description:'Your current plan stays active; no changes take effect until you accept.',accept:'Accept changes',comment:'Request changes to the revision',input:'Comment for your manager',due:'Revised due date'},
  pt:{title:'Revisões propostas pelo líder',description:'O plano original continua válido até sua aceitação.',accept:'Aceitar revisão',comment:'Pedir ajustes',input:'Comentário para o líder',due:'Novo prazo'},
  fr:{title:'Révisions proposées par votre responsable',description:'Votre plan actuel reste valable jusqu’à votre accord.',accept:'Accepter les modifications',comment:'Demander des modifications',input:'Message au responsable',due:'Nouvelle échéance'}
 }[locale];


 return <section className={styles.panel} aria-label={t.title}>
  <h2>{t.title}</h2><p className={styles.muted}>{t.description}</p>
  {done&&<p role="status">{t.done}</p>}{error&&<p role="alert">{t.error}</p>}
  {plans.length?<ul className={styles.focus}>{plans.map(plan=><li key={plan.id}>
   <div><strong>{({proposed:t.proposed,accepted:t.accepted,commented:t.commented} as Record<string,string>)[plan.state]}</strong> · {t.date}: {plan.due_at.slice(0,10)}</div>
   <ol>{plan.goals.map((g:DevelopmentGoal)=><li key={g.key} style={{display:'block',padding:7}}><strong>{COMPETENCIES[g.key]}</strong><small style={{display:'block'}}>{t.level}: {g.baseline}/4 · {t.target}: {g.target}/4</small></li>)}</ol>
   {enabled&&<section style={{display:'grid',gap:12}}>
    {(pendingRevisions?.data??[]).filter(a=>a.plan_id===plan.id).map(rev=><article key={rev.id}>
     <h3>{amendmentsCopy.title}</h3><p className={styles.muted}>{amendmentsCopy.description}</p>
     <p>{amendmentsCopy.due}: {rev.due_at.slice(0,10)}</p>
     {validDevelopmentGoals(rev.goals)&&<ul>{rev.goals.map((g:DevelopmentGoal)=><li key={g.key}>
      {COMPETENCIES[g.key]} · {g.baseline}/4 → {g.target}/4
     </li>)}</ul>}
     <form action="/api/growth-revisions" method="post">
      <input type="hidden" name="organization_id" value={org}/>
      <input type="hidden" name="amendment_id" value={rev.id}/>
      <button className={styles.primary} name="action" value="accept">{amendmentsCopy.accept}</button>
     </form>
     <form action="/api/growth-revisions" method="post">
      <input type="hidden" name="organization_id" value={org}/>
      <input type="hidden" name="amendment_id" value={rev.id}/>
      <TextArea label={amendmentsCopy.input} name="comment" maxLength={2000} minLength={1} isRequired rows={2} />
      <button className={styles.primary} name="action" value="comment">{amendmentsCopy.comment}</button>
     </form>
    </article>)}
   </section>}
   {plan.state==='accepted'&&enabled&&<section style={{display:'grid',gap:12}}>
    <h3>{weekCopy.title} · 13 {weekCopy.week.toLowerCase()}</h3>
    {checkins?.error?<p role="alert">{weekCopy.error}</p>:
    <>{allCheckins.filter(c=>c.plan_id===plan.id).length?<ul className={styles.focus}>
     {allCheckins.filter(c=>c.plan_id===plan.id).map(c=><li key={c.id}>
      <strong>{weekCopy.week} {c.week_number}</strong>
      <p>{c.reflection}</p><small>{weekCopy.next}: {c.next_action}</small>
      {c.blocker&&<small>{weekCopy.blocker}: {c.blocker}</small>}
      <small>{c.shared_with_manager?weekCopy.share:weekCopy.notice}</small>
     </li>)}</ul>:<p className={styles.muted}>{weekCopy.none}</p>}
     {currentGrowthWeek(growthPlanAcceptedAt(plan))>0&&<form action="/api/growth-checkins" method="post" className={styles.form}>
      <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={plan.id}/>
      <Select label={weekCopy.week} name="week_number" defaultValue={String(currentGrowthWeek(growthPlanAcceptedAt(plan)) ?? "")} mark="required" options={[...Array.from({length:currentGrowthWeek(growthPlanAcceptedAt(plan))},(_,i)=>i+1).map((w) => ({ id: String(w), label: String(`${weekCopy.week} ${w}`) }))]} />
      <TextArea label={weekCopy.reflection} name="reflection" maxLength={2000} minLength={10} isRequired rows={3} />
      <TextArea label={weekCopy.blocker} name="blocker" maxLength={500} rows={2} />
      <TextArea label={weekCopy.next} name="next_action" maxLength={600} minLength={10} isRequired rows={2} />
      <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" name="share" value="yes"/>{weekCopy.share}</label>
      <button className={styles.primary}>{weekCopy.save}</button>
      <p className={styles.muted}>{weekCopy.notice}</p>
     </form>}</>}
   </section>}
   {plan.state!=='accepted'&&<div style={{display:'grid',gap:12}}>
    <form action="/api/growth-plan" method="post">
     <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={plan.id}/>
     <input type="hidden" name="revision" value={plan.revision}/><button className={styles.primary} name="action" value="accept">{t.accept}</button>
    </form>
    <form action="/api/growth-plan" method="post">
     <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={plan.id}/>
     <input type="hidden" name="revision" value={plan.revision}/>
     <TextArea label={t.note} name="comment" maxLength={2000} minLength={1} isRequired rows={2} />
     <button className={styles.primary} name="action" value="comment">{t.comment}</button>
    </form>
   </div>}
  </li>)}</ul>:<p className={styles.muted}>{t.none}</p>}
  <Link prefetch={false} href={'/teams/'+org+'/feedback'}>{t.manage} →</Link>
 </section>;
}
