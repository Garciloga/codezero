import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LineIcon from '../components/line-icon';
import LocalizedContent from '../components/localization/server';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,roleTrainingSession} from '../../lib/role-training-server';
import {readTrainingPerson} from '../../lib/role-training-reader';
import {latestJobProfiles} from '../../lib/detroid/competency-intelligence-reader';
import {readCompetencyCatalogPort} from '../../lib/detroid/competency-catalog-reader';
import {projectPositionRoutes} from '../../lib/detroid/position-routes';
import {prismaExperienceEnabled} from '../../lib/detroid/server';
import {TRAINING_ACTIVITIES,findTrainingActivity} from '../../lib/role-training-content';
import {PROFESSIONAL_ACTIVITIES} from '../../lib/professional-route-content';
import {ROLE_WORKFLOWS} from '../../lib/career-role-workflows';
import {createServerSupabase} from '../../lib/supabase-server';
import type {JobProfile} from '../../lib/competency-matrix';
import {activePlanGoals,careerLive,evolutionCareerEnabled,type PlanGoalView} from '../../lib/evolution/career-live';
import type {DevelopmentPlan} from '../../lib/development-plan';
import {summarizeEvidenceClasses,EVIDENCE_CLASS_ORDER} from '../../lib/evolution/evidence-classes';
import {conversationEnabled} from '../../lib/prisma-conversation/model';
import {skillproofLinksEnabled} from '../../lib/evolution/skillproof/proofs';
import {challengesEnabled} from '../../lib/evolution/challenge-bank';
import {naraCareerEnabled} from '../../lib/nara-career/router';
import {localeContext} from '../../lib/localization/server';
import {careerLiveCopy,careerStepLabel} from '../../lib/localization/career-live';
import {fill} from '../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import styles from './page.module.css';
import { Button } from "../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Mi carrera · Garciloga',robots:{index:false,follow:false}};
const POSITION=/^[a-z0-9_]{1,80}$/;
const positionTitle=(key:string)=>(ROLE_WORKFLOWS as Record<string,{title:string}>)[key]?.title??key;

