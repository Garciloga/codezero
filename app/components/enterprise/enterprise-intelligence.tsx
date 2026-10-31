import Link from 'next/link';
import type {OrganizationCommand} from '../../../lib/organization-command';
import {enterpriseIntelligence,type EnterpriseSignal} from '../../../lib/enterprise-intelligence';
import styles from './enterprise-intelligence.module.css';

function Person({signal}:{signal:EnterpriseSignal}){
  return signal.href?
    <Link prefetch={false} href={signal.href} className={styles.person}><span translate="no">{signal.personName}</span></Link>:
    <span className={styles.person} translate="no">{signal.personName}</span>;
}

/** Human-review support only; no algorithmic promotion or employee ranking. */
export default function EnterpriseIntelligence({data}:{data:OrganizationCommand}){
 const analysis=enterpriseIntelligence(data);
 if(analysis.status==='forbidden')return null;
 return <section className={styles.root} aria-labelledby="enterprise-intelligence-title">
  <header className={styles.header}>
   <div>
    <span className={styles.eyebrow}>GARCILOGA / INTELIGENCIA EMPRESARIAL</span>
    <h3 className={styles.heading} id="enterprise-intelligence-title">Oportunidades de desarrollo del equipo</h3>
    <p className={styles.subtitle}>Detecta fortalezas con evidencia, identifica brechas respecto a competencias esperadas y decide dónde acompañar mejor a cada persona.</p>
   </div>
   <span className={styles.tag}>Análisis explicable</span>
  </header>
  {analysis.status==='unavailable'?<p role="status" className={styles.empty}>Las evidencias o los perfiles de competencias están temporalmente no disponibles. No calculamos conclusiones parciales.</p>:<>
   <div className={styles.stats} aria-label="Indicadores de inteligencia empresarial">
    <div className={styles.metric}><strong>{analysis.people}</strong><span>Personas autorizadas</span></div>
    <div className={styles.metric}><strong>{analysis.assessed}</strong><span>Con competencias medidas</span></div>
    <div className={styles.metric}><strong>{analysis.needEvidence}</strong><span>Sin evidencia suficiente</span></div>
   </div>
   <div className={styles.columns}>
    <article className={styles.column}>
     <h4>Fortalezas para explorar</h4>
     <p className={styles.desc}>Competencias demostradas con al menos tres evidencias. Pueden orientar conversaciones y nuevas experiencias.</p>
     {analysis.strengths.length?<ul className={styles.list}>{analysis.strengths.slice(0,6).map(s=><li key={s.personId}>
      <Person signal={s}/>
      <span className={styles.detail}>{s.competency} · nivel {s.level}/4</span>
      <span className={styles.note}>{s.evidenceCount} evidencias · No certifica idoneidad para otro puesto</span>
     </li>)}</ul>:<p className={styles.empty}>Todavía no hay fortalezas con evidencia suficiente para mostrar.</p>}
     {analysis.strengths.length>6&&<p className={styles.note}>Mostrando 6 de {analysis.strengths.length} personas con fortalezas observadas.</p>}
    </article>
    <article className={styles.column}>
     <h4>Brechas para acompañar</h4>
     <p className={styles.desc}>Diferencias medidas frente al nivel esperado del perfil formativo, no evaluaciones de desempeño.</p>
     {analysis.development.length?<ul className={styles.list}>{analysis.development.slice(0,6).map(s=><li key={s.personId}>
      <Person signal={s}/>
      <span className={styles.detail}>{s.competency} · nivel {s.level}/4, esperado {s.expected}/4</span>
      <span className={styles.note}>{s.evidenceCount} evidencias · Siguiente paso: práctica guiada y reevaluación</span>
     </li>)}</ul>:<p className={styles.empty}>No hay brechas verificables frente a un perfil formativo. Puede faltar un nivel esperado definido.</p>}
     {analysis.development.length>6&&<p className={styles.note}>Mostrando 6 de {analysis.development.length} oportunidades medidas.</p>}
    </article>
   </div>
   {analysis.withoutEvidence.length>0&&<details className={styles.unknown}>
    <summary>Planificar evaluación: {analysis.needEvidence} {analysis.needEvidence===1?'persona':'personas'} sin suficientes evidencias</summary>
    <p className={styles.desc}>No indica desempeño bajo: simplemente aún no existe una medición suficiente.</p>
    <ul>{analysis.withoutEvidence.slice(0,12).map(p=><li key={p.id}>{p.href?<Link prefetch={false} href={p.href}><span translate="no">{p.name}</span></Link>:<span translate="no">{p.name}</span>}</li>)}</ul>
    {analysis.withoutEvidence.length>12&&<p className={styles.note}>Se muestran 12 de {analysis.withoutEvidence.length}. Consulta Personas para revisar el resto.</p>}
   </details>}
   <p className={styles.evidence}>Se muestran únicamente colaboradores dentro de tu alcance autorizado. No hay clasificación automática de empleados, predicción de ascensos ni decisiones de personal. Toda acción requiere revisión humana.</p>
  </>}
 </section>;
}
