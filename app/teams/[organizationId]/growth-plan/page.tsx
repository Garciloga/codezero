import Link from 'next/link';
import LocalizedContent from '../../../components/localization/server';
import {notFound,redirect} from 'next/navigation';
import {trainingPlanContext} from '../../../../lib/training-plans-server';
import {workspaceUser} from '../../../../lib/workspace-server';
import {isUuid} from '../../../../lib/workspace-sandbox';
import {readTrainingPerson} from '../../../../lib/role-training-reader';
import {eligibleDevelopmentOffers} from '../../../../lib/growth-suite/development-offers';
import {localeContext} from '../../../../lib/localization/server';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import { Button } from "../../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'GrowthPlan · Planes propuestos | Garciloga',robots:{index:false,follow:false}};
const copy={
 es:{title:'GrowthPlan · Acuerdos de 90 días',description:'Prepara un plan con hasta tres objetivos. Solo se ofrecen competencias con nivel medido y actividades vigentes. La persona deberá aceptarlo o comentarlo.',choose:'Seleccionar integrante',list:'Integrantes autorizados',empty:'No hay personas que puedas gestionar.',unknown:'No se pudieron leer las evidencias autorizadas. No se crearán objetivos a ciegas.',noTargets:'Aún no existen brechas demostradas con entregables activos para esta persona.',goal:'Objetivos basados en evidencias revisadas',evidence:'evidencias independientes',current:'Nivel observado',target:'Objetivo',delivery:'Actividad',due:'Fecha límite',submit:'Enviar plan para aceptación',back:'Suite de desarrollo',proposed:'Plan propuesto; la persona podrá aceptarlo.',invalid:'El plan no pudo guardarse. Revisa las evidencias, la fecha y los permisos.'},
 en:{title:'GrowthPlan · 90-day agreements',description:'Propose up to three measurable objectives with active learning deliverables. The learner must accept or comment.',choose:'Select team member',list:'Authorized team members',empty:'You cannot manage anyone in this organization.',unknown:'Authorized evidence is unavailable. No goals will be invented.',noTargets:'No measurable gaps with active deliverables yet.',goal:'Goals from reviewed evidence',evidence:'independent evidence items',current:'Observed level',target:'Target',delivery:'Activity',due:'Due date',submit:'Send plan for acceptance',back:'Development Suite',proposed:'Plan proposed for employee acceptance.',invalid:'Unable to save. Verify the goals, due date and permissions.'},
 pt:{title:'GrowthPlan · Acordos de 90 dias',description:'Proponha até três objetivos medidos com atividades disponíveis. A pessoa precisa aceitar ou comentar.',choose:'Selecionar integrante',list:'Integrantes autorizados',empty:'Não há pessoas para gerenciar.',unknown:'Evidências indisponíveis. Não serão inventadas metas.',noTargets:'Ainda não existem lacunas medidas com atividades.',goal:'Metas com evidências revisadas',evidence:'evidências independentes',current:'Nível observado',target:'Meta',delivery:'Atividade',due:'Prazo',submit:'Enviar plano para aceitação',back:'Suite de desenvolvimento',proposed:'Plano enviado para aceitação.',invalid:'Não foi possível salvar. Verifique metas e permissões.'},
 fr:{title:'GrowthPlan · Accords sur 90 jours',description:'Proposez jusqu’à trois objectifs mesurés avec des activités disponibles. L’employé peut accepter ou commenter.',choose:'Choisir une personne',list:'Membres autorisés',empty:'Aucune personne à gérer.',unknown:'Preuves indisponibles. Aucun objectif ne sera inventé.',noTargets:'Aucun écart mesuré avec activité disponible.',goal:'Objectifs fondés sur des preuves',evidence:'preuves indépendantes',current:'Niveau observé',target:'Objectif',delivery:'Activité',due:'Échéance',submit:'Envoyer pour acceptation',back:'Suite de développement',proposed:'Plan soumis pour acceptation.',invalid:'Impossible d’enregistrer; vérifiez les objectifs et permissions.'}
} as const;
export default async function ProposeGrowth({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{target?:string;done?:string;error?:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const manager=await trainingPlanContext(org);
 if(!manager)redirect('/dashboard');
 const {locale}=await localeContext(),t=copy[locale],q=await searchParams;
 const session=await workspaceUser();
 if(!session||session.user.id!==manager.user.id)redirect('/login');
 const target=q.target&&manager.people.some(p=>p.user_id===q.target)?q.target:null;
 let options:ReturnType<typeof eligibleDevelopmentOffers>=[],unavailable=false;
 if(target){
  try{const person=await readTrainingPerson(session,target,org);
   if(!person)unavailable=true;
   else options=eligibleDevelopmentOffers(person.summary.competencies,manager.catalog,person.profile);
  }catch{unavailable=true;}
 }
 const shared=target&&growthAdvancedEnabled()?await manager.supabase.from('suite_growth_checkins')
  .select('id,plan_id,week_number,reflection,blocker,next_action,shared_with_manager')
  .eq('organization_id',org).eq('owner_id',target).eq('shared_with_manager',true)
  .order('week_number',{ascending:false}).limit(52):null;
 const planHistory=target&&growthAdvancedEnabled()?await manager.supabase.from('learning_development_plans')
  .select('id,state,revision,due_at,created_at').eq('organization_id',org).eq('user_id',target)
  .in('state',['accepted','commented']).order('created_at',{ascending:false}).limit(10):null;
 const modifiable=planHistory?.data?.filter(p=>['accepted','commented'].includes(p.state))??[];
 const revisionsCopy={
 es:{heading:'Replanificar objetivos existentes',notice:'La nueva propuesta requiere aprobación del colaborador. No sustituye el plan vigente ni asigna nuevas prácticas hasta que se acepte.',choose:'Plan original',send:'Proponer revisión',goals:'Competencias y actividades revisadas'},
 en:{heading:'Revise existing development goals',notice:'The employee must approve a revision. The original plan remains in effect until acceptance and no extra practice is automatically assigned.',choose:'Original plan',send:'Propose revision',goals:'Reviewed skills and activities'},
 pt:{heading:'Replanejar objetivos existentes',notice:'A revisão depende da aceitação do colaborador; o plano original permanece até esse momento.',choose:'Plano original',send:'Propor revisão',goals:'Competências e atividades revisadas'},
 fr:{heading:'Réviser les objectifs existants',notice:'La révision nécessite l’accord de l’employé; le plan initial reste valable avant acceptation.',choose:'Plan initial',send:'Proposer une révision',goals:'Compétences et activités vérifiées'}
 }[locale];
 const due=new Date(Date.now()+90*86400000).toISOString().slice(0,10);
 const fmt=(n:number)=>String(n);
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app">
  <header className="gx-heading"><p className="gx-eyebrow">GARCILOGA · GrowthPlan</p><h1>{t.title}</h1><p>{t.description}</p></header>
  {q.done==='proposed'&&<p role="status">{t.proposed}</p>}{q.error&&<p role="alert">{t.invalid}</p>}
  <section className="card"><h2>{t.list}</h2>
   {manager.people.length?<nav aria-label={t.choose} className="gds-person-grid">{manager.people.map(p=><Link key={p.user_id} prefetch={false} className="card gds-person" aria-current={p.user_id===target?'true':undefined} href={'?target='+encodeURIComponent(p.user_id)}><span className="gds-avatar" aria-hidden="true">{(p.name??'?').split(/s+/).filter(Boolean).slice(0,2).map(w=>w[0]?.toUpperCase()).join('')||'?'}</span><span className="gds-person-text"><strong translate="no">{p.name}</strong></span></Link>)}</nav>:<p>{t.empty}</p>}
  </section>
  {target&&<section className="card">
   <h2>{t.goal}</h2>
   {unavailable?<p role="status">{t.unknown}</p>:options.length===0?<p>{t.noTargets}</p>:
    <form method="post" action="/api/growth-plan">
     <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="target" value={target}/>
     <input type="hidden" name="action" value="propose"/>
     <fieldset><legend>{t.goal} · máximo 3</legend>
      {options.map(o=><label key={o.key} style={{display:'flex',gap:12,alignItems:'flex-start',minHeight:54}}>
       <input type="checkbox" name="goal" value={o.key}/>
       <span><strong>{o.name}</strong><small style={{display:'block',lineHeight:1.5}}>
        {t.current}: {fmt(o.baseline)}/4 · {t.target}: {fmt(o.target)}/4 · {o.count} {t.evidence}
        <span style={{display:'block'}}>{t.delivery}: {o.title}</span>
       </small></span>
      </label>)}
     </fieldset>
     <label>{t.due}<input type="date" name="due" required min={new Date(Date.now()+2*86400000).toISOString().slice(0,10)} defaultValue={due}/></label>
     <label style={{display:'flex',gap:10,alignItems:'start'}}><input type="checkbox" name="confirm_assign" value="yes" required/><span>{({es:'Confirmo que al proponer estos objetivos también se asignarán las prácticas seleccionadas. La persona podrá aceptar o comentar el plan después.',en:'I confirm that submitting will also assign the listed practice activities. The learner may accept or comment on the plan afterward.',pt:'Confirmo que enviar esta proposta também atribui as práticas. A pessoa poderá aceitar ou comentar depois.',fr:'Je confirme que cette proposition attribuera aussi les exercices. La personne pourra ensuite accepter ou commenter le plan.'} as const)[locale]}</span></label>
     <Button type="submit">{t.submit}</Button>
    </form>}
  </section>}
  {target&&growthAdvancedEnabled()&&modifiable.length>0&&options.length>0&&<section className="card">
   <h2>{revisionsCopy.heading}</h2><p>{revisionsCopy.notice}</p>
   <form action="/api/growth-revisions" method="post">
    <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="target" value={target}/>
    <input type="hidden" name="action" value="propose"/>
    <label>{revisionsCopy.choose}<select name="plan_id" required>
     {modifiable.slice(0,1).map(p=><option key={p.id} value={p.id}>{p.created_at.slice(0,10)} · {p.state}</option>)}
    </select></label>
    <p className="muted">La versión vigente se comprueba al enviar; las propuestas simultáneas se rechazan de forma segura.</p>
    <input type="hidden" name="revision" value={modifiable[0].revision}/>
    <fieldset><legend>{revisionsCopy.goals} · max 3</legend>{options.map(o=><label key={o.key} style={{display:'flex',gap:8,alignItems:'center',minHeight:44}}>
      <input type="checkbox" name="goal" value={o.key}/><span>{o.name} · {o.baseline}/4 → {o.target}/4</span>
    </label>)}</fieldset>
    <label>{t.due}<input type="date" name="due" required min={new Date(Date.now()+2*86400000).toISOString().slice(0,10)} defaultValue={due}/></label>
    <Button type="submit">{revisionsCopy.send}</Button>
   </form>
  </section>}
  {target&&growthAdvancedEnabled()&&<section className="card">
   <h2>Seguimiento semanal compartido por la persona</h2>
   {shared?.error?<p role="alert">No se pudo leer el seguimiento.</p>:
    shared?.data?.length?<ul>{shared.data.map(x=><li key={x.id}>
     <strong>Semana {x.week_number}</strong><p>{x.reflection}</p>
     <small>Próximo paso: {x.next_action}</small>{x.blocker&&<p>Necesita apoyo: {x.blocker}</p>}
    </li>)}</ul>:<p>La persona no ha compartido registros. Su seguimiento es privado por defecto.</p>}
  </section>}
  <div className="gds-app-actions"><Link className="btn secondary" href="/suite-desarrollo">{t.back}</Link></div>
 </main></LocalizedContent>;
}
