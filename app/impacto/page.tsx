import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LineIcon from '../components/line-icon';
import {accountNavigation} from '../../lib/organization-server';
import {isUuid} from '../../lib/workspace-sandbox';
import {COMPETENCIES,type CompetencyKey} from '../../lib/competency-matrix';
import {suggestedUnits} from '../../lib/role-training-content';
import {impactCenterEnabled,parseInterventions,simulateTalent,MIN_GROUP,type CoverageCell} from '../../lib/evolution/impact-center';
import {loadImpactCenter} from '../../lib/evolution/impact-server';
import {trailingMonths} from '../../lib/evolution/monthly-evolution';
import {localeContext} from '../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../lib/localization/shared';
import {impactCopy} from '../../lib/localization/impact-center';
import {fill} from '../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import styles from './page.module.css';
import { Button } from "../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Centro de impacto · Garciloga',robots:{index:false,follow:false}};
const KEYS=Object.keys(COMPETENCIES) as CompetencyKey[];
const level=(c:CoverageCell)=>'suppressed' in c||!c.expectedPeople?null:Math.min(4,Math.floor(c.meeting/c.expectedPeople*4));

export default async function ImpactPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!impactCenterEnabled())notFound();
 const params=await searchParams;
 const account=await accountNavigation();if(!account)redirect('/login');
 const {locale}=await localeContext(),t=impactCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const requested=typeof params.organization_id==='string'?params.organization_id:account.organization?.organization_id??null;
 const org=requested&&isUuid(requested)?requested:null;
 const range=trailingMonths(new Date(),6);
 // Scenario inputs live only in the URL (never persisted); parsed with the same bounded parser.
 const simParams=(s:'a'|'b')=>parseInterventions(KEYS.map(k=>{const v=params[`${s}_${k}`];return typeof v==='string'&&v?`${k}:${v}`:'';}).filter(Boolean).join(','));
 let data=null,failed=false;
 const by=params.by==='team'?'team':'position';
 if(org){try{data=await loadImpactCenter(org,range,new Date(),by);}catch{failed=true;}}
 const personal=<section className={styles.card}><h2>{t.employeeTitle}</h2><p className={styles.muted}>{org?t.employeeBody:t.noOrg}</p>
  <div className={styles.links}><Link prefetch={false} href="/mi-evolucion"><LineIcon kind="progress"/>{t.evolution}</Link><Link prefetch={false} href="/mi-carrera"><LineIcon kind="navigate"/>{t.career}</Link></div></section>;
 const header=<header className={styles.hero}><p className={styles.eyebrow}>{t.eyebrow}</p><h1>{t.title}</h1><p>{t.intro}</p></header>;
 if(failed)return <main className={`wrap ${styles.page}`} lang={locale}>{header}<p role="alert" className={styles.notice}>{t.error}</p></main>;
 if(!data)return <main className={`wrap ${styles.page}`} lang={locale}>{header}{personal}</main>;
 const {view,role}=data;
 const scenarios=(['a','b'] as const).map(s=>{const list=simParams(s);return list.length?{id:s,list,result:simulateTalent(view,list,s==='a'?t.scenarioA:t.scenarioB)}:null;}).filter(x=>x?.result);
 const monthName=(m:string)=>new Intl.DateTimeFormat(lang,{month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'));
 const q=(extra:Record<string,string>)=>'?'+new URLSearchParams({organization_id:org!,...extra});
 return <main className={`wrap ${styles.page}`} lang={locale}>
  {header}
  <p className={styles.badge}>{role==='organization'?t.orgView:t.leaderView} · {fill(t.population,view.population)}</p>
  {view.suppressed?<p role="status" className={styles.card}>{fill(t.suppressed,MIN_GROUP)}</p>:<>
   <section className={styles.card}><div className={styles.row}><h2>{t.coverage}</h2><a className={styles.export} href={'/api/impacto/export'+q({})} download>{t.exportCsv}</a></div>
    <p className={styles.muted}>{t.coverageHint}</p>
    <ul className={styles.coverage}>{view.coverage.map(c=>'suppressed' in c?null:<li key={c.key} data-level={level(c)??'none'}>
     <span>{names[c.key]}</span><span className={styles.bar} aria-hidden="true"><i style={{width:c.expectedPeople?`${c.meeting/c.expectedPeople*100}%`:'0'}}/></span><b>{fill(t.meeting,c.meeting,c.expectedPeople)}</b></li>)}</ul>
   </section>
   <section className={styles.split}>
    <div className={styles.card}><h2>{t.support}</h2>{view.supportAreas.length?<ul className={styles.support}>{view.supportAreas.map(k=><li key={k}><b>{names[k]}</b>
     {suggestedUnits(k)[0]&&<small>{t.practice}: <Link prefetch={false} href={`/role-training?organization_id=${encodeURIComponent(org!)}&activity=${encodeURIComponent(suggestedUnits(k)[0].key)}`}>{suggestedUnits(k)[0].title}</Link></small>}</li>)}</ul>:<p className={styles.muted}>{t.supportNone}</p>}</div>
    <div className={styles.card}><h2>{t.comparison}</h2>{view.comparison&&<dl className={styles.compare}>
     {([[t.previous,view.comparison.previous],[t.current,view.comparison.current]] as const).map(([label,m])=><div key={label}><dt>{label} · {monthName(m.month)}</dt>
      <dd><strong>{m.validatedEvidence}</strong> {t.validated}</dd><dd><strong>{m.activePeople??'—'}</strong> {t.active}</dd></div>)}</dl>}</div>
   </section>
   <section className={styles.card}><h2>{t.beforeAfter}</h2><p className={styles.muted}>{t.beforeAfterHint}</p>
    {'suppressed' in view.beforeAfter?<p className={styles.muted}>{t.beforeAfterSuppressed}</p>:<><dl className={styles.compare}>
     <div><dt>{t.baselineLabel}</dt><dd><strong>{view.beforeAfter.baselineMean}</strong></dd></div>
     <div><dt>{t.followupLabel}</dt><dd><strong>{view.beforeAfter.followupMean}</strong></dd></div>
     <div><dt>{t.difference}</dt><dd><strong>{view.beforeAfter.differencePoints>0?'+':''}{view.beforeAfter.differencePoints}</strong></dd></div></dl>
     <p className={styles.muted}>{fill(t.pairs,view.beforeAfter.pairedParticipants)}</p></>}
   </section>
   <section className={styles.card}><h2>{t.months}</h2>
    <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{t.month}</th>{view.months.map(m=><th key={m.month}>{monthName(m.month)}</th>)}</tr></thead>
     <tbody><tr><th>{t.validated}</th>{view.months.map(m=><td key={m.month}>{m.validatedEvidence}</td>)}</tr><tr><th>{t.active}</th>{view.months.map(m=><td key={m.month}>{m.activePeople??'—'}</td>)}</tr></tbody></table></div>
   </section>
   <section className={styles.card}><div className={styles.row}><h2>{t.heatmap}</h2><nav className={styles.links}>{(['position','team'] as const).map(b=><Link key={b} prefetch={false} aria-current={by===b?'page':undefined} href={'/impacto'+q({by:b})}>{b==='team'?t.byTeam:t.byPosition}</Link>)}</nav></div><p className={styles.muted}>{fill(t.heatmapHint,MIN_GROUP)}</p>
    {view.groups.some(g=>g.size!==null)?<div className={styles.tableWrap}><table className={styles.heat}><thead><tr><th>{by==='team'?t.teamLabel:t.group}</th>{KEYS.map(k=><th key={k}><span>{names[k]}</span></th>)}</tr></thead>
     <tbody>{view.groups.filter(g=>g.size!==null).map(g=><tr key={g.group}><th>{g.group} <small>({g.size})</small></th>{g.cells.map(c=><td key={c.key} data-level={level(c)??'none'} title={'suppressed' in c?t.suppressedCell:fill(t.meeting,c.meeting,c.expectedPeople)}>{'suppressed' in c||!c.expectedPeople?'—':`${c.meeting}/${c.expectedPeople}`}</td>)}</tr>)}</tbody></table></div>
     :<p className={styles.muted}>{t.noGroup}</p>}
   </section>
   <section className={`${styles.card} ${styles.sim}`}><p className={styles.badge}>{t.projection}</p><h2>{t.simulator}</h2><p className={styles.muted}>{t.simulatorHint}</p>
    <form className={styles.simForm}><input type="hidden" name="organization_id" value={org!}/>
     {(['a','b'] as const).map(s=>{const current=simParams(s);return <fieldset key={s}><legend>{s==='a'?t.scenarioA:t.scenarioB} · {t.peopleToTrain}</legend>
      {KEYS.map(k=><label key={k}>{names[k]}<input type="number" min={0} max={10000} inputMode="numeric" name={`${s}_${k}`} defaultValue={current.find(i=>i.key===k)?.people??''}/></label>)}</fieldset>;})}
     <Button type="submit">{t.simulate}</Button>
    </form>
    {scenarios.length>0&&<a className={styles.export} download href={'/api/impacto/export'+q(Object.fromEntries(Object.entries(params).filter(([k,v])=>/^[ab]_[a-z]+$/.test(k)&&typeof v==='string')) as Record<string,string>)}>{t.exportScenario}</a>}
    {scenarios.length>0&&<div className={styles.tableWrap}><table className={styles.table}><thead><tr><th/><th>{t.baseline}</th>{scenarios.map(s=><th key={s!.id}>{s!.result!.label} · {t.projected}</th>)}</tr></thead>
     <tbody>{scenarios[0]!.result!.cells.map((c,i)=><tr key={c.key}><th>{names[c.key]}</th><td>{fill(t.meeting,c.baseline,c.expectedPeople)}</td>{scenarios.map(s=>{const x=s!.result!.cells[i];return <td key={s!.id} data-up={x.added>0}>{fill(t.meeting,x.projected,x.expectedPeople)}{x.added>0&&<small> (+{x.added})</small>}</td>;})}</tr>)}</tbody></table></div>}
    <h3>{t.assumptions}</h3><ul className={styles.muted}>{Object.values(t.assumptionText).map(a=><li key={a}>{a}</li>)}</ul><p className={styles.muted}>{t.limitations}</p>
   </section>
  </>}
  <footer className={styles.footnote}>{fill(t.sources,new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(new Date(view.readAt)))}</footer>
 </main>;
}
