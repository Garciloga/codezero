import LocalizedServer from "../../components/localization/server";
import {serverTranslator} from "../../../lib/localization/server";
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {getServerUser} from '../../../lib/supabase-server';
import {accountNavigation} from '../../../lib/organization-server';
import {mobileToolboxPaused} from '../../../lib/mobile-release';
import {detroidEnabled,personalDetroidSession} from '../../../lib/detroid/server';
import s from '../mobile-journey.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Mis decisiones · Garciloga móvil',robots:{index:false,follow:false}};

export default async function MobileDecisions(){
  const t=await serverTranslator();
 if(mobileToolboxPaused())redirect('/inicio');
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 const account=await accountNavigation();
 if(!account||account.profile?.status!=='active')redirect('/profile');

 // Existing Prisma service is the sole source of attempts, chapter releases and
 // progression. It rechecks personal plan/access after reading, never by device.
 const session=detroidEnabled()?await personalDetroidSession():null;
 let progress:Awaited<ReturnType<NonNullable<typeof session>['campaign']>>|null=null;
 let records:Awaited<ReturnType<NonNullable<typeof session>['service']['attempts']>>|null=null;
 let unavailable=false;
 if(session){
  try{
   [progress,records]=await Promise.all([session.campaign(),session.service.attempts(session.actor,null)]);
   if(!await session.revalidate()){progress=null;records=null;unavailable=true;}
  }catch{progress=null;records=null;unavailable=true;}
 }
 const chapters=progress?.chapters??[];
 const completed=chapters.filter(c=>c.completed).length;
 const next=chapters.find(c=>c.unlocked&&!c.completed);
 const available=(records?.attempts??[]).filter(x=>x.available).slice(0,3);

 return <LocalizedServer><main className={'wrap '+s.page}>
   <header className={s.hero}>
     <p className={s.eyebrow}>Prisma · Decisiones</p>
     <h1>Avanza a tu propio ritmo</h1>
     <p>Una decisión a la vez. Puedes dejar un escenario y retomar tus elecciones guardadas cuando regreses.</p>
   </header>
   {!session?<section className={s.panel}>
     <h2>Prisma no está habilitado en tu cuenta</h2>
     <p>Podrás comenzar cuando la función y tu plan permitan acceder. Mientras tanto, puedes practicar con las actividades disponibles.</p>
     <Link className={s.link} href="/practicar">Abrir prácticas</Link>
   </section>:unavailable?<section className={s.panel} role="status">
     <h2>No pudimos verificar tu recorrido</h2>
     <p>Conservamos los controles actuales de Prisma. Intenta abrir la plataforma para consultar tus escenarios autorizados.</p>
     <Link className={s.link} href="/detroid">Abrir Prisma</Link>
   </section>:<>
     <section className={s.panel} aria-labelledby="mobile-next-decision">
       <div className={s.headingLine}><span className={s.kicker}>Siguiente paso</span><span className={s.pill}>A tu ritmo</span></div>
       <h2 id="mobile-next-decision">{next?.title??t('Tu recorrido está al día')}</h2>
       <p>{next?'Continúa el siguiente capítulo disponible. No hay decisiones artificiales ni plazos impuestos.':'Puedes revisar tus escenarios terminados o comenzar otra experiencia permitida.'}</p>
       {next&&<Link className={s.primaryLink} href={'/detroid?chapter='+next.chapter}>Continuar decisiones <span aria-hidden="true">→</span></Link>}
       <div className={s.progressLine}><span>Capítulos completados según Prisma</span><strong>{chapters.length?completed+' / '+chapters.length:'Sin datos'}</strong></div>
       {chapters.length>0&&<progress className={s.progress} max={chapters.length} value={completed} aria-label="Capítulos autorizados completados"/>}
     </section>
     <section className={s.panel} aria-labelledby="mobile-saved-decisions">
       <div className={s.headingLine}><span className={s.kicker}>Tu historial</span><Link href="/detroid/capitulos">Ver capítulos</Link></div>
       <h2 id="mobile-saved-decisions">Retomar una decisión</h2>
       {available.length?<ul className={s.attemptList}>{available.map(a=><li key={a.id}>
         <Link href={'/detroid?attempt='+encodeURIComponent(a.id)}>
           <span><strong translate="no">{a.company}</strong><small>Guardado el {a.updatedAt.slice(0,10)}</small></span>
           <span aria-hidden="true">→</span>
         </Link>
       </li>)}</ul>:<p className="gds-empty-inline">Aún no hay escenarios guardados disponibles. Comienza con un capítulo autorizado y se conservará tu avance.</p>}
     </section>
     <nav className={s.moreLinks} aria-label="Continuar mi evolución">
       <Link href="/mobile/progreso">Ver mi progreso</Link>
       <Link href="/detroid">Abrir experiencia Prisma completa</Link>
     </nav>
   </>}
   <p className={s.disclaimer}>Las decisiones son ejercicios y sus consecuencias son simuladas. No son evaluaciones de empleo ni competencias validadas automáticamente.</p>
 </main></LocalizedServer>;
}