export default async function CareerLivePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!evolutionCareerEnabled()||!roleTrainingEnabled())notFound();
 const params=await searchParams;
 const requested=typeof params.goal==='string'&&POSITION.test(params.goal)?params.goal:null;
 const account=await accountNavigation();if(!account)redirect('/login');
 const session=await roleTrainingSession();if(!session||session.user.id!==account.user.id)redirect('/login');
 const {locale}=await localeContext(),t=careerLiveCopy(locale),names=competencyProvenanceCopy(locale).names;
 const org=account.organization?.organization_id??null,now=new Date();
 let view=null,proof=null,failed=false,noPosition=false,noTargets=false,targets:JobProfile[]=[],goals:PlanGoalView[]=[];
 try{
  // Owner-only: canonical reader (RLS, membership) and the published catalog port. No admin client.
  const person=await readTrainingPerson(session,account.user.id,org,now);
  if(person){
   const certificates=await (await createServerSupabase()).from('certificates').select('id',{count:'exact',head:true}).eq('user_id',account.user.id);
   if(org){const plans=await (await createServerSupabase()).from('learning_development_plans').select('id,organization_id,user_id,proposed_by,goals,due_at,state,revision,history,created_at,updated_at').eq('organization_id',org).eq('user_id',account.user.id).order('created_at',{ascending:false}).limit(10);
    if(!plans.error)goals=activePlanGoals((plans.data??[]) as DevelopmentPlan[],account.user.id,person.summary,now);}
   proof=summarizeEvidenceClasses({evidence:person.evidence,completedSimulations:null,certificates:certificates.error?0:certificates.count??0});
   if(!person.profile)noPosition=true;
   else{
    targets=[...latestJobProfiles(person.profiles as JobProfile[]).values()].filter(p=>p.position_key!==person.profile!.position_key).sort((a,b)=>a.position_key.localeCompare(b.position_key));
    const goal=targets.find(p=>p.position_key===requested)??targets[0];
    if(!goal)noTargets=true;
    else{
     const catalog=await readCompetencyCatalogPort(session,org,{now});
     if(!catalog)notFound();
     const candidates=[...new Set([...TRAINING_ACTIVITIES,...PROFESSIONAL_ACTIVITIES].map(a=>a.key))].slice(0,500);
     const compared=[goal,...targets.filter(p=>p!==goal).slice(0,3)];
     view=careerLive(projectPositionRoutes({summary:person.summary,currentProfile:person.profile,targetProfiles:compared,candidateActivityKeys:candidates,catalog}),goal.position_key);
    }
   }
  }
 }catch(error){if((error as {digest?:string})?.digest)throw error;failed=true;}
 const practice=(key:string)=>'/role-training?'+(org?'organization_id='+encodeURIComponent(org)+'&':'')+'activity='+encodeURIComponent(key);
 return <LocalizedContent><main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p></header>
  {failed&&<p role="alert" className={styles.notice}>{t.error}</p>}
  {noPosition&&<p role="status" className={styles.card}>{t.noPosition}</p>}
  {noTargets&&<p role="status" className={styles.card}>{t.noTargets}</p>}
  {view&&<>
   <section className={styles.compass}>
    <div className={styles.card}><span className={styles.label}>{t.current}</span><strong>{positionTitle(view.currentPosition)}</strong><small>{t.currentHint}</small></div>
    <LineIcon kind="navigate"/>
    <div className={`${styles.card} ${styles.goal}`}><span className={styles.label}>{t.goal}</span><strong>{positionTitle(view.goal.positionKey)}</strong><small>{t.goalHint}</small>
     <small>{view.goal.ladder.stage?fill(t.stage,careerStepLabel(locale,view.goal.ladder.stage),careerStepLabel(locale,view.goal.ladder.nextStage)):fill(t.noStage,careerStepLabel(locale,view.goal.ladder.nextStage))}</small>
     {targets.length>1&&<form className={styles.picker}><label>{t.change}<select name="goal" defaultValue={view.goal.positionKey}>{targets.map(p=><option key={p.position_key} value={p.position_key}>{positionTitle(p.position_key)}</option>)}</select></label><Button variant="secondary" type="submit">{t.choose}</Button></form>}
    </div>
   </section>
   <section className={styles.split}>
    <div className={styles.card}><h2>{t.acquired}</h2>{view.goal.acquired.length?<ul className={styles.chips}>{view.goal.acquired.map(k=><li key={k}>{names[k]}</li>)}</ul>:<p className={styles.muted}>{t.noneAcquired}</p>}</div>
    <div className={styles.card}><h2>{t.pending}</h2>{view.goal.pending.length?<ul className={styles.gaps}>{view.goal.pending.map(p=><li key={p.key} data-state={p.state}>
     <span>{names[p.key]}</span><small>{t.states[p.state]} · {fill(t.level,p.currentLevel,p.targetExpected)}</small>
     <span className={styles.bar} aria-hidden="true"><i style={{width:`${Math.min(100,p.currentLevel/Math.max(1,p.targetExpected)*100)}%`}}/></span></li>)}</ul>:<p className={styles.muted}>{t.noPending}</p>}</div>
   </section>
   <section className={styles.card}><h2>{t.plan}</h2><p className={styles.muted}>{t.planHint}</p>
    <ol className={styles.plan}>{view.plan.map(step=><li key={step.window}><b>{fill(t.days,step.window)}</b>
     {step.competencies.length?<><ul className={styles.chips}>{step.competencies.map(k=><li key={k}>{names[k]}</li>)}</ul>
      {step.activities.length>0&&<ul className={styles.activities}>{step.activities.map(a=><li key={a}><Link prefetch={false} href={practice(a)}>{findTrainingActivity(a)?.title??a}</Link></li>)}</ul>}</>
     :<p className={styles.muted}>{t.planEmpty}</p>}</li>)}</ol>
    <p className={styles.muted}>{t.routeHint}</p>
   </section>
   {view.alternatives.length>0&&<section><h2 className={styles.h2}>{t.alternatives}</h2><div className={styles.altGrid}>{view.alternatives.map(a=>
    <Link prefetch={false} key={a.positionKey} href={'/mi-carrera?goal='+encodeURIComponent(a.positionKey)} className={styles.card}>
     <strong>{positionTitle(a.positionKey)}</strong><small>{fill(t.covered,a.counts.covered,a.acquired.length+a.pending.length)}</small></Link>)}</div></section>}
  </>}
  {goals.length>0&&<section className={styles.card}><h2>{t.agreedGoals}</h2><p className={styles.muted}>{t.agreedGoalsHint}</p>
   <ul className={styles.gaps}>{goals.map(g=><li key={g.planId+g.key} data-state={g.met?'covered':'gap_with_evidence'}><span>{names[g.key]}</span>
    <small>{fill(t.level,g.level,g.target)} · {g.met?t.goalMet:g.overdue?t.goalOverdue:t.goalOpen} · {new Intl.DateTimeFormat(locale,{dateStyle:'medium'}).format(new Date(g.dueAt))}</small>
    {!g.met&&<Link prefetch={false} href={practice(g.activity)}>{findTrainingActivity(g.activity)?.title??g.activity}</Link>}</li>)}</ul></section>}
  {proof&&<section className={styles.card} aria-label={t.proof}><h2>{t.proof}</h2><p className={styles.muted}>{t.proofHint}</p>
   <dl className={styles.classes}>{EVIDENCE_CLASS_ORDER.map(c=><div key={c} data-class={c}><dt>{t.classes[c].label}</dt>
    <dd><strong>{proof.counts[c]===null?<Link prefetch={false} href="/detroid">{t.seePrisma}</Link>:proof.counts[c]}</strong><small>{t.classes[c].hint}</small></dd></div>)}</dl>
   <p className={styles.muted}>{fill(t.cases,proof.skillProofCases)}</p>
  </section>}
  <nav className={styles.links}>{[{href:'/mi-evolucion',label:t.evolution,icon:'progress'},{href:'/pasaporte',label:t.passport,icon:'certificate'},{href:'/competencies',label:t.competencies,icon:'competency'},...(prismaExperienceEnabled()?[{href:'/detroid/experiencia',label:'Prisma',icon:'learning'}]:[]),...(conversationEnabled()?[{href:'/detroid/conversaciones',label:t.conversations,icon:'learning'}]:[]),...(challengesEnabled()?[{href:'/retos',label:t.challenges,icon:'competency'}]:[]),...(skillproofLinksEnabled()?[{href:'/skillproof',label:'SkillProof',icon:'certificate'}]:[]),...(naraCareerEnabled()?[{href:'/nara/desarrollo',label:'Nara',icon:'navigate'}]:[])].map(i=>
   <Link prefetch={false} key={i.href} href={i.href}><LineIcon kind={i.icon}/><span>{i.label}</span></Link>)}</nav>
  <footer className={styles.footnote}>{t.disclaimer}</footer>
 </main></LocalizedContent>;
}
