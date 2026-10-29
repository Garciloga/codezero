import Link from 'next/link';
import {notFound} from 'next/navigation';
import {COMPETENCIES,type CompetencyKey} from '../../../lib/competency-matrix';
import {ROLE_WORKFLOWS} from '../../../lib/career-role-workflows';
import {isUuid} from '../../../lib/workspace-sandbox';
import {careerGPSSandboxEnabled,readCareerGPSSandbox} from '../../../lib/future-modules/career-gps-server';
import styles from '../../components/orbit-surface.module.css';
import own from './career-gps.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Career GPS · Garciloga',robots:{index:false,follow:false}};
type Query={organization_id?:string;position?:string};
const competencyName=(key:string)=>Object.hasOwn(COMPETENCIES,key)?COMPETENCIES[key as CompetencyKey]:key;
const positionName=(key:string)=>ROLE_WORKFLOWS[key as keyof typeof ROLE_WORKFLOWS]?.title??key;
const levelText=(v:number|null)=>v===null?'Sin evidencia suficiente':v+'/4';

/** Enterprise sandbox preview, not a released capability. No personal history,
 * source rows, simulated performance scores, employer judgments or certificates
 * are exposed through this page. */
export default async function CareerGPSPage({searchParams}:{searchParams:Promise<Query>}){
  if(!careerGPSSandboxEnabled())notFound();
  const query=await searchParams;
  if(query?.organization_id!==undefined&&!isUuid(query.organization_id))notFound();
  if(query.position!==undefined&&(!/^[a-z0-9_]{1,80}$/.test(query.position)))notFound();
  const result=await readCareerGPSSandbox({
    organizationId:query.organization_id??null,
    ...(query.position?{targetPositionKey:query.position}:{}),
  });
  if(!result.ok)notFound();
  const view=result.value;
  const unknown=view.gaps.filter(g=>g.explanation==='UNKNOWN_EVIDENCE').length;
  const gaps=view.gaps.filter(g=>g.explanation==='BELOW_TARGET').length;
  const met=view.gaps.filter(g=>g.explanation==='TARGET_MET').length;
  return <main className={styles.surface+' '+own.root}>
    <section className={styles.hero}>
      <p className={styles.eyebrow}>Garciloga · Evolution · Vista de desarrollo</p>
      <h1>Career GPS</h1>
      <p className={styles.muted}>Explora las brechas de aprendizaje frente a un puesto de referencia. Solo se utiliza la evidencia profesional autorizada para tu cuenta; no se evalúa empleabilidad, se asignan puestos ni se emiten competencias.</p>
      <p className={own.preview}>Vista previa privada de laboratorio · No disponible en producción</p>
      <form method="get" className={own.controls}>
        {query.organization_id&&<input type="hidden" name="organization_id" value={query.organization_id}/>}
        <label htmlFor="career-gps-target">Puesto de referencia</label>
        <select id="career-gps-target" name="position" defaultValue={view.positionKey}>
          {view.availablePositions.map(p=><option key={p.key} value={p.key}>{positionName(p.key)}</option>)}
        </select>
        <button type="submit" className={styles.button}>Comparar competencias</button>
      </form>
    </section>
    <section className={own.metrics} aria-label="Resumen de aprendizaje">
      <article className={styles.metric}><span>Objetivos respaldados</span><strong>{met}</strong><small className={styles.muted}>Con evidencia suficiente</small></article>
      <article className={styles.metric}><span>Brechas verificables</span><strong>{gaps}</strong><small className={styles.muted}>Para orientar prácticas</small></article>
      <article className={styles.metric}><span>Evidencia pendiente</span><strong>{unknown}</strong><small className={styles.muted}>No equivale a nivel cero</small></article>
    </section>
    <section className={styles.panel}>
      <h2>Competencias y prácticas</h2>
      <p className={styles.muted}>Puesto: {positionName(view.positionKey)} · versión {view.positionVersion}. Cada actividad sugerida procede del catálogo publicado; no acredita competencias.</p>
      <ul className={own.cards}>
        {view.gaps.map(g=><li className={own.card} key={g.competencyId}>
          <div className={own.cardTop}>
            <h3>{competencyName(g.competencyId)}</h3>
            <span className={own.status} data-status={g.explanation}>
              {g.explanation==='UNKNOWN_EVIDENCE'?'Evidencia pendiente':
               g.explanation==='TARGET_MET'?'Objetivo observado':'Por desarrollar'}
            </span>
          </div>
          <dl className={own.details}>
            <div><dt>Observado</dt><dd>{levelText(g.currentVerifiedLevel)}</dd></div>
            <div><dt>Meta</dt><dd>{g.targetLevel}/4</dd></div>
            <div><dt>Brecha</dt><dd>{g.gap===null?'No evaluable':g.gap===0?'Sin brecha':g.gap+' niveles'}</dd></div>
          </dl>
          {g.activities.length>0?<div>
            <p className={own.label}>Prácticas publicadas relacionadas</p>
            <ul className={own.activities}>{g.activities.map(a=><li key={a.key}>{a.href?<Link prefetch={false} href={a.href}>{a.title}</Link>:a.title}</li>)}</ul>
          </div>:<p className={styles.muted}>No hay prácticas publicadas correspondientes en el catálogo actual.</p>}
        </li>)}
      </ul>
    </section>
    <nav className={own.footer} aria-label="Continuar aprendizaje">
      <Link prefetch={false} className={styles.button} href={'/role-training/career-map'+(query.organization_id?'?organization_id='+encodeURIComponent(query.organization_id):'')}>Mapa de carrera</Link>
      <Link prefetch={false} className={styles.button} href="/competencies">Evidencia de competencias</Link>
    </nav>
    <p className={styles.muted}>Consulta generada de forma privada. Los resultados son recomendaciones formativas, no evaluaciones laborales ni decisiones automáticas.</p>
  </main>;
}
