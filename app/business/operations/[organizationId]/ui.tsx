import Link from 'next/link';
import type {ReactNode} from 'react';
import s from './ops.module.css';
import type {Member} from '../../../../lib/business-operations/server';
import type {T} from '../../../../lib/business-operations/i18n';

export const MODULES=[['','nav.home'],['handoff','nav.handoff'],['processes','nav.processes'],['knowledge','nav.knowledge'],['onboarding','nav.onboarding'],['coverage','nav.coverage'],['pulse','nav.pulse']] as const;
export const base=(org:string)=>`/business/operations/${org}`;

export function Shell({org,company,active,t,title,children,search}:{org:string;company:string;active:string;t:T;title:string;children:ReactNode;search?:Record<string,string|string[]|undefined>}){
 const err=typeof search?.error==='string'?search.error:null,ok=search?.ok==='1';
 return <main className={s.shell}>
  <header className={s.header}><div><p className={s.eyebrow}>{t('brand')} · {company}</p><h1 className={s.title}>{title}</h1></div></header>
  <nav className={s.nav} aria-label={t('local.nav')}>
   {MODULES.map(([slug,key])=><Link key={slug} href={base(org)+(slug?'/'+slug:'')} aria-current={active===slug?'page':undefined}>{t(key)}</Link>)}
  </nav>
  {err&&<p role="alert" className={s.alert} data-tone="error">{t('error.'+err)}</p>}
  {ok&&<p role="status" className={s.alert} data-tone="ok">{t('ok')}</p>}
  {children}
 </main>;
}
export function Card({title,children,id}:{title?:string;children:ReactNode;id?:string}){return <section className={s.card} aria-labelledby={id}>{title&&<h2 id={id}>{title}</h2>}{children}</section>;}
export function Kpi({value,label}:{value:ReactNode;label:string}){return <div className={`${s.card} ${s.kpi}`}><strong>{value}</strong><span>{label}</span></div>;}
const TONE:Record<string,string>={overdue:'danger',blocked:'danger',rejected:'danger',high:'danger',stale:'warn',due_soon:'warn',incomplete:'warn',awaiting_approval:'warn',in_review:'warn',medium:'warn',cancelled:'neutral',archived:'neutral',none:'neutral',draft:'neutral',low:'neutral'};
export function Pill({value,t,prefix='status'}:{value:string;t:T;prefix?:string}){return <span className={s.pill} data-tone={TONE[value]}>{t(prefix+'.'+value)}</span>;}
export function Empty({t,text}:{t:T;text?:string}){return <p className={s.empty}>{text??t('common.empty')}</p>;}
export function Hidden({org,back,extra={}}:{org:string;back:string;extra?:Record<string,string>}){
 return <><input type="hidden" name="org" value={org}/><input type="hidden" name="back" value={back}/>{Object.entries(extra).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}</>;
}
export function MemberSelect({name,members,label,value,optional=true,t}:{name:string;members:Member[];label:string;value?:string|null;optional?:boolean;t:T}){
 return <label>{label}<select name={name} defaultValue={value??''} required={!optional}>
  {optional&&<option value="">{t('common.unassigned')}</option>}
  {members.map(m=><option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
 </select></label>;
}
export function fmtDate(v:string|null|undefined,locale:string){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString(locale==='en'?'en':'es-MX',{year:'numeric',month:'short',day:'numeric'});}
export {s};
