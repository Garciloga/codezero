import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {createServerSupabase} from '../../lib/supabase-server';
import {isUuid} from '../../lib/workspace-sandbox';
import {TRAINING_ACTIVITIES} from '../../lib/role-training-content';
import {PROFESSIONAL_ACTIVITIES} from '../../lib/professional-route-content';
import {COMPETENCIES,type CompetencyKey} from '../../lib/competency-matrix';
import {challengeSummary,challengesEnabled,challengeError,deliveryState,RECOGNITIONS,type Challenge,type Participation} from '../../lib/evolution/challenge-bank';
import {localeContext} from '../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../lib/localization/shared';
import {challengeCopy} from '../../lib/localization/challenge-bank';
import {fill} from '../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import styles from '../impacto/page.module.css';
import local from './page.module.css';
import { Button, DatePicker, Select, TextArea, TextField } from "../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Banco de retos · Garciloga',robots:{index:false,follow:false}};
const LEADERS=['owner','admin','manager','supervisor'];
const ASSIGNABLE=[...TRAINING_ACTIVITIES,...PROFESSIONAL_ACTIVITIES].filter(a=>['deliverable','project','capstone'].includes(a.kind));

export default async function ChallengesPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!challengesEnabled())notFound();
 const params=await searchParams;
 const account=await accountNavigation();if(!account)redirect('/login');
 const {locale}=await localeContext(),t=challengeCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const requested=typeof params.organization_id==='string'?params.organization_id:account.organization?.organization_id??null;
 const org=requested&&isUuid(requested)?requested:null;
 const header=<header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p><p className={styles.badge}>{t.internal}</p></header>;
 if(!org)return <main className={`wrap ${styles.page}`} lang={locale}>{header}<p className={styles.card}>{t.noOrg}</p></main>;
 // Reads use the user's session only: RLS decides which challenges, participants and members are visible.
 const supabase=await createServerSupabase();
 const [own,challenges,rows,members]=await Promise.all([
  supabase.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',account.user.id).eq('active',true).maybeSingle(),
  supabase.from('organization_challenges').select('id,organization_id,title,brief,requirements,activity_key,competencies,max_participants,team_mode,status,due_at,revision').eq('organization_id',org).order('created_at',{ascending:false}).limit(100),
  supabase.from('organization_challenge_participants').select('challenge_id,user_id,team_label,status,recognition').eq('organization_id',org).limit(5000),
  supabase.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).eq('active',true).neq('user_id',account.user.id).order('display_name').limit(500),
 ]);
 if(!own.data)notFound();
 // Delivery tracking reuses the practice pipeline; RLS limits rows to people this viewer may see.
 const keys=[...new Set(((challenges.data??[]) as Challenge[]).map(c=>c.activity_key))];
 const [subs,reviews,catalog]=keys.length?await Promise.all([
  supabase.from('learning_practice_submissions').select('user_id,activity_id').eq('organization_id',org).limit(5000),
  supabase.from('learning_evidence_history').select('user_id,activity_key,review_source').eq('organization_id',org).in('activity_key',keys).limit(5000),
  supabase.from('learning_activity_catalog').select('id,content_key').in('content_key',keys),
 ]):[{data:[]},{data:[]},{data:[]}];
 const keyOf=new Map(((catalog.data??[]) as {id:number;content_key:string}[]).map(c=>[c.id,c.content_key]));
 const submissions=((subs.data??[]) as {user_id:string;activity_id:number}[]).flatMap(r=>keyOf.has(r.activity_id)?[{user_id:r.user_id,activity_key:keyOf.get(r.activity_id)!}]:[]);
 const reviewed=(reviews.data??[]) as {user_id:string;activity_key:string;review_source:string}[];
 const failed=[challenges,rows,members].some(r=>r.error);
 const leader=LEADERS.includes(own.data.role);
 const list=(challenges.data??[]) as Challenge[],parts=(rows.data??[]) as Participation[];
 const mine=parts.filter(p=>p.user_id===account.user.id);
 const date=(d:string|null)=>d?new Intl.DateTimeFormat(lang,{dateStyle:'medium'}).format(new Date(d)):t.noDue;
 const notice=typeof params.error==='string'?t.errors[challengeError(params.error)]:typeof params.done==='string'?t.done[params.done]:null;
 const practice=(c:Challenge)=>`/role-training?organization_id=${encodeURIComponent(org)}&activity=${encodeURIComponent(c.activity_key)}`;
 const Hidden=({c}:{c?:Challenge})=><><input type="hidden" name="organization_id" value={org}/>{c&&<><input type="hidden" name="id" value={c.id}/><input type="hidden" name="revision" value={c.revision}/></>}</>;
 const Card=({c,children}:{c:Challenge;children?:React.ReactNode})=><article className={styles.card} data-status={c.status}>
  <div className={styles.row}><h2>{c.title}</h2><span className={styles.badge}>{t.challengeStatus[c.status]} · {c.team_mode?t.team:t.solo}</span></div>
  <p>{c.brief}</p>{c.requirements&&<p className={styles.muted}><b>{t.requirements}:</b> {c.requirements}</p>}
  <ul className={local.chips} aria-label={t.competencies}>{c.competencies.filter(k=>Object.hasOwn(COMPETENCIES,k)).map(k=><li key={k}>{names[k as CompetencyKey]}</li>)}</ul>
  <p className={styles.muted}>{t.due}: {date(c.due_at)} · {fill(t.seats,challengeSummary(c,parts).seatsLeft)}</p>{children}</article>;
 return <main className={`wrap ${styles.page}`} lang={locale}>
  {header}
  {failed&&<p role="alert" className={styles.notice}>{t.errors.UNAVAILABLE}</p>}
  {notice&&<p role={params.error?'alert':'status'} className={params.error?styles.notice:styles.badge}>{notice}</p>}
  {mine.length>0&&<section><h2 className={local.h2}>{t.mine}</h2><div className={local.grid}>{mine.map(p=>{const c=list.find(x=>x.id===p.challenge_id);if(!c)return null;return <Card key={c.id} c={c}>
   <p><span className={styles.badge}>{t.statuses[p.status]}{p.team_label?` · ${p.team_label}`:''}</span></p>
   {p.recognition&&<p className={styles.badge}>★ {t.yourRecognition}: {t.recognitions[p.recognition]}</p>}
   <div className={local.actions}>
    {p.status==='accepted'&&<Link className="btn" prefetch={false} href={practice(c)}>{t.practice}</Link>}
    <Link prefetch={false} href="/mi-carrera">{t.career}</Link>
    {c.status==='open'&&(p.status==='invited'?['accepted','declined']:p.status==='accepted'?['withdrawn']:[]).map(r=><form key={r} method="post" action="/api/retos"><Hidden c={c}/><input type="hidden" name="action" value="respond"/><input type="hidden" name="response" value={r}/>
     <Button variant="secondary" type="submit">{r==='accepted'?t.accept:r==='declined'?t.decline:t.withdraw}</Button></form>)}
   </div></Card>;})}</div></section>}
  <section><h2 className={local.h2}>{t.open}</h2>{list.filter(c=>c.status==='open').length?<div className={local.grid}>{list.filter(c=>c.status==='open').map(c=><Card key={c.id} c={c}/>)}</div>:<p className={styles.muted}>{t.empty}</p>}</section>
  {leader&&<section className={local.manage}><h2 className={local.h2}>{t.manage}</h2>
   <details className={styles.card}><summary>{t.create}</summary>
    <form method="post" action="/api/retos" className={local.form}><Hidden/><input type="hidden" name="action" value="save"/><input type="hidden" name="revision" value="0"/>
     <TextField label={t.fTitle} name="title" maxLength={120} minLength={3} isRequired />
     <TextArea label={t.fBrief} name="brief" maxLength={2000} minLength={10} isRequired rows={3} />
     <TextArea label={t.fRequirements} name="requirements" maxLength={2000} rows={2} />
     <Select label={t.fActivity} name="activity" mark="required" options={[...ASSIGNABLE.map((a) => ({ id: String(a.key), label: String(a.title) }))]} />
     <fieldset><legend>{t.fCompetencies}</legend><div className={local.checks}>{(Object.keys(COMPETENCIES) as CompetencyKey[]).map(k=><label key={k}><input type="checkbox" name="competencies" value={k}/>{names[k]}</label>)}</div></fieldset>
     <TextField label={t.fMax} name="max" defaultValue={String(10)} isRequired inputMode="numeric" />
     <label className={local.inline}><input type="checkbox" name="team_mode"/>{t.fTeam}</label>
     <DatePicker label={t.fDue} name="due" />
     <Button type="submit">{t.save}</Button></form></details>
   <div className={local.grid}>{list.map(c=>{const s=challengeSummary(c,parts);return <Card key={c.id} c={c}>
    <p className={styles.muted}>{fill(t.summary,s.accepted,s.invited,s.declined)}</p>
    <div className={local.actions}>{c.status!=='closed'&&<form method="post" action="/api/retos"><Hidden c={c}/><input type="hidden" name="action" value={c.status==='draft'?'open':'close'}/><Button variant="secondary" type="submit">{c.status==='draft'?t.publish:t.close}</Button></form>}</div>
    {parts.some(p=>p.challenge_id===c.id&&p.status==='accepted')&&<details><summary>{t.participants}</summary><ul className={styles.support}>{parts.filter(p=>p.challenge_id===c.id&&p.status==='accepted').map(p=><li key={p.user_id}>
     <b translate="no">{(members.data??[]).find(m=>m.user_id===p.user_id)?.display_name??'—'}</b> · <small>{t.delivery[deliveryState(p.user_id,c.activity_key,submissions,reviewed)]}</small>
     {p.recognition?<span className={styles.badge}>★ {t.recognitions[p.recognition]}</span>:<form method="post" action="/api/retos" className={local.actions}><Hidden c={c}/><input type="hidden" name="action" value="recognize"/><input type="hidden" name="user" value={p.user_id}/>
      <Select label={t.recognize} labelHidden name="recognition" options={[...RECOGNITIONS.map((r) => ({ id: String(r), label: String(t.recognitions[r]) }))]} /><Button variant="secondary" type="submit">{t.recognize}</Button></form>}</li>)}</ul></details>}
    {c.status==='open'&&(members.data??[]).length>0&&<details><summary>{t.invite}</summary><form method="post" action="/api/retos" className={local.form}><Hidden c={c}/><input type="hidden" name="action" value="invite"/>
     <p className={styles.muted}>{t.inviteHint}</p>
     <div className={local.checks}>{(members.data??[]).filter(m=>!parts.some(p=>p.challenge_id===c.id&&p.user_id===m.user_id)).map(m=><label key={m.user_id} translate="no"><input type="checkbox" name="users" value={m.user_id}/>{m.display_name}</label>)}</div>
     {c.team_mode&&<TextField label={t.teamLabel} name="team" maxLength={60} />}
     <Button variant="secondary" type="submit">{t.invite}</Button></form></details>}
   </Card>;})}</div>
  </section>}
  <footer className={styles.footnote}>{t.evidence}</footer>
 </main>;
}
