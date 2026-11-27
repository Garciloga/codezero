import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LineIcon from '../components/line-icon';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,roleTrainingSession} from '../../lib/role-training-server';
import {readTrainingPerson} from '../../lib/role-training-reader';
import {competencyEvolution} from '../../lib/detroid/competency-evolution';
import {evolutionMonthlyEnabled,monthlyEvolution,trailingMonths} from '../../lib/evolution/monthly-evolution';
import {evolutionHighlights} from '../../lib/evolution/monthly-highlights';
import {evolutionCareerEnabled} from '../../lib/evolution/career-live';
import {localeContext} from '../../lib/localization/server';
import {LANGUAGE_TAGS} from '../../lib/localization/shared';
import {monthlyEvolutionCopy,fill} from '../../lib/localization/monthly-evolution';
import {competencyProvenanceCopy} from '../../lib/localization/competency-provenance';
import {evolutionShareEnabled} from '../../lib/evolution/share-card';
import {createServerSupabase} from '../../lib/supabase-server';
import ShareToken from '../skillproof/share-token';
import styles from './page.module.css';
import { Button, Select } from "../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Mi evolución · Garciloga',robots:{index:false,follow:false}};

export default async function MonthlyEvolutionPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams;
 if(!evolutionMonthlyEnabled()||!roleTrainingEnabled())notFound();
 const account=await accountNavigation();if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const session=await roleTrainingSession();if(!session||session.user.id!==account.user.id)redirect('/login');
 const {locale}=await localeContext(),t=monthlyEvolutionCopy(locale),names=competencyProvenanceCopy(locale).names,lang=LANGUAGE_TAGS[locale];
 const org=account.organization?.organization_id??null,now=new Date();
 // Owner-only read through the canonical reader (RLS + membership checks); no new queries.
 let view=null,highlights:ReturnType<typeof evolutionHighlights>|null=null,failed=false;
 try{
  const person=await readTrainingPerson(session,account.user.id,org,now);
  if(person){
   const evolution=competencyEvolution({scope:{userId:account.user.id,organizationId:org},evidence:person.evidence,profile:person.profile,...trailingMonths(now,12),now});
   view=monthlyEvolution(evolution,person.evidence);
   highlights=evolutionHighlights(evolution,view,person.profile);
  }else failed=true;
 }catch{failed=true;}
 const monthName=(m:string)=>new Intl.DateTimeFormat(lang,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z')).replace(/^./,c=>c.toUpperCase());
 const practice='/role-training'+(org?'?organization_id='+encodeURIComponent(org):'');
 const months=view?[...view.months].reverse():[];
 const extra={
  es:{graph:'Mi desarrollo mes a mes',graphNote:'Cada barra representa competencias con al menos tres evidencias independientes y nivel demostrado. No representa una puntuación profesional.',measured:'Competencias demostradas',newly:'Nuevas competencias demostradas este mes',up:'Niveles formativos que aumentaron este mes',focus:'Siguiente competencia por fortalecer',focusBody:'Nivel demostrado: {0}/4 · Referencia de aprendizaje: {1}/4',emptyFocus:'Aún no hay brechas comprobables con suficiente evidencia.',viewRadar:'Explorar Radar profesional'},
  en:{graph:'My development month by month',graphNote:'Each bar counts competencies supported by at least three independent evidence items. This is not a professional performance score.',measured:'Demonstrated skills',newly:'Newly demonstrated skills this month',up:'Learning levels increased this month',focus:'Next skill to strengthen',focusBody:'Demonstrated level: {0}/4 · Learning target: {1}/4',emptyFocus:'There are no verifiable gaps with sufficient evidence yet.',viewRadar:'Explore Professional Future Radar'},
  pt:{graph:'Meu desenvolvimento mês a mês',graphNote:'Cada barra mostra competências com pelo menos três evidências independentes e nível demonstrado. Não é uma nota de desempenho.',measured:'Competências demonstradas',newly:'Novas competências demonstradas neste mês',up:'Níveis de aprendizagem que aumentaram neste mês',focus:'Próxima competência para fortalecer',focusBody:'Nível demonstrado: {0}/4 · Referência de aprendizagem: {1}/4',emptyFocus:'Ainda não há lacunas verificáveis com evidências suficientes.',viewRadar:'Explorar Radar Profissional'},
  fr:{graph:'Mon développement mois après mois',graphNote:'Chaque barre montre les compétences appuyées par au moins trois preuves indépendantes. Ce n’est pas une note de performance.',measured:'Compétences démontrées',newly:'Nouvelles compétences démontrées ce mois-ci',up:'Niveaux de formation en hausse ce mois-ci',focus:'Prochaine compétence à renforcer',focusBody:'Niveau démontré : {0}/4 · Référence de formation : {1}/4',emptyFocus:'Aucun écart vérifiable avec des preuves suffisantes pour le moment.',viewRadar:'Explorer le Radar professionnel'}
 }[locale];
 const sharing=evolutionShareEnabled();
 // Own cards only (RLS owner policy).
 const cards=sharing?((await (await createServerSupabase()).from('evolution_share_cards').select('id,created_at,expires_at,revoked_at').eq('user_id',account.user.id).order('created_at',{ascending:false}).limit(20)).data??[]):[];
 const shareNote=params.share_error?(params.share_error==='limit'?t.shareLimit:t.shareError):null;
 return <main className={`wrap ${styles.page}`} lang={locale}>
  <header className={styles.hero}>
   <p className={styles.eyebrow}>{t.eyebrow}</p>
   <h1>{t.title}</h1>
   <p>{t.intro}</p>
  </header>
  {failed&&<p role="alert" className={styles.notice}>{t.error}</p>}
  {view&&<>
   <section aria-label={t.year} className={`gds-kpis ${styles.stats}`}>
    {[[t.evidence,view.year.evidenceCount],[t.activeMonths,view.year.activeMonths],[t.levelUps,view.year.levelUps],[t.competencies,view.year.competencies.length]].map(([label,value])=>
     <div key={label} className={`card gds-kpi ${styles.stat}`}><span className="gds-kpi-label">{label}</span><strong className="gds-kpi-value">{value}</strong></div>)}
   </section>
   {highlights&&<section className={styles.graph} aria-labelledby="evolution-graph-title">
    <div className={styles.graphHead}><div><p className={styles.eyebrow}>12 MESES</p><h2 id="evolution-graph-title">{extra.graph}</h2></div><strong>{highlights.currentMeasured}<small> / 10</small></strong></div>
    <p className={styles.muted}>{extra.graphNote}</p>
    <div className={styles.graphMonths}>{highlights.months.map(month=><div key={month.month} className={styles.graphMonth}>
     <strong>{monthName(month.month)}</strong>
     <div className={styles.graphTrack} role="img" aria-label={monthName(month.month)+': '+month.measured+' '+extra.measured}>
      <span style={{width:(month.measured*10)+'%'}}/>
     </div>
     <small>{month.measured} {extra.measured}</small>
    </div>)}</div>
    <div className={styles.graphLegend}><span>{extra.newly}: <b>+{highlights.months.at(-1)?.newlyMeasured??0}</b></span><span>{extra.up}: <b>+{highlights.months.at(-1)?.levelIncreases??0}</b></span></div>
   </section>}
   {view.year.evidenceCount===0?<section className={styles.emptyState}><LineIcon kind="progress"/><p>{t.noData}</p><Link className="btn" href={practice}>{t.start}</Link></section>:
   <section className={styles.timeline} aria-label={t.timeline}>
    <h2>{t.timeline}</h2>
    <ol>{months.map(m=><li key={m.month} className={styles.month} data-status={m.status}>
     <span className={styles.dot} aria-hidden="true"/>
     <details open={m.status==='progress'}>
      <summary><span className={styles.monthName}>{monthName(m.month)}</span><span className={styles.badge}>{m.status==='progress'?t.progress:m.status==='activity'?t.activity:t.quiet}</span><span className={styles.count}>{m.evidenceCount}</span></summary>
      {m.evidenceCount===0?<p className={styles.muted}>{t.empty}</p>:<>
       <p className={styles.muted}>{m.independentCount} {t.independent} · {m.reviewedCount} {t.reviewed}</p>
       <ul className={styles.chips}>{m.competencies.map(k=><li key={k}>{names[k]}</li>)}</ul>
       {m.levelChanges.length>0&&<ul className={styles.changes}>{m.levelChanges.map(c=><li key={c.key} data-direction={c.direction}><b>{names[c.key]}</b> {fill(t.level,c.from,c.to)}</li>)}</ul>}
      </>}
     </details>
    </li>)}</ol>
   </section>}
   {highlights&&<section className={styles.next}>
    <h2>{extra.focus}</h2>
    {highlights.focus.length?<ul className={styles.focusList}>{highlights.focus.map(skill=><li key={skill.key}><strong>{names[skill.key]}</strong><span>{fill(extra.focusBody,skill.observed,skill.expected)}</span></li>)}</ul>:<p className={styles.muted}>{extra.emptyFocus}</p>}
    <div className={styles.focusActions}><Link className="btn" href={practice}>{t.nextCta}</Link><Link className={styles.secondaryLink} href="/radar-profesional">{extra.viewRadar} →</Link></div>
   </section>}
  </>}
  {sharing&&view&&view.year.evidenceCount>0&&<section className={styles.next}>
   <ShareToken title={t.shareNew} hint={t.shareNewHint} copy={t.copy} path="/evolucion/"/>
   <h2>{t.share}</h2><p className={styles.muted}>{t.shareHint}</p>
   {shareNote&&<p role="alert" className={styles.notice}>{shareNote}</p>}
   <form method="post" action="/api/evolucion/compartir" className={styles.shareForm}><input type="hidden" name="action" value="create"/>
    <label><input type="checkbox" name="show_name"/> {t.shareName}</label>
    <Select label={fill(t.days,'')} labelHidden name="days" defaultValue="30" options={[...[7,30,90].map((d) => ({ id: String(d), label: String(fill(t.days,d)) }))]} />
    <Button type="submit">{t.shareCreate}</Button></form>
   {cards.length>0&&<><h3>{t.shareLinks}</h3><ul className={styles.changes}>{cards.map(c=><li key={c.id}>{c.revoked_at?t.shareRevoked:Date.parse(c.expires_at)<=Date.now()?t.shareExpired:`${t.shareExpires}: ${new Intl.DateTimeFormat(lang,{dateStyle:'medium'}).format(new Date(c.expires_at))}`}
    {!c.revoked_at&&Date.parse(c.expires_at)>Date.now()&&<form method="post" action="/api/evolucion/compartir" style={{display:'inline',marginInlineStart:8}}><input type="hidden" name="action" value="revoke"/><input type="hidden" name="id" value={c.id}/><Button variant="secondary" type="submit">{t.shareRevoke}</Button></form>}</li>)}</ul></>}
  </section>}
  <nav className={styles.links}>
   {[...(evolutionCareerEnabled()?[{href:'/mi-carrera',label:t.career,icon:'navigate'}]:[]),{href:'/competencies',label:t.skills,icon:'competency'},{href:'/pasaporte',label:t.passport,icon:'certificate'},{href:'/detroid',label:t.prisma,icon:'progress'}].map(i=>
    <Link prefetch={false} key={i.href} href={i.href}><LineIcon kind={i.icon}/><span>{i.label}</span></Link>)}
  </nav>
  <footer className={styles.footnote}><p>{t.privacy}</p><p>{t.method}</p></footer>
 </main>;
}
