import Link from 'next/link';
import {BI_COMPARISON_REASONS,type OrbitBusinessView} from '../../lib/orbit-bi-view';
import OrbitBusinessTrends from './orbit-business-trends';
import OrbitBusinessComparison from './orbit-business-comparison';
import OrbitBusinessHeatmap from './orbit-business-heatmap';
import styles from './orbit-surface.module.css';

export default function OrbitBusinessPanel({data,section,locale}:{data:OrbitBusinessView;section:string;locale:string}){
 const display=(value:number|null)=>value===null?'Sin datos':value.toLocaleString(locale);
 const coverage=(covered:number|null,expected:number|null)=>covered===null||expected===null?'Sin cobertura disponible':covered+' / '+expected+' días';
 return <>
  <p className={styles.notice}>Fuente real autorizada · {data.period.from} a {data.period.to} (UTC). Comparación: {data.period.previousFrom} a {data.period.previousTo}; ventanas de {data.period.days} días. «Sin datos» no equivale a cero.</p>
  {(section==='overview'||section==='participation')&&<section className={styles.metrics} aria-label="Indicadores empresariales autorizados">
   {data.measures.map(measure=><article className={styles.metric} key={measure.key}>
    <span>{measure.label}</span><strong>{display(measure.value)}</strong>
    <small>{measure.kind==='flow'?'Total del periodo':'Último registro disponible'}{measure.asOfDay?' · '+measure.asOfDay:''}</small>
    <span>Anterior: {display(measure.previous)}</span>
    <small>{measure.change===null?'Sin variación comparable':(measure.change>0?'+':'')+measure.change.toLocaleString(locale)+'%'} · {BI_COMPARISON_REASONS[measure.status]}</small>
    <small>Cobertura actual: {coverage(measure.coveredDays,measure.expectedDays)}. Anterior: {coverage(measure.previousCoveredDays,measure.previousExpectedDays)}{measure.previousAsOfDay?' · Dato al '+measure.previousAsOfDay:''}.</small>
   </article>)}
  </section>}
  {section==='trends'&&<OrbitBusinessComparison data={data} locale={locale}/>}
  {section==='trends'&&<OrbitBusinessHeatmap data={data}/>}
  {(section==='overview'||section==='trends')&&<OrbitBusinessTrends data={data}/>}
  {section==='reports'&&<section className={styles.panel}>
   <h2>Informes empresariales autorizados</h2><p>Las descargas conservan el periodo y usan el servicio BI existente, que vuelve a validar la sesión y los permisos. No incluyen expedientes, decisiones privadas ni desgloses por equipos.</p>
   <nav className={styles.actions} aria-label="Informes y exportaciones empresariales">
    <Link prefetch={false} className={styles.button} href={data.reportHref}>Abrir informe empresarial →</Link>
    {data.exports.map(item=><a className={styles.button} key={item.href} href={item.href}>{item.label}</a>)}
   </nav>
  </section>}
 </>;
}
