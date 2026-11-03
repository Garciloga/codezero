import {notFound} from 'next/navigation';
import {cookies} from 'next/headers';
import type {Metadata} from 'next';
import published from '../../../lib/position-curricula/published.json';
import {positionProgram} from '../../../lib/position-curriculum';
import {LOCALE_COOKIE} from '../../../lib/localization/shared';
import {getServerUser} from '../../../lib/supabase-server';
import {requireAdmin} from '../../../lib/admin';
import {commercialPreviewEnabled, localeOf, LOCALES, SERVICES, previewSearchPricing, type Service} from '../../../lib/talent/commercial/policy';
import {commercialCopy, SERVICE_NAMES} from '../../../lib/talent/commercial/copy';
import {issueFormToken} from '../../../lib/talent/commercial/server';
import DecisionDemo from '../../components/talent-commercial/decision-demo';
import LeadForm from '../../components/talent-commercial/lead-form';
import styles from '../../components/talent-commercial/site.module.css';

export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Garciloga Talent',robots:{index:false,follow:false}};
type Props={params:Promise<{path?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function TalentCommercial({params,searchParams}:Props) {
  if(!commercialPreviewEnabled(process.env))notFound();
  const [{path=[]},q,jar]=await Promise.all([params,searchParams,cookies()]);
  const lang=localeOf(q.lang??jar.get(LOCALE_COOKIE)?.value),c=commercialCopy(lang);
  const service=path.length===2&&path[0]==='services'&&SERVICES.includes(path[1] as Service)?path[1] as Service:null;
  const role=path.length===2&&path[0]==='roles'?published.find(x=>x.key===path[1]):null;
  const privacy=path.length===1&&path[0]==='privacy';
  if(path.length&&!service&&!role&&!privacy)notFound();
  const href=(suffix='')=>`/talent${suffix}?lang=${lang}`;
  const index=service?SERVICES.indexOf(service):-1;
  const roleName=role?.key==='manager_team_lead'?({es:role.title,en:'Managers and Team Leads',pt:'Gestores e líderes de equipe',fr:'Managers et responsables d’équipe'}[lang]):role?.title;
  const curriculum=role?positionProgram(role.key):null;
  // Fees remain staff-only even in preview; query strings cannot opt in.
  let showPricing=false;
  if(process.env.TALENT_COMMERCIAL_PRICING_PREVIEW==='1'){
    const {data:{user}}=await getServerUser();
    if(user)try{await requireAdmin(user.id);showPricing=true;}catch{/* No tariff data for non-staff. */}
  }
  const tiers=showPricing?previewSearchPricing(process.env.TALENT_COMMERCIAL_SEARCH_PRICING_JSON):[];
  const money=(cents:number)=>new Intl.NumberFormat({es:'es-MX',en:'en',pt:'pt-BR',fr:'fr'}[lang],{style:'currency',currency:'MXN',maximumFractionDigits:0}).format(cents/100);
  const title=privacy?c.legalTitle:service?SERVICE_NAMES[index]:roleName??c.headline;
  return <main className={styles.site} lang={lang} translate="no" data-talent-commercial="preview">
    <div className={styles.container}>
      <header className={styles.header}>
        <a className={styles.brand} href={href()}><img src="/brand-g.svg" width="42" height="42" alt=""/>Garciloga <span>Talent</span></a>
        <nav className={styles.languages} aria-label={c.language}>{LOCALES.map(l=><a key={l} lang={l} href={`/talent${path.length?'/'+path.join('/'):''}?lang=${l}`} aria-current={l===lang?'page':undefined}>{l.toUpperCase()}</a>)}</nav>
      </header>
      <p className={styles.notice}>{c.preview} · <a href="/talent/planes">{{es:"Ver planes",en:"View plans",pt:"Ver planos",fr:"Voir les offres"}[lang]}</a></p>
      {path.length>0&&<a className={styles.textLink} href={href()}>← {c.back}</a>}
      <section className={styles.hero}>
        <div><p className={styles.kicker}>{c.eyebrow}</p><h1>{title}</h1><p>{privacy?c.legalText:service?c.serviceDescriptions[index]:role?c.roleText:c.intro}</p>
          {!privacy&&<div className={styles.actions}><a className={styles.button} href={href(path.length?`/${path.join('/')}`:'')+'&intent=vacancy#request'}>{c.request}</a><a className={`${styles.button} ${styles.secondary}`} href={href(path.length?`/${path.join('/')}`:'')+'&intent=quote#request'}>{c.quote}</a></div>}
        </div>
        {!privacy&&<aside className={`${styles.panel} ${styles.sample}`} aria-label={c.demo}>
          <p className={styles.kicker}>{c.demo}</p><h2>{c.evidence}</h2><p>{c.demoText}</p>
          {[c.optionA,c.optionB].map((x,i)=><div className={styles.metric} key={x}><strong>{c.criteria} {i+1}</strong><p>{x}</p><meter min={0} max={4} value={i===0?3:2} aria-label={`${c.criteria} ${i+1}: ${i===0?3:2}/4`}/><span>{i===0?'3':'2'}/4 · {c.review}</span></div>)}
        </aside>}
      </section>
      {privacy?<section className={styles.panel}><h2>{c.privacy}</h2><p>{c.draft}</p><p>{c.legalText}</p><p>{c.consent}</p><p>{c.marketing}</p></section>:<>
        {role&&curriculum?<section className={styles.panel}><h2>{c.curriculum}</h2><p>{c.roleReview}</p><ul>{curriculum.levels.slice(0,3).map(level=><li key={level.number}>{level.title[lang]??level.title.es}</li>)}</ul><a className={styles.textLink} href={`/programas/${role.key}`}>{c.curriculum} →</a></section>:null}
        {!role&&<section className={styles.section} aria-labelledby="talent-services"><p className={styles.kicker}>GARCILOGA TALENT</p><h2 id="talent-services">{service?c.processTitle:c.servicesTitle}</h2>
          {service?<article className={styles.panel}><h3>{SERVICE_NAMES[index]}</h3><p>{c.serviceDescriptions[index]}</p><p>{c.processText}</p><a className={styles.textLink} href={href()}>{c.allServices} →</a></article>:<div className={styles.cards}>{SERVICES.map((s,i)=><a key={s} className={styles.panel} href={href('/services/'+s)}><span className={styles.number}>0{i+1} ↗</span><h3>{SERVICE_NAMES[i]}</h3><p>{c.serviceDescriptions[i]}</p></a>)}</div>}
        </section>}
        <section className={styles.panel}><h2>Para empresas · Búsqueda privada por posiciones</h2><p>Selecciona un puesto de nuestro catálogo y contrata el servicio de headhunting de Garciloga. Nosotros realizamos búsqueda, filtros, entrevistas, evaluación y presentación. La empresa solicita una cotización y paga honorarios a Garciloga conforme al acuerdo; no existe una bolsa de empleo ni un directorio de candidatos para explorar.</p><a className={styles.textLink} href="/talent/empresa">Entrar a Talent para empresas →</a></section>
        <section className={styles.section}><h2>{c.method}</h2><p>{c.methodText}</p><p>{c.processText}</p><div className={styles.pair}><article className={styles.panel}><h3>{c.companies}</h3><p>{c.companyBenefit}</p></article><article className={styles.panel}><h3>{c.candidates}</h3><p>{c.candidateBenefit}</p></article></div></section>
        <section className={styles.section}><h2>{c.roleplay}</h2><p>{c.roleplayText}</p><DecisionDemo copy={c}/></section>
        <section className={styles.section}><h2>{c.pricing}</h2><p>{c.pricingNote}</p>
          {showPricing&&<><p>{c.pricingBasis}</p><div className={styles.cards}>{tiers.map(t=><article className={styles.panel} key={t.key}><h3>Talent {t.key}</h3><p><strong>{new Intl.NumberFormat(lang,{style:'percent'}).format(t.rate)}</strong></p><p>{c.minimum}: {money(t.minimumCents)}</p><p>{c.beforeTax}</p></article>)}</div></>}
          <p>{c.custom}</p><a className={styles.textLink} href="#request">{c.quote} →</a>
        </section>
        {!role&&<section className={styles.section}><h2>{c.roleTitle}</h2><p>{c.roleText}</p><div className={styles.cards}>{published.map(r=><a className={styles.panel} href={href('/roles/'+r.key)} key={r.key}>{r.key==='manager_team_lead'?{es:r.title,en:'Managers and Team Leads',pt:'Gestores e líderes de equipe',fr:'Managers et responsables d’équipe'}[lang]:r.title} ↗</a>)}</div></section>}
        <section className={styles.section}><div className={styles.panel}><p className={styles.kicker}>EMPLOYER BRAND</p><h2>{c.studio}</h2><p>{c.studioText}</p><a className={styles.textLink} href={href('/services/employer-brand')}>{c.quote} →</a></div></section>
        <section className={styles.section}><h2>{c.faq}</h2>{[[c.faq1,c.answer1],[c.faq2,c.answer2],[c.faq3,c.answer3],[c.faq4,c.answer4]].map(([question,answer])=><details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</section>
        <LeadForm key={`${lang}-${service}-${role?.key}-${q.intent}`} copy={c} locale={lang} token={issueFormToken()} service={service??'search'} role={roleName??''} intent={q.intent==='vacancy'?'vacancy':'quote'}/>
      </>}
      <footer className={styles.footer}><strong>Garciloga Talent</strong><p>{c.noGuarantee}</p><p>{c.draft}</p><a className={styles.textLink} href={href('/privacy')}>{c.privacy}</a></footer>
    </div>
  </main>;
}
