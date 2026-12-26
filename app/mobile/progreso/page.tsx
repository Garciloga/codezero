import LocalizedServer from "../../components/localization/server";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import {accountNavigation} from '../../../lib/organization-server';
import {mobileToolboxPaused} from '../../../lib/mobile-release';
import {detroidEnabled,personalDetroidSession} from '../../../lib/detroid/server';
import {prismaAnalyticsEnabled,readIndividualAnalytics} from '../../../lib/detroid/prisma-analytics-server';
import s from '../mobile-journey.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Mi progreso · Garciloga móvil',robots:{index:false,follow:false}};

export default async function MobileProgress(){
 if(mobileToolboxPaused())redirect('/inicio');
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 const account=await accountNavigation();
 if(!account||account.profile?.status!=='active')redirect('/profile');

 // Personal analytics only. No organization/team scope is inferred from a phone.
 // If the analytics release is off, show a real Prisma chapter count if allowed.
 const enabled=prismaAnalyticsEnabled();
 const analytics=enabled?await readIndividualAnalytics(null).catch(()=>null):null;
 const data=analytics&&'data' in analytics?analytics.data:null;
 let chapters: {completed:number;total:number}|null=data?.narrative?
  {completed:data.narrative.completed,total:data.narrative.total}:null;
 if(!chapters&&detroidEnabled()){
  try{
   const session=await personalDetroidSession();
   if(session){
    const p=await session.campaign();
    if(await session.revalidate())chapters={completed:p.chapters.filter(c=>c.completed).length,total:p.chapters.length};
   }
  }catch{/* No verified count is preferable to a fabricated zero. */}
 }
 const months=data?.monthly.slice(-6)??[];
 const maxVerified=Math.max(1,...months.map(m=>m.verified));

 return <LocalizedServer><main className={'wrap '+s.page}>
   <header className={s.hero}>
     <p className={s.eyebrow}>Mi progreso</p>
     <h1>Tu evolución, con evidencia</h1>
     <p>Tu recorrido personal en Prisma y tus competencias. Las métricas aparecen cuando hay datos reales y autorización para consultarlos.</p>
   </header>
   <section className={s.metricGrid} aria-label="Indicadores personales">
     <article className={s.metric}><span>Capítulos Prisma</span><strong>{chapters?chapters.completed+' / '+chapters.total:'—'}</strong><small>Escenarios completados, no certificaciones</small></article>
     <article className={s.metric}><span>Decisiones analizadas</span><strong>{data?data.riskRecovery.decisions:'—'}</strong><small>Simulaciones disponibles para la analítica</small></article>
     <article className={s.metric}><span>Competencias validadas</span><strong>{data?data.stateCounts.validated:'—'}</strong><small>Solo evidencia revisada por personas</small></article>
     <article className={s.metric}><span>En observación</span><strong>{data?data.stateCounts.observed:'—'}</strong><small>Evidencia sin validación definitiva</small></article>
   </section>
   {chapters&&chapters.total>0&&<section className={s.panel}>
     <div className={s.progressLine}><span>Progreso en capítulos autorizados</span><strong>{chapters.completed} / {chapters.total}</strong></div>
     <progress className={s.progress} value={chapters.completed} max={chapters.total} aria-label="Progreso en capítulos de Prisma"/>
     <p>Avanzas a tu ritmo. Repetir un capítulo no crea competencias automáticamente.</p>
   </section>}
   {data?<>
     <section className={s.panel} aria-labelledby="mobile-monthly-progress">
       <div className={s.headingLine}><span className={s.kicker}>Tendencia personal</span><span className={s.pill}>Últimos {months.length} meses</span></div>
       <h2 id="mobile-monthly-progress">Evolución mensual</h2>
       <p>Competencias con nivel validado; los datos provienen de la analítica existente, no del conteo de clics.</p>
       {months.length?<ul className={s.trendList}>
         {months.map(m=><li key={m.month}>
           <span>{m.month}</span>
           <progress max={maxVerified} value={m.verified} aria-label={m.month+': '+m.verified+' competencias validadas'}/>
           <strong>{m.verified}</strong>
         </li>)}
       </ul>:<p className="gds-empty-inline">Sin periodos verificados todavía.</p>}
     </section>
     <section className={s.panel}>
       <div className={s.headingLine}><span className={s.kicker}>Situación actual</span></div>
       <h2>Cómo van tus competencias</h2>
       <ul className={s.statusList}>
         <li><span>Validadas</span><strong>{data.stateCounts.validated}</strong></li>
         <li><span>Avance observado</span><strong>{data.stateCounts.observed}</strong></li>
         <li><span>En revisión</span><strong>{data.stateCounts.pending_review}</strong></li>
         <li><span>Sin evidencia</span><strong>{data.stateCounts.no_evidence}</strong></li>
       </ul>
       <Link className={s.link} href="/analytics/prisma">Abrir dashboards completos</Link>
     </section>
   </>:<section className={s.panel} role="status">
     <h2>Dashboard avanzado aún no disponible</h2>
     <p>{enabled?'No pudimos verificar tus indicadores personales. No mostraremos cifras aproximadas.':'Las gráficas avanzadas requieren que Prisma Analytics esté habilitado para tu cuenta.'}</p>
     <Link className={s.link} href="/pasaporte">Consultar mi pasaporte</Link>
   </section>}
   <nav className={s.moreLinks} aria-label="Continuar mi evolución">
     <Link href="/mobile/decisiones">Seguir tomando decisiones</Link>
     <Link href="/practicar">Continuar mis prácticas</Link>
   </nav>
   <p className={s.disclaimer}>Los resultados de simulación de Prisma no equivalen a desempeño laboral. Las competencias validadas requieren evidencia y revisión humana.</p>
 </main></LocalizedServer>;
}
