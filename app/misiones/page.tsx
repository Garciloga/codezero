import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {createServerSupabase} from '../../lib/supabase-server';
import {isUuid} from '../../lib/workspace-sandbox';
import {TRAINING_ACTIVITIES} from '../../lib/role-training-content';
import {PROFESSIONAL_ACTIVITIES} from '../../lib/professional-route-content';
import {COMPETENCIES,type CompetencyKey} from '../../lib/competency-matrix';
import type {Challenge} from '../../lib/evolution/challenge-bank';
import {applicationSummary,applyState,internalMissionsEnabled,missionError,missionStage,MISSION_ACTIVE_LIMIT,MISSION_ENTITLEMENT,RUBRIC_CRITERIA,type Application,type ApplicationMode} from '../../lib/evolution/mission-market';
import {localeContext} from '../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../lib/localization/shared';
import {missionCopy} from '../../lib/localization/mission-market';
import {fill} from '../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import styles from '../impacto/page.module.css';
import local from '../retos/page.module.css';
import { Button, DatePicker, Select, TextArea, TextField } from "../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Mercado de misiones · Garciloga',robots:{index:false,follow:false}};
const LEADERS=['owner','admin','manager','supervisor'];
const ASSIGNABLE=[...TRAINING_ACTIVITIES,...PROFESSIONAL_ACTIVITIES].filter(a=>['deliverable','project','capstone'].includes(a.kind));
type Mission=Challenge&{application_mode:ApplicationMode;real_context:string};
type Part={challenge_id:string;user_id:string;status:'invited'|'accepted'|'declined'|'withdrawn';responded_at:string|null;delivery_accepted_at:string|null};

/**
 * Mercado interno de misiones. Every read uses the user's session (RLS decides which missions, participants and
 * applications are visible). Writes go to POST /api/misiones. Delivery and validation reuse the existing practice
 * pipeline, so this page never creates evidence: it only shows the three states side by side.
 */
