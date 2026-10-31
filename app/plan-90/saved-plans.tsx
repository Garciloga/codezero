import Link from 'next/link';
import {createServerSupabase} from '../../lib/supabase-server';
import {validDevelopmentGoals,type DevelopmentPlan,type DevelopmentGoal} from '../../lib/development-plan';
import {COMPETENCIES} from '../../lib/competency-matrix';
import type {SuiteLocale} from '../../lib/growth-suite/catalog';
import styles from '../suite-desarrollo/suite.module.css';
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
 return <section className={styles.panel} aria-label={t.title}>
  <h2>{t.title}</h2><p className={styles.muted}>{t.description}</p>
  {done&&<p role="status">{t.done}</p>}{error&&<p role="alert">{t.error}</p>}
  {plans.length?<ul className={styles.focus}>{plans.map(plan=><li key={plan.id}>
   <div><strong>{({proposed:t.proposed,accepted:t.accepted,commented:t.commented} as Record<string,string>)[plan.state]}</strong> · {t.date}: {plan.due_at.slice(0,10)}</div>
   <ol>{plan.goals.map((g:DevelopmentGoal)=><li key={g.key} style={{display:'block',padding:7}}><strong>{COMPETENCIES[g.key]}</strong><small style={{display:'block'}}>{t.level}: {g.baseline}/4 · {t.target}: {g.target}/4</small></li>)}</ol>
   {plan.state!=='accepted'&&<div style={{display:'grid',gap:12}}>
    <form action="/api/growth-plan" method="post">
     <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={plan.id}/>
     <input type="hidden" name="revision" value={plan.revision}/><button className={styles.primary} name="action" value="accept">{t.accept}</button>
    </form>
    <form action="/api/growth-plan" method="post">
     <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="plan_id" value={plan.id}/>
     <input type="hidden" name="revision" value={plan.revision}/>
     <label>{t.note}<textarea rows={2} name="comment" required minLength={1} maxLength={2000}/></label>
     <button className={styles.primary} name="action" value="comment">{t.comment}</button>
    </form>
   </div>}
  </li>)}</ul>:<p className={styles.muted}>{t.none}</p>}
  <Link prefetch={false} href={'/teams/'+org+'/feedback'}>{t.manage} →</Link>
 </section>;
}
