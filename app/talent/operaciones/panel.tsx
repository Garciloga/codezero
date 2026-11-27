'use client';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useLanguage} from '../../components/localization/provider';
import published from '../../../lib/position-curricula/published.json';
import {operationsCopy} from '../../../lib/talent/operations/copy';
import {canTransition} from '../../../lib/talent/core/pipeline';
import {APPLICATION_STAGES,type ApplicationStage} from '../../../lib/talent/core/types';
import type {Command,VacancyAction} from '../../../lib/talent/operations/commands';
import type {WorkspaceData,Vacancy} from '../../../lib/talent/operations/ui-types';
import styles from './panel.module.css';
import { Button } from "../../ui";

const empty:WorkspaceData={clients:[],accounts:[],vacancies:[],briefs:[],candidates:[],applications:[],audit:[],activities:[],truncated:false};
const blank={title:'',openings:'1',salary_min_cents:'',salary_max_cents:'',currency:'MXN',program_key:'',requirements:'',competencies:'',responsibilities:'',observableCriteria:''};
export default function OperationsPanel({organizationId,initialData,localeOverride}:{organizationId:string;initialData?:WorkspaceData;localeOverride?:string}){
 const {locale}=useLanguage(),t=operationsCopy(localeOverride??locale);
 const [data,setData]=useState(initialData??empty),[clientId,setClientId]=useState(''),[accountId,setAccountId]=useState(''),[contactId,setContactId]=useState('');
 const [vacancyId,setVacancyId]=useState(''),[draft,setDraft]=useState(blank),[evidence,setEvidence]=useState('');
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false);
 const pending=useRef<Command|null>(null),newId=useRef<string|null>(null),generation=useRef(0);
 const endpoint='/api/talent/operations/'+organizationId;
 const client=data.clients.find(c=>c.id===clientId),account=data.accounts.find(a=>a.id===(client?.crm_account_id??accountId));
 const vacancy=data.vacancies.find(v=>v.id===vacancyId),brief=data.briefs.find(b=>b.vacancy_id===vacancyId);
 function errorMessage(code:string){return code==='TALENT_VERSION_CONFLICT'?t.conflict:code==='TALENT_FORBIDDEN'?t.forbidden:code==='TALENT_DISABLED'?t.disabled:t.error;}
 function fail(code:string){
  setMessage(errorMessage(code));setFailed(true);
  if(code==='TALENT_FORBIDDEN'||code==='TALENT_DISABLED'){
   setData(empty);setClientId('');setVacancyId('');setDraft(blank);pending.current=null;newId.current=null;
  }
 }
 async function load(selected=clientId){
  const turn=++generation.current;
  const response=await fetch(endpoint+(selected?'?client='+encodeURIComponent(selected):''),{cache:'no-store'});
  const body=await response.json();if(!response.ok)throw Error(body.code);
  if(turn===generation.current)setData(body as WorkspaceData);
  return body as WorkspaceData;
 }
 useEffect(()=>{
  if(initialData)return;
  let active=true;setBusy(true);
  load('').catch(e=>{if(active){fail(e.message);}}).finally(()=>{if(active)setBusy(false);});
  return ()=>{active=false;generation.current++;};
  // Organization is the immutable route boundary. Dictionaries do not trigger data reloads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[organizationId]);
 async function selectClient(id:string){setClientId(id);setVacancyId('');setDraft(blank);setData(d=>({...empty,clients:d.clients,accounts:d.accounts}));newId.current=null;pending.current=null;setBusy(true);setMessage('');try{await load(id);}catch(e){fail((e as Error).message);}finally{setBusy(false);}}
 function fill(v:Vacancy,rows=data){const b=rows.briefs.find(item=>item.vacancy_id===v.id);setVacancyId(v.id);setEvidence('');setDraft({title:v.title,openings:String(v.openings),salary_min_cents:v.salary_min_cents==null?'':String(v.salary_min_cents),salary_max_cents:v.salary_max_cents==null?'':String(v.salary_max_cents),currency:v.currency,program_key:b?.program_key??'',requirements:b?.spec.requirements.join('\n')??'',competencies:b?.spec.competencies.join('\n')??'',responsibilities:b?.spec.responsibilities.join('\n')??'',observableCriteria:b?.spec.observableCriteria.join('\n')??''});pending.current=null;}
 async function send(input:Command){
  const fingerprint=(c:Command)=>JSON.stringify({...c,...('requestId' in c?{requestId:''}:{})});
  const command=pending.current&&fingerprint(pending.current)===fingerprint(input)?pending.current:input;
  setBusy(true);setMessage('');setFailed(false);pending.current=command;
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)});
   const result=await response.json();if(!response.ok)throw Error(result.code);
   const selected=command.action==='link_client'?result.clientId:clientId;
   if(command.action==='link_client')setClientId(selected);
   const refreshed=await load(selected);
   if(command.action==='vacancy'){
    const saved=refreshed.vacancies.find(v=>v.id===command.vacancyId);if(saved)fill(saved,refreshed);newId.current=null;
   }
   pending.current=null;setMessage(t.saved);
  }catch(e){fail((e as Error).message);}finally{setBusy(false);}
 }
 function vacancyCommand(operation:VacancyAction){
  const specKeys=['requirements','competencies','responsibilities','observableCriteria'] as const;
  const payload=operation==='create'||operation==='save'?{title:draft.title,openings:Number(draft.openings),salary_min_cents:draft.salary_min_cents===''?null:Number(draft.salary_min_cents),salary_max_cents:draft.salary_max_cents===''?null:Number(draft.salary_max_cents),currency:draft.currency,program_key:draft.program_key||null,spec:Object.fromEntries(specKeys.map(k=>[k,draft[k].split('\n').map(s=>s.trim()).filter(Boolean)]))}:
   operation==='authorize'?{evidence}:{};
  if(!vacancyId)newId.current??=crypto.randomUUID();
  const command={action:'vacancy',clientId,vacancyId:vacancyId||newId.current!,expectedVersion:vacancy?.version??0,requestId:crypto.randomUUID(),operation,payload} as Command;
  void send(command);
 }
 const label=(key:keyof typeof blank)=>({title:t.name,openings:t.openings,salary_min_cents:t.min,salary_max_cents:t.max,currency:t.currency,program_key:t.program,requirements:t.requirements,competencies:t.competencies,responsibilities:t.responsibilities,observableCriteria:t.observableCriteria})[key];
 return <main className={styles.panel} aria-busy={busy} lang={localeOverride??locale}>
  <h1>{t.title}</h1><nav className={styles.nav} aria-label={t.title}><a href="/inicio">{t.back}</a><a href="/talent/operaciones">{t.workspace}</a><a href={"/talent/empresa/"+organizationId}>Explorar talento por puesto</a><a href="#crm">{t.crm}</a><a href="#vacancies">{t.vacancies}</a><a href="#pipeline">{t.pipeline}</a></nav>
  <p>{t.separate}</p><p role={failed?'alert':'status'} aria-live="polite">{busy?t.loading:message}</p>
  {failed&&pending.current&&<Button variant="secondary" disabled={busy} onClick={()=>void send(pending.current!)}>{t.retry}</Button>}
  {data.truncated&&<p role="status">{t.truncated}</p>}
  <section className={styles.section}><h2>{t.clients}</h2>
   <label>{t.selectClient}<select value={clientId} disabled={busy} onChange={e=>void selectClient(e.target.value)}><option value="">—</option>{data.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   <form onSubmit={e=>{e.preventDefault();void send({action:'link_client',accountId,contactId:contactId||null});}}>
    <label>{t.account}<select required value={accountId} disabled={busy} onChange={e=>{setAccountId(e.target.value);setContactId('');}}><option value="">—</option>{data.accounts.filter(a=>a.can_operate).map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
    <label>{t.contact}<select value={contactId} disabled={busy} onChange={e=>setContactId(e.target.value)}><option value="">{t.none}</option>{data.accounts.find(a=>a.id===accountId)?.crm_contacts.map(c=><option value={c.id} key={c.id}>{c.full_name??c.id}</option>)}</select></label>
    <Button variant="secondary" type="submit" disabled={busy||!accountId}>{t.link}</Button>
   </form>
  </section>
  {client&&<>
   <section id="crm" className={styles.section}><h2>{t.crm} · {client.name}</h2><p>{t.stage}: {t.commercial[account?.stage as keyof typeof t.commercial]??'—'}</p>
    <p>{t.next}: {account?.next_step??'—'} · {account?.next_step_at?new Date(account.next_step_at).toLocaleString(locale):'—'}</p>
    {account?.can_operate&&<form onSubmit={(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const f=new FormData(e.currentTarget),at=String(f.get('at')??'');void send({action:'followup',accountId:client.crm_account_id,requestId:crypto.randomUUID(),body:String(f.get('body')??''),next:String(f.get('next')??''),at:at?new Date(at).toISOString():null});}}>
     <label>{t.note}<textarea name="body" required maxLength={2000}/></label><div className={styles.grid}><label>{t.next}<input name="next" maxLength={300}/></label><label>{t.date}<input name="at" type="datetime-local"/></label></div><Button variant="secondary" type="submit" disabled={busy}>{t.followup}</Button>
    </form>}
    <ul>{data.activities.map(a=><li key={a.id}>{a.body??t.crm} · <time dateTime={a.created_at}>{new Date(a.created_at).toLocaleString(locale)}</time></li>)}</ul>
   </section>
   <section id="vacancies" className={styles.section}><h2>{t.vacancies}</h2>
    <ul>{data.vacancies.map(v=><li key={v.id}><Button variant="secondary" disabled={busy} onClick={()=>fill(v)}>{v.title}</Button> · {t.phases[data.briefs.find(b=>b.vacancy_id===v.id)?.phase as keyof typeof t.phases]??v.status}</li>)}</ul>
    {account?.can_operate&&<Button variant="secondary" disabled={busy} onClick={()=>{setVacancyId('');setDraft(blank);pending.current=null;newId.current=null;}}>{t.newVacancy}</Button>}
    {(vacancy||account?.can_operate)&&<>
     <h3>{vacancy?.title??t.newVacancy}</h3>{brief&&<p>{t.phases[brief.phase as keyof typeof t.phases]} · v{vacancy?.version} · {t.responsible}: <span translate="no">{brief.responsible_id}</span></p>}
     <form onSubmit={e=>{e.preventDefault();vacancyCommand(vacancy?'save':'create');}}>
      <fieldset disabled={busy||!account?.can_operate||!!vacancy&&vacancy.status!=='draft'}><div className={styles.grid}>
       {(['title','openings','salary_min_cents','salary_max_cents','currency'] as const).map(k=><label key={k}>{label(k)}<input value={draft[k]} onChange={e=>setDraft(d=>({...d,[k]:e.target.value}))} required={['title','openings','currency'].includes(k)} type={['openings','salary_min_cents','salary_max_cents'].includes(k)?'number':'text'} min={k==='openings'?1:0} max={k==='openings'?500:undefined} maxLength={k==='title'?160:k==='currency'?3:undefined}/></label>)}
       <label>{t.program}<select value={draft.program_key} onChange={e=>setDraft(d=>({...d,program_key:e.target.value}))}><option value="">—</option>{published.map(p=><option key={p.key} value={p.key}>{p.title}</option>)}</select></label>
      </div><p>{t.lines}</p><div className={styles.grid}>{(['requirements','competencies','responsibilities','observableCriteria'] as const).map(k=><label key={k}>{label(k)}<textarea required maxLength={20040} value={draft[k]} onChange={e=>setDraft(d=>({...d,[k]:e.target.value}))}/></label>)}</div><Button variant="secondary" type="submit">{t.save}</Button></fieldset>
     </form>
     {vacancy&&<Button variant="secondary" disabled={busy} onClick={()=>{setBusy(true);void load().then(d=>{const v=d.vacancies.find(x=>x.id===vacancy.id);if(v)fill(v,d);}).catch(e=>{fail(e.message);}).finally(()=>setBusy(false));}}>{t.refresh}</Button>}
     {vacancy&&account?.can_operate&&<div className={styles.actions}>
      {brief?.phase==='draft'&&<Button variant="secondary" disabled={busy} onClick={()=>vacancyCommand('submit')}>{t.submit}</Button>}
      {brief?.phase==='review'&&<><Button variant="secondary" disabled={busy} onClick={()=>vacancyCommand('review')}>{t.review}</Button>{account.can_authorize&&<form onSubmit={e=>{e.preventDefault();vacancyCommand('authorize');}}><label>{t.evidence}<input disabled={busy} required minLength={5} maxLength={500} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label><Button variant="secondary" type="submit" disabled={busy}>{t.authorize}</Button></form>}</>}
      {brief?.phase==='authorized'&&<><Button variant="secondary" disabled={busy} onClick={()=>vacancyCommand('publish')}>{t.publish}</Button><Button variant="secondary" disabled={busy} onClick={()=>vacancyCommand('revoke')}>{t.revoke}</Button></>}
      {brief?.phase==='published'&&<Button variant="secondary" disabled={busy} onClick={()=>vacancyCommand('revoke')}>{t.revoke}</Button>}
      {brief&&brief.phase!=='closed'&&<Button variant="secondary" disabled={busy} onClick={()=>vacancyCommand('close')}>{t.close}</Button>}
     </div>}
    </>}
   </section>
   <section id="pipeline" className={styles.section}><h2>{t.pipeline}</h2>
    {account?.can_operate&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send({action:'apply',clientId,vacancyId:String(f.get('vacancy')),candidateId:String(f.get('candidate'))});}}>
     <label>{t.vacancy}<select required name="vacancy" aria-label={t.vacancy}><option value="">—</option>{data.vacancies.filter(v=>v.status==='open').map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
     <label>{t.candidate}<select required name="candidate" aria-label={t.candidate}><option value="">—</option>{data.candidates.map(c=><option key={c.candidate_id} value={c.candidate_id}>{c.full_name}</option>)}</select></label><Button variant="secondary" type="submit" disabled={busy}>{t.apply}</Button>
    </form>}
    <ul>{data.applications.map(a=><li key={a.id}>{data.candidates.find(c=>c.candidate_id===a.candidate_id)?.full_name??t.candidate} · {data.vacancies.find(v=>v.id===a.vacancy_id)?.title} · {t.stages[a.stage as ApplicationStage]}
     {account?.can_operate&&APPLICATION_STAGES.some(s=>canTransition(a.stage as ApplicationStage,s))&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void send({action:'move',clientId,applicationId:a.id,expectedVersion:a.version,requestId:crypto.randomUUID(),toStage:String(f.get('stage')) as ApplicationStage});}}><label>{t.stage}<select key={a.version} required defaultValue="" name="stage" aria-label={t.stage}><option value="">—</option>{APPLICATION_STAGES.filter(s=>canTransition(a.stage as ApplicationStage,s)).map(s=><option key={s} value={s}>{t.stages[s]}</option>)}</select></label><Button variant="secondary" type="submit" disabled={busy}>{t.move}</Button></form>}
    </li>)}</ul>{!data.applications.length&&<p>{t.empty}</p>}
   </section>
   <section className={styles.section}><h2>{t.audit}</h2><ul>{data.audit.map(a=>{const state=String(a.summary.phase??a.summary.status??'');const phase=({open:'published',on_hold:'published',filled:'closed',cancelled:'closed'} as Record<string,string>)[state]??state;return <li key={a.id}>{data.vacancies.find(v=>v.id===a.entity_id)?.title??client.name} · {t.phases[phase as keyof typeof t.phases]??t.saved} · <time dateTime={a.occurred_at}>{new Date(a.occurred_at).toLocaleString(locale)}</time></li>;})}</ul></section>
  </>}
 </main>;
}
