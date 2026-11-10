import {translatedMetadata} from '../../../lib/localization/metadata';
import LocalizedContent from '../../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {detroidEnabled,personalDetroidSession} from '../../../lib/detroid/server';
import {DETROID_STAGES} from '../../../lib/detroid/campaign';
import '../../design-system/app-components.css';
import s from './page.module.css';

export async function generateMetadata(){return translatedMetadata({title:'Capítulos Prisma · Garciloga',robots:{index:false,follow:false}});}

export default async function PrismaChapters(){
 if(!detroidEnabled())notFound();const session=await personalDetroidSession();if(!session)redirect('/login');
 const progress=await session.campaign();
 const total=progress.chapters.length;
 const done=progress.chapters.filter(chapter=>chapter.completed).length;
 const next=progress.chapters.find(chapter=>chapter.unlocked&&!chapter.completed);
 const stageTitle=new Map<string,string>(DETROID_STAGES.map(stage=>[stage.id,stage.title]));
 const stages=[...new Set(progress.chapters.map(chapter=>chapter.stageId))].map(id=>({
  id,title:stageTitle.get(id)??id,chapters:progress.chapters.filter(chapter=>chapter.stageId===id),
 }));
 return <LocalizedContent><main className="wrap gx-page gds-app">
  <header className="gx-heading gds-app-heading-row">
   <div><p className="gx-eyebrow">PRISMA · CAPÍTULOS</p><h1>Capítulos Prisma</h1>
    <p>Completar un caso guarda tu recorrido. No concede una certificación profesional.</p></div>
   <Link className="btn secondary" href="/detroid/experiencia">Mis intentos y resultados</Link>
  </header>

  <section className={'card '+s.summary} aria-labelledby="chapters-progress">
   <div className={s.summaryHead}>
    <h2 id="chapters-progress">Tu recorrido</h2>
    <strong>{done} de {total} capítulos completados</strong>
   </div>
   <span className="gds-progress" aria-hidden="true"><span style={{width:(total?Math.round(done/total*100):0)+'%'}}/></span>
   {next?<div className={s.next}>
     <span><small>Siguiente capítulo · {next.chapter}</small><strong>{next.title}</strong></span>
     <Link className="btn" href={'/detroid?chapter='+next.chapter}>Comenzar capítulo</Link>
    </div>:
    <p className={s.note}>{done===total&&total>0?'Completaste todos los capítulos disponibles. Puedes repetir cualquiera.':'No hay capítulos disponibles para comenzar.'}</p>}
  </section>

  <div className={s.stages}>
   {stages.map((stage,index)=><section className={'card '+s.stage} key={stage.id} aria-labelledby={'stage-'+stage.id}>
    <h2 id={'stage-'+stage.id}><span className={s.stageNumber} aria-hidden="true">{index+1}</span>{stage.title}</h2>
    <ul className={s.chapterList}>
     {stage.chapters.map(chapter=>{
      const status=chapter.completed?'Completado':chapter.unlocked?'Disponible':'Bloqueado';
      return <li key={chapter.chapter} data-state={chapter.completed?'done':chapter.unlocked?'open':'locked'}>
       <span className={s.chapterCopy}><strong>{chapter.title}</strong>
        <small>{chapter.completed?'Capítulo completado; puedes repetirlo.':chapter.unlocked?'Disponible para comenzar.':'Completa el capítulo anterior para continuar.'}</small></span>
       {chapter.unlocked?
        <Link className={s.chapterAction} href={'/detroid?chapter='+chapter.chapter}>{chapter.completed?'Repetir capítulo':'Comenzar capítulo'}</Link>:
        <span className={s.chapterStatus}>{status}</span>}
      </li>;})}
    </ul>
   </section>)}
  </div>
  <p className={s.note}>Los capítulos pendientes de publicación o fuera de tu plan no están disponibles.</p>
 </main></LocalizedContent>;
}
