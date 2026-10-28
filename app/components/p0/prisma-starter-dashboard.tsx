import type {Locale} from '../../../lib/localization/shared';
import LocalizedContent from '../localization/server';
import Link from 'next/link';
import {Activity,ArrowUpRight,BookOpenCheck,ChartNoAxesCombined,LockKeyhole,ShieldCheck,Target} from 'lucide-react';
import styles from './prisma-starter-dashboard.module.css';

export type PrismaStarterEvidence={
 chapterId:string;
 chapterTitle:string;
 chapterSummary:string;
 completedStages:number;
 totalStages:number;
 reviewedDecisions:number;
 evidenceEntries:number;
 nextStageTitle:string|null;
 strengths:readonly {key:string;title:string;level:number}[];
 updatedAt:string|null;
};
type Props={evidence:PrismaStarterEvidence;unlockedChapterId:string;hiddenChapterCount:number;chapterHref:string;locale?:Locale};
/**
 * Server-rendered view model only. Callers must enforce billing entitlements and
 * tenant/position access before loading or passing any evidence.
 * Do not render locked chapter titles, user IDs, or certification claims.
 */
export default function PrismaStarterDashboard({evidence,unlockedChapterId,hiddenChapterCount,chapterHref,locale='es'}:Props){
 if(!evidence||evidence.chapterId!==unlockedChapterId||!Number.isSafeInteger(evidence.totalStages)||evidence.totalStages<1
 ||!Number.isSafeInteger(evidence.completedStages)||evidence.completedStages<0||evidence.completedStages>evidence.totalStages
 ||!Number.isSafeInteger(evidence.reviewedDecisions)||evidence.reviewedDecisions<0
 ||!Number.isSafeInteger(evidence.evidenceEntries)||evidence.evidenceEntries<0
 ||!Number.isSafeInteger(hiddenChapterCount)||hiddenChapterCount<0
 ||!Array.isArray(evidence.strengths)||!evidence.strengths.every(s=>typeof s.title==='string'&&Number.isFinite(s.level)&&s.level>=0&&s.level<=4))return null;
 const pct=Math.round(evidence.completedStages*100/evidence.totalStages);
 const label=evidence.chapterTitle.trim()||'Tu capítulo de Prisma';
 const isReady=evidence.completedStages===evidence.totalStages;
 const validUpdate=evidence.updatedAt&&Number.isFinite(Date.parse(evidence.updatedAt))
  ?new Date(evidence.updatedAt).toLocaleDateString(locale==='es'?'es-MX':locale,{day:'numeric',month:'short',year:'numeric'})
  :null;
 return <LocalizedContent><section className={styles.root} aria-labelledby="prisma-starter-title">
  <header className={styles.hero}>
   <div className={styles.heroText}>
    <span className={styles.eyebrow}><Activity size={14} aria-hidden="true"/> GARCILOGA PRISMA · STARTER</span>
    <h2 id="prisma-starter-title">Decide. Aprende. Evoluciona.</h2>
    <p>Tu progreso profesional, respaldado por decisiones y evidencias de práctica. Un capítulo a la vez.</p>
    <div className={styles.heroActions}>
     <Link prefetch={false} className={styles.primary} href={chapterHref}>Continuar mi capítulo <ArrowUpRight size={17} aria-hidden="true"/></Link>
     <span className={styles.microcopy}><ShieldCheck size={15} aria-hidden="true"/> No genera certificados automáticos</span>
    </div>
   </div>
   <div className={styles.dial} aria-label={pct+'% de las etapas accesibles completadas'}>
    <span>{pct}<small>%</small></span><small>Progreso verificable</small>
   </div>
  </header>
  <div className={styles.heading}>
   <div><p className={styles.overline}>CAPÍTULO INCLUIDO</p><h3>{label}</h3><p>{evidence.chapterSummary}</p></div>
   <span className={styles.included}><BookOpenCheck size={16} aria-hidden="true"/> Activo</span>
  </div>
  <div className={styles.stats}>
   <article><Target aria-hidden="true"/><strong>{evidence.completedStages}<small> / {evidence.totalStages}</small></strong><span>Etapas realizadas</span></article>
   <article><ChartNoAxesCombined aria-hidden="true"/><strong>{evidence.reviewedDecisions}</strong><span>Decisiones revisadas</span></article>
   <article><ShieldCheck aria-hidden="true"/><strong>{evidence.evidenceEntries}</strong><span>Registros de práctica</span></article>
  </div>
  <div className={styles.progressBlock}>
   <div className={styles.progressTop}><strong>Tu recorrido</strong><span>{pct}%</span></div>
   <progress className={styles.progress} value={evidence.completedStages} max={evidence.totalStages} aria-label="Etapas del capítulo completadas"/>
   <p>{isReady?'Terminaste las etapas disponibles de este capítulo. La revisión académica es independiente.':evidence.nextStageTitle?'Siguiente etapa: '+evidence.nextStageTitle:'Continúa tu práctica para avanzar.'}</p>
  </div>
  {evidence.strengths.length>0&&<section className={styles.strengths} aria-label="Competencias con evidencia">
   <div className={styles.sectionTop}><h4>Competencias observadas</h4><span>Según tus registros</span></div>
   <div className={styles.competencies}>{evidence.strengths.slice(0,4).map(s=><div key={s.key}><span>{s.title}</span><b>Nivel {s.level} / 4</b></div>)}</div>
  </section>}
  {hiddenChapterCount>0&&<section className={styles.upsell} aria-label="Explorar más capítulos">
   <div className={styles.lockIcon}><LockKeyhole size={22} aria-hidden="true"/></div>
   <div><h4>Tu siguiente horizonte</h4><p>{hiddenChapterCount} {hiddenChapterCount===1?'capítulo adicional':'capítulos adicionales'} disponibles con un plan superior, cuando estén publicados.</p></div>
   <Link prefetch={false} href="/pricing" className={styles.secondary}>Explorar planes <ArrowUpRight size={16} aria-hidden="true"/></Link>
  </section>}
  {validUpdate&&<p className={styles.footer}>Última evidencia registrada: {validUpdate}. Los resultados reflejan prácticas simuladas, no desempeño laboral real.</p>}
 </section></LocalizedContent>;
}
