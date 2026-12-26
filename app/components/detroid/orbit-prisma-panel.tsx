import LocalizedContent from '../localization/server';
import Link from 'next/link';
import type {PersonalAttempts} from '../../../lib/detroid/attempt-list';
import styles from '../orbit-surface.module.css';
import {prismaSeasonsFlag} from '../../../lib/prisma-evolution/narrative/flags';
export default function OrbitPrismaPanel({records,chapters,experienceEnabled,academyEnabled}:{records:PersonalAttempts|null;chapters:{chapter:number;title:string;completed:boolean;unlocked:boolean}[]|null;experienceEnabled:boolean;academyEnabled:boolean}){
 const available=records?.attempts.filter(a=>a.available)??[];
 const next=chapters?.find(c=>c.unlocked&&!c.completed);
 return <LocalizedContent><section className={styles.surface} data-hz-group="prisma" style={{marginBlock:24}} aria-labelledby="orbit-prisma-title">
  <header className={styles.hero} data-hz-second><p className={styles.eyebrow}>GARCILOGA PRISMA · LABORATORIO DE DECISIONES</p><h1 id="orbit-prisma-title">Cada decisión abre una perspectiva.</h1><p className={styles.muted}>Explora tus escenarios, retoma experiencias guardadas y reflexiona sobre consecuencias simuladas.</p><nav className={styles.actions} aria-label="Espacios de Prisma">
   <Link prefetch={false} className={styles.button} href="/detroid/capitulos">Capítulos y escenarios →</Link>{prismaSeasonsFlag()&&<Link prefetch={false} className={styles.button} href="/detroid/temporadas">Temporadas · tu trayectoria de 12 meses →</Link>}{experienceEnabled&&<Link prefetch={false} className={styles.button} href="/detroid/experiencia">Árbol, retrospectivas y comparador →</Link>}{academyEnabled&&<Link prefetch={false} className={styles.button} data-hz-desktop href="/detroid/academia">Mi formación y evidencia →</Link>}
  </nav></header>
  <div className={styles.grid}>
   <section className={styles.panel}><p className={styles.eyebrow}>PROGRESO DE CAPÍTULOS</p><h2>{next?.title??(chapters?'Consulta tu recorrido':'Progreso no disponible')}</h2>{chapters?.length?<><p>{chapters.filter(c=>c.completed).length} de {chapters.length} capítulos accesibles completados.</p><progress aria-label="Capítulos accesibles completados" max={chapters.length} value={chapters.filter(c=>c.completed).length}/></>:<p className="gds-empty-inline">Sin información suficiente para calcular el progreso.</p>}{next&&<Link prefetch={false} className={styles.button} href={'/detroid?chapter='+next.chapter}>Abrir capítulo disponible →</Link>}</section>
   <section className={styles.panel}><p className={styles.eyebrow}>EXPERIENCIAS GUARDADAS RECIENTES</p><h2>Continúa tu experiencia</h2>{records===null?<p>El historial no está disponible.</p>:available.length?<ul>{available.slice(0,3).map(a=><li key={a.id}><Link prefetch={false} href={'/detroid?attempt='+encodeURIComponent(a.id)}><span translate="no">{a.company}</span> · {a.updatedAt.slice(0,10)} →</Link></li>)}</ul>:<p className="gds-empty-inline">No hay experiencias guardadas disponibles para tu cuenta y plan.</p>}{experienceEnabled&&<Link prefetch={false} className={styles.button} href="/detroid/experiencia">Consultar historial autorizado →</Link>}</section>
  </div>
  <p className={styles.notice}>Las métricas de Prisma representan consecuencias simuladas. No conceden competencias validadas, certificaciones ni decisiones laborales.</p>
 </section></LocalizedContent>;
}