export default async function MissionsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!internalMissionsEnabled())notFound();
 const params=await searchParams;
 const account=await accountNavigation();if(!account)redirect('/login');
 const {locale}=await localeContext(),t=missionCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const requested=typeof params.organization_id==='string'?params.organization_id:account.organization?.organization_id??null;
 const org=requested&&isUuid(requested)?requested:null;
 const header=<header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p><p className={styles.badge}>{t.internal}</p></header>;
 if(!org)return <main className={`wrap ${styles.page}`} lang={locale}>{header}<p className={styles.card}>{t.noOrg}</p></main>;
 const supabase=await createServerSupabase();
 const [own,challenges,rows,apps,members]=await Promise.all([
  supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',account.user.id).eq('active',true).maybeSingle(),
  supabase.from('organization_challenges').select('id,organization_id,title,brief,requirements,activity_key,competencies,max_participants,team_mode,status,due_at,revision,application_mode,real_context').eq('organization_id',org).eq('application_mode','apply').order('created_at',{ascending:false}).limit(100),
  supabase.from('organization_challenge_participants').select('challenge_id,user_id,status,responded_at,delivery_accepted_at').eq('organization_id',org).limit(5000),
  supabase.from('organization_challenge_applications').select('challenge_id,user_id,motivation,status,created_at').eq('organization_id',org).limit(5000),
  supabase.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('active',true).order('display_name').limit(500),
 ]);
 if(!own.data)notFound();
 // The module is included in the Enterprise base seat: the server decides with the existing entitlement guard (fails closed).
 const access=await supabase.rpc('has_module_access',{p_org:org,p_entitlement:MISSION_ENTITLEMENT});
 if(access.data!==true)return <main className={`wrap ${styles.page}`} lang={locale}>{header}<p role="status" className={styles.card}>{t.notIncluded}</p></main>;
 const list=(challenges.data??[]) as Mission[],parts=(rows.data??[]) as Part[],applications=(apps.data??[]) as Application[];
 // Stage inputs come from the existing practice pipeline; RLS limits rows to people this viewer may see.
 const keys=[...new Set(list.map(c=>c.activity_key))];
 const [subs,reviews,catalog]=keys.length?await Promise.all([
  supabase.from('learning_practice_submissions').select('user_id,activity_id,created_at').eq('organization_id',org).limit(5000),
  supabase.from('learning_evidence_history').select('user_id,activity_key,review_source,critical_errors,observed_at,competency_scores').eq('organization_id',org).in('activity_key',keys).limit(5000),
  supabase.from('learning_activity_catalog').select('id,content_key').in('content_key',keys),
 ]):[{data:[]},{data:[]},{data:[]}];
 const keyOf=new Map(((catalog.data??[]) as {id:number;content_key:string}[]).map(c=>[c.id,c.content_key]));
 const submissions=((subs.data??[]) as {user_id:string;activity_id:number;created_at:string}[]).flatMap(r=>keyOf.has(r.activity_id)?[{user_id:r.user_id,activity_key:keyOf.get(r.activity_id)!,created_at:r.created_at}]:[]);
 const history=(reviews.data??[]) as {user_id:string;activity_key:string;review_source:'auto'|'self'|'manager'|'admin';critical_errors:string[];observed_at:string;competency_scores:Partial<Record<CompetencyKey,number>>}[];
 const failed=[challenges,rows,apps,members].some(r=>r.error);
 const role=own.data.role as string,leader=LEADERS.includes(role);
 const nameOf=(id:string)=>(members.data??[]).find(m=>m.user_id===id)?.display_name??'—';
 const stageOf=(c:Mission,p:Part)=>missionStage({userId:p.user_id,activityKey:c.activity_key,assignedAt:p.responded_at,deliveryAcceptedAt:p.delivery_accepted_at,submissions,history});
 const date=(d:string|null)=>d?new Intl.DateTimeFormat(lang,{dateStyle:'medium'}).format(new Date(d)):t.noDue;
 const notice=typeof params.error==='string'?t.errors[missionError(params.error)]:typeof params.done==='string'?t.done[params.done]:null;
 const practice=(c:Mission)=>`/role-training?organization_id=${encodeURIComponent(org)}&activity=${encodeURIComponent(c.activity_key)}`;
 const review=`/role-training/review?organization_id=${encodeURIComponent(org)}`;
 const seatsLeft=(c:Mission)=>Math.max(0,c.max_participants-parts.filter(p=>p.challenge_id===c.id&&(p.status==='invited'||p.status==='accepted')).length);
 const Hidden=({c}:{c?:Mission})=><><input type="hidden" name="organization_id" value={org}/>{c&&<><input type="hidden" name="id" value={c.id}/><input type="hidden" name="revision" value={c.revision}/></>}</>;
 const Post=({c,action,children,extra}:{c:Mission;action:string;children:React.ReactNode;extra?:Record<string,string>})=><form method="post" action="/api/misiones"><Hidden c={c}/><input type="hidden" name="action" value={action}/>
  {Object.entries(extra??{}).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<Button variant="secondary" type="submit">{children}</Button></form>;
 const Rubric=()=><details><summary>{t.rubricTitle}</summary><ul className={styles.support}>{RUBRIC_CRITERIA.map(k=><li key={k}>{t.rubric[k]}</li>)}</ul><p className={styles.muted}>{t.rubricNote}</p></details>;
 const Card=({c,children}:{c:Mission;children?:React.ReactNode})=><article className={styles.card} data-status={c.status}>
  <div className={styles.row}><h2>{c.title}</h2><span className={styles.badge}>{t.challengeStatus[c.status]}</span></div>
  <p>{c.brief}</p>
  {c.real_context&&<p className={styles.muted}><b>{t.realContext}:</b> {c.real_context}</p>}
  {c.requirements&&<p className={styles.muted}><b>{t.requirements}:</b> {c.requirements}</p>}
  <ul className={local.chips} aria-label={t.competencies}>{c.competencies.filter(k=>Object.hasOwn(COMPETENCIES,k)).map(k=><li key={k}>{names[k as CompetencyKey]}</li>)}</ul>
  <p className={styles.muted}>{t.due}: {date(c.due_at)} · {fill(t.seats,seatsLeft(c))}</p>{children}</article>;
 const myParts=parts.filter(p=>p.user_id===account.user.id&&p.status==='accepted');
 const myApps=applications.filter(a=>a.user_id===account.user.id);
 return <main className={`wrap ${styles.page}`} lang={locale}>
  {header}
  {failed&&<p role="alert" className={styles.notice}>{t.errors.UNAVAILABLE}</p>}
  {notice&&<p role={params.error?'alert':'status'} className={params.error?styles.notice:styles.badge}>{notice}</p>}
  {myParts.length>0&&<section><h2 className={local.h2}>{t.mine}</h2><div className={local.grid}>{myParts.map(p=>{const c=list.find(x=>x.id===p.challenge_id);if(!c)return null;const stage=stageOf(c,p);return <Card key={c.id} c={c}>
   <p><span className={styles.badge}>{t.stages[stage]}</span></p><p className={styles.muted}>{t.stageHelp[stage]}</p><Rubric/>
   <div className={local.actions}>{stage!=='completed'&&stage!=='validated'&&<Link className="btn" prefetch={false} href={practice(c)}>{t.practice}</Link>}<Link prefetch={false} href="/mi-carrera">{t.career}</Link></div></Card>;})}</div></section>}
  {myApps.length>0&&<section><h2 className={local.h2}>{t.myApplications}</h2><div className={local.grid}>{myApps.map(a=>{const c=list.find(x=>x.id===a.challenge_id);if(!c)return null;return <Card key={c.id} c={c}>
   <p><span className={styles.badge}>{t.applicationStatuses[a.status]}</span></p>{a.status==='declined'&&<p className={styles.muted}>{t.declinedNote}</p>}
   {a.status==='pending'&&<Post c={c} action="withdraw_application">{t.withdrawApplication}</Post>}</Card>;})}</div></section>}
  <section><h2 className={local.h2}>{t.open}</h2>{list.filter(c=>c.status==='open').length?<div className={local.grid}>{list.filter(c=>c.status==='open').map(c=>{
   const state=applyState({role,mode:c.application_mode,challengeStatus:c.status,participates:parts.some(p=>p.challenge_id===c.id&&p.user_id===account.user.id),application:applications.find(a=>a.challenge_id===c.id&&a.user_id===account.user.id)?.status??null});
   return <Card key={c.id} c={c}><Rubric/>
    {state==='can_apply'&&<form method="post" action="/api/misiones" className={local.form}><Hidden c={c}/><input type="hidden" name="action" value="apply"/>
     <TextArea label={t.motivation} name="motivation" maxLength={500} minLength={10} isRequired rows={3} />
     <p className={styles.muted}>{fill(t.limitHint,MISSION_ACTIVE_LIMIT)}</p><Button type="submit">{t.apply}</Button></form>}
    {state==='applied'&&<p className={styles.badge}>{t.applied}</p>}{state==='participating'&&<p className={styles.badge}>{t.participating}</p>}{state==='declined'&&<p className={styles.muted}>{t.declinedNote}</p>}</Card>;})}</div>:<p className={styles.muted}>{t.empty}</p>}</section>
  {leader&&<section className={local.manage}><h2 className={local.h2}>{t.manage}</h2>
   <details className={styles.card}><summary>{t.create}</summary>
    <form method="post" action="/api/misiones" className={local.form}><Hidden/><input type="hidden" name="action" value="save"/><input type="hidden" name="revision" value="0"/>
     <TextField label={t.fTitle} name="title" maxLength={120} minLength={3} isRequired />
     <TextArea label={t.fBrief} name="brief" maxLength={2000} minLength={10} isRequired rows={3} />
     <TextArea label={t.fContext} name="context" maxLength={2000} rows={3} />
     <TextArea label={t.fRequirements} name="requirements" maxLength={2000} rows={2} />
     <Select label={t.fActivity} name="activity" mark="required" options={[...ASSIGNABLE.map((a) => ({ id: String(a.key), label: String(a.title) }))]} />
     <fieldset><legend>{t.fCompetencies}</legend><div className={local.checks}>{(Object.keys(COMPETENCIES) as CompetencyKey[]).map(k=><label key={k}><input type="checkbox" name="competencies" value={k}/>{names[k]}</label>)}</div></fieldset>
     <label>{t.fMode}<select name="mode" defaultValue="apply"><option value="apply">{t.modeApply}</option><option value="invite">{t.modeInvite}</option></select></label>
     <TextField label={t.fMax} name="max" defaultValue={String(3)} isRequired inputMode="numeric" />
     <DatePicker label={t.fDue} name="due" />
     <Button type="submit">{t.save}</Button></form></details>
   <div className={local.grid}>{list.map(c=>{const s=applicationSummary(c.id,applications);const pending=applications.filter(a=>a.challenge_id===c.id&&a.status==='pending');
    const accepted=parts.filter(p=>p.challenge_id===c.id&&p.status==='accepted');return <Card key={c.id} c={c}>
     <p className={styles.muted}>{fill(t.applicantSummary,s.pending,s.selected,s.declined)}</p>
     <div className={local.actions}>{c.status!=='closed'&&<Post c={c} action={c.status==='draft'?'open':'close'}>{c.status==='draft'?t.publish:t.close}</Post>}</div>
     {c.status==='open'&&<details><summary>{t.applicants}</summary>{pending.length?<ul className={styles.support}>{pending.map(a=><li key={a.user_id}>
      <b translate="no">{nameOf(a.user_id)}</b> — <small>{a.motivation}</small>
      <div className={local.actions}><Post c={c} action="decide" extra={{user:a.user_id,decision:'select'}}>{t.select}</Post><Post c={c} action="decide" extra={{user:a.user_id,decision:'decline'}}>{t.decline}</Post></div></li>)}</ul>:<p className={styles.muted}>{t.noApplicants}</p>}</details>}
     {accepted.length>0&&<details><summary>{t.participants}</summary><ul className={styles.support}>{accepted.map(p=>{const stage=stageOf(c,p);return <li key={p.user_id}>
      <b translate="no">{nameOf(p.user_id)}</b> · <small>{t.stages[stage]}</small>
      <div className={local.actions}>{stage==='presented'&&<Post c={c} action="accept_delivery" extra={{user:p.user_id}}>{t.acceptDelivery}</Post>}
       {stage!=='not_started'&&<Link prefetch={false} href={review}>{t.reviewRubric}</Link>}</div></li>;})}</ul></details>}
    </Card>;})}</div>
  </section>}
  <footer className={styles.footnote}><p>{t.evidence}</p><Link prefetch={false} href={`/retos?organization_id=${encodeURIComponent(org)}`}>{t.challengesLink}</Link></footer>
 </main>;
}
