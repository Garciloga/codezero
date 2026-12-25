import LocalizedServer from "../localization/server";
import Link from 'next/link';
import type {PerformanceDossier} from '../../../lib/enterprise-performance-dossier';
import styles from './enterprise-performance-dossier.module.css';
const names:Record<string,string>={draft:'Borrador',open:'Abierto',closed:'Cerrado',active:'Activo',completed:'Completado',cancelled:'Cancelado'};
export default function EnterprisePerformanceDossier({org,memberId,data}:{
 org:string;memberId:string;data:PerformanceDossier|null
}){
 if(!data||data.status!=='ready')return null;
 const q=new URLSearchParams({empresa:org});
 if(data.cycle)q.set('ciclo',data.cycle.id);
 const management='/desempeno?'+q.toString();
 const self=encodeURIComponent(memberId),cycle=encodeURIComponent(data.cycle?.id??'');
 const plans='/desempeno/planes/'+self+'?empresa='+encodeURIComponent(org);
 return <LocalizedServer><section className={styles.root} aria-label="Desempeño 360° y carrera con evidencia humana">
  <header className={styles.hero}><div>
   <h2>Evaluación de desempeño 360° y carrera</h2>
   <p>Registros de evaluación humana y objetivos OKR. Independientes del avance académico y de PRISMA. No emiten automáticamente decisiones laborales.</p>
  </div><Link prefetch={false} href={management}>Abrir gestión de desempeño</Link></header>
  <div className={styles.grid}>
   <article className={styles.card}><h3>Ciclo de evaluación</h3>
    {data.cycle?<><strong translate="no">{data.cycle.name}</strong>
      <small>{names[data.cycle.state]??data.cycle.state} · hasta {data.cycle.endsOn}</small>
      {data.review===null?<p>No es posible consultar el estado de las evaluaciones autorizadas.</p>:<>
       <p>Autoevaluación: <strong>{data.review.selfSubmitted?'Enviada':'Sin envío visible'}</strong></p>
       <p>Evaluación del líder: <strong>{data.review.managerSubmitted?'Enviada':'Sin envío visible'}</strong></p>
      </>}</>:<p className="gds-empty-inline">No hay ciclos visibles de esta empresa.</p>}
    {data.overall&&data.overall.overall!==null&&<p>Resultado global: <strong>{Number(data.overall.overall).toFixed(2)}</strong>{data.overall.external!==null&&<small> · interno {Number(data.overall.internal).toFixed(2)} · externos {Number(data.overall.external).toFixed(2)} ({data.overall.externalWeight}%)</small>}</p>}
    <p>Los comentarios y calificaciones individuales de pares y reportes ascendentes no aparecen en este expediente.</p>
   </article>
   <article className={styles.card}><h3>Brechas de competencias</h3>
    {!data.cycle?<p>Se necesita un ciclo de evaluación.</p>:
     data.gaps===null?<p>La comparación no está disponible para este usuario o sus permisos.</p>:
     data.gaps.length?<><ul>{data.gaps.slice(0,6).map(g=><li key={g.key}>
      <strong>{g.key.replace(/_/g,' ')}</strong>
      <small>Observado: {g.current===null?'—':g.current.toFixed(1)} / 5 · Requerido: {g.required.toFixed(1)} / 5</small>
      {g.gap!==null&&<small>{g.gap>0?'Brecha '+g.gap.toFixed(1):'Nivel requerido alcanzado'}</small>}
     </li>)}</ul>
     <Link prefetch={false} href={'/desempeno/brechas/'+cycle+'/'+self+'?empresa='+encodeURIComponent(org)}>Consultar radar completo</Link>
     </>:<p className="gds-empty-inline">Sin datos suficientes para calcular brechas en este ciclo.</p>}
    {data.gapsIncomplete&&<p role="status">La consulta de brechas fue parcial o restringida.</p>}
   </article>
   <article className={styles.card}><h3>Planes de carrera · OKR</h3>
    {data.plans===null?<p>Planes de carrera no disponibles para este rol.</p>:
     data.plans.length?<ul>{data.plans.map(p=><li key={p.id}>
      <strong><span translate="no">{p.objective}</span></strong>
      <small>{names[p.state]??p.state}{p.dueOn?' · vence '+p.dueOn:''}</small>
      <small>{p.achieved===null?'Progreso no disponible':p.achieved+' / '+p.results+' resultados clave alcanzados'}</small>
      {p.progress!==null&&<div className={styles.track} role="progressbar" aria-label={'Progreso de '+p.objective}
        aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={100}><i style={{width:p.progress+'%'}}/></div>}
     </li>)}</ul>:<p className="gds-empty-inline">No hay objetivos OKR registrados para esta persona.</p>}
    <Link prefetch={false} href={plans}>Abrir planes y resultados clave</Link>
   </article>
  </div>
  <p className={styles.notice}>Los promedios 360° se obtienen del procedimiento autorizado y no revelan calificaciones individuales. Toda acción sobre el desempeño requiere revisión y autorización humana.</p>
 </section></LocalizedServer>;
}
