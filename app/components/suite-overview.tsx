import './suite-overview.css';
import Link from 'next/link';
import {localeContext} from '../../lib/localization/server';
import {SUITE_COPY,SUITE_SOLUTIONS} from '../../lib/suite-catalog';
import {commercialPreviewEnabled} from '../../lib/talent/commercial/policy';
export default async function SuiteOverview({compact=false}:{compact?:boolean}){
 const {locale}=await localeContext(),language=locale in SUITE_COPY?locale as keyof typeof SUITE_COPY:'es',t=SUITE_COPY[language];
 return <section className="public-section suite-overview" aria-labelledby="suite-title"><span className="pill">{t.title}</span><h2 id="suite-title">{t.intro}</h2><p>{t.detail}</p>
 <nav className="public-actions" aria-label={t.title}><Link className="btn secondary" href="/suite#overview">{t.overview}</Link><Link className="btn secondary" href="/suite#soluciones">{t.solutions}</Link><Link className="btn secondary" href="/suite#contratacion">{t.plans}</Link><Link className="btn accent" href="/contact">{t.contact}</Link></nav>
 {!compact&&<><div id="soluciones" className="grid grid2">{SUITE_SOLUTIONS.map(solution=>{const [title,audience,detail]=solution[language];return <article className="card" key={solution.key}><h3>{title}</h3><p className="muted">{t.audience}: {audience}</p><p>{detail}</p><Link className="btn secondary" href={solution.href}>{t.explore}</Link></article>;})}
 <article className="card"><h3>{t.talent}</h3><p>{commercialPreviewEnabled(process.env)?t.talentDetail:t.talentPending}</p><Link className="btn secondary" href={commercialPreviewEnabled(process.env)?'/talent':'/contact'}>{commercialPreviewEnabled(process.env)?t.talentAction:t.contact}</Link></article></div>
 <section id="contratacion" className="card"><h3>{t.plans}</h3><p>{t.plansDetail}</p><Link className="btn accent" href="/pricing">{t.plans}</Link></section>
 <section className="card"><h3>{t.contact}</h3><p>{t.contactDetail}</p><div className="public-actions"><Link className="btn accent" href="/contact">{t.contact}</Link><Link className="btn secondary" href="/experiencia">{t.demo}</Link></div></section></>}
 </section>;
}
