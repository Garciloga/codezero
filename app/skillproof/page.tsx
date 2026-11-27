import {notFound,redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import {createServerSupabase} from '../../lib/supabase-server';
import type {CompetencyEvidence,CompetencyKey} from '../../lib/competency-matrix';
import {eligibleCompetencies,proofError,REVIEW_REASONS,skillproofLinksEnabled} from '../../lib/evolution/skillproof/proofs';
import {localeContext} from '../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../lib/localization/shared';
import {skillproofCopy} from '../../lib/localization/skillproof';
import {fill} from '../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import ShareToken from './share-token';
import styles from '../impacto/page.module.css';
import local from '../retos/page.module.css';
import { Button, Select } from "../ui";

export const dynamic='force-dynamic';
export const metadata={title:'SkillProof · Garciloga',robots:{index:false,follow:false}};
type Proof={id:string;organization_id:string;subject_id:string;competency:CompetencyKey;evidence_ids:string[];status:'pending'|'approved'|'rejected'|'revoked';revision:number;requested_at:string;decided_at:string|null};
type Link={id:string;proof_id:string;expires_at:string;revoked_at:string|null;created_at:string};

export default async function SkillProofPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!skillproofLinksEnabled())notFound();
 const params=await searchParams;
 const account=await accountNavigation();if(!account)redirect('/login');
 const {locale}=await localeContext(),t=skillproofCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const org=account.organization?.organization_id??null;
 const header=<header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p><p className={styles.badge}>{t.classes}</p></header>;
 if(!org)return <main className={`wrap ${styles.page}`} lang={locale}>{header}<p className={styles.card}>{t.noOrg}</p></main>;
 // All reads use the user's session: RLS limits evidence, proofs and links to what this person may see.
 const supabase=await createServerSupabase(),me=account.user.id;
 const [evidence,proofs,links,members]=await Promise.all([
  supabase.from('learning_evidence_history').select('id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,reviewed_by,observed_at,critical_errors').eq('user_id',me).eq('organization_id',org).limit(5000),
  supabase.from('skillproof_proofs').select('id,organization_id,subject_id,competency,evidence_ids,status,revision,requested_at,decided_at').eq('organization_id',org).order('requested_at',{ascending:false}).limit(500),
  supabase.from('skillproof_links').select('id,proof_id,expires_at,revoked_at,created_at').order('created_at',{ascending:false}).limit(200),
  supabase.from('organization_memberships').select('user_id,display_name').eq('organization_id',org).limit(5000),
 ]);
 const failed=[evidence,proofs,links,members].some(r=>r.error);
 const all=(proofs.data??[]) as Proof[],mine=all.filter(p=>p.subject_id===me),others=all.filter(p=>p.subject_id!==me&&['pending','approved'].includes(p.status));
 const active=new Set(mine.filter(p=>['pending','approved'].includes(p.status)).map(p=>p.competency));
 const eligible=failed?[]:eligibleCompetencies((evidence.data??[]) as (CompetencyEvidence&{reviewed_by:string|null})[],me,org).filter(e=>!active.has(e.key));
 const name=(id:string)=>(members.data??[]).find(m=>m.user_id===id)?.display_name??'—';
 const date=(d:string|null)=>d?new Intl.DateTimeFormat(lang,{dateStyle:'medium'}).format(new Date(d)):'—';
 const now=Date.now();
 const notice=typeof params.error==='string'?t.errors[proofError(params.error)]:typeof params.done==='string'?t.done[params.done]:null;
 const Btn=({fields,label}:{fields:Record<string,string|number>;label:string})=><form method="post" action="/api/skillproof">{Object.entries(fields).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<Button variant="secondary" type="submit">{label}</Button></form>;
 return <main className={`wrap ${styles.page}`} lang={locale}>
  {header}
  <ShareToken title={t.newLink} hint={t.newLinkHint} copy={t.copy}/>
  {failed&&<p role="alert" className={styles.notice}>{t.errors.UNAVAILABLE}</p>}
  {notice&&<p role={params.error?'alert':'status'} className={params.error?styles.notice:styles.badge}>{notice}</p>}
  <section className={styles.card}><h2>{t.eligible}</h2><p className={styles.muted}>{t.eligibleHint}</p>
   {eligible.length?<ul className={local.grid} style={{listStyle:'none',padding:0}}>{eligible.map(e=><li key={e.key} className={styles.card}><b>{names[e.key]}</b><small className={styles.muted}>{fill(t.cases,e.cases)}</small>
    <form method="post" action="/api/skillproof"><input type="hidden" name="action" value="request"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="competency" value={e.key}/>
     {e.evidenceIds.map(id=><input key={id} type="hidden" name="evidence" value={id}/>)}<Button variant="secondary" type="submit">{t.request}</Button></form></li>)}</ul>:<p className={styles.muted}>{t.noEligible}</p>}
  </section>
  <section><h2 className={local.h2}>{t.mine}</h2>{mine.length?<div className={local.grid}>{mine.map(p=>{const ls=((links.data??[]) as Link[]).filter(l=>l.proof_id===p.id);return <article key={p.id} className={styles.card} data-status={p.status}>
   <div className={styles.row}><h2>{names[p.competency]??p.competency}</h2><span className={styles.badge}>{t.status[p.status]}</span></div>
   <p className={styles.muted}>{t.requested}: {date(p.requested_at)}{p.decided_at?` · ${t.decided}: ${date(p.decided_at)}`:''}</p>
   {p.status==='approved'&&<form method="post" action="/api/skillproof" className={local.actions}><input type="hidden" name="action" value="link"/><input type="hidden" name="proof_id" value={p.id}/>
    <Select label={t.expires} labelHidden name="days" defaultValue="30" options={[...[7,30,90].map((d) => ({ id: String(d), label: String(fill(t.days,d)) }))]} />
    <label className={local.inline}><input type="checkbox" name="show_holder"/>{t.showHolder}</label><Button variant="secondary" type="submit">{t.share}</Button></form>}
   {ls.length>0&&<><h3>{t.links}</h3><ul className={styles.support}>{ls.map(l=><li key={l.id}>{l.revoked_at?t.linkRevoked:Date.parse(l.expires_at)<=now?t.linkExpired:`${t.expires}: ${date(l.expires_at)}`}
    {!l.revoked_at&&Date.parse(l.expires_at)>now&&<Btn fields={{action:'revoke_link',link_id:l.id}} label={t.revokeLink}/>}</li>)}</ul></>}
  </article>;})}</div>:<p className={styles.muted}>{t.none}</p>}</section>
  {others.length>0&&<section><h2 className={local.h2}>{t.review}</h2><p className={styles.muted}>{t.reviewHint}</p><div className={local.grid}>{others.map(p=><article key={p.id} className={styles.card}>
   <div className={styles.row}><h2 translate="no">{name(p.subject_id)}</h2><span className={styles.badge}>{t.status[p.status]}</span></div>
   <p><b>{names[p.competency]??p.competency}</b> · {fill(t.cases,p.evidence_ids.length)}</p>
   <form method="post" action="/api/skillproof" className={local.form}><input type="hidden" name="action" value="review"/><input type="hidden" name="proof_id" value={p.id}/><input type="hidden" name="revision" value={p.revision}/>
    <Select label={t.reason} name="reason" options={[...REVIEW_REASONS.map((r) => ({ id: String(r), label: String(t.reasons[r]) }))]} />
    <div className={local.actions}>{(p.status==='pending'?['approve','reject']:['revoke']).map(d=><Button variant="secondary" type="submit" key={d} name="decision" value={d}>{d==='approve'?t.approve:d==='reject'?t.reject:t.revoke}</Button>)}</div>
   </form></article>)}</div></section>}
 </main>;
}
