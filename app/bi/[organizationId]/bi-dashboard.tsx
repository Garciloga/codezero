'use client';
import {useRef,useState} from 'react';
import Link from 'next/link';
import {useLanguage} from '../../components/localization/provider';
import {biMobileLabels,progressChartLabels} from '../../../lib/localization/mobile-experience';
import type {BIReport,MeasureKey} from '../../../lib/business-intelligence/engine.mjs';
import styles from './bi-dashboard.module.css';
import {formatBIValue as display} from '../../../lib/business-intelligence/format.mjs';
import { DatePicker, Select } from "../../ui";

const biLabel=(measure:{key:MeasureKey;label:string})=>measure.key==='revenue_cents'?'Ingresos confirmados (MXN)':measure.label;
const COMPARISON_REASONS={
 valid:'Comparable',missing_current:'Sin datos actuales',missing_previous:'Sin datos anteriores',
 stale_current:'Corte actual desactualizado',stale_previous:'Corte anterior desactualizado',
 zero_baseline:'Base anterior igual a cero',unsafe_ratio:'Variación fuera del rango de precisión seguro'
} as const;
export default function BIDashboard({report,organizationName}:{report:Omit<BIReport,'observations'>;organizationName:string}){
 const {locale}=useLanguage();
 const words=biMobileLabels[locale];
 const chartWords=progressChartLabels[locale];
 const chartDialog=useRef<HTMLDialogElement>(null);
 const chartTrigger=useRef<HTMLButtonElement>(null);
 const filtersDialog=useRef<HTMLDialogElement>(null);
 const filtersTrigger=useRef<HTMLButtonElement>(null);
 const measureLabel=(key:MeasureKey)=>biLabel(report.measures.find(m=>m.key===key)??{key,label:key});
 const [metric,setMetric]=useState<MeasureKey>('activity_events');
 const [index,setIndex]=useState(Math.max(0,report.trend.length-1));
 const series=report.trend.map(p=>p.values[metric]);
 const actual=series.filter((n):n is number=>n!==null);
 const max=Math.max(1,...actual);
 const coords=series.map((n,i)=>n===null?null:{
  x:32+(report.trend.length===1?0:696*i/(report.trend.length-1)),
  y:202-170*n/max
 });
 let path='';
 coords.forEach((p,i)=>{if(p)path+=(i>0&&coords[i-1]?' L ':' M ')+p.x.toFixed(1)+' '+p.y.toFixed(1);});
 const point=report.trend[Math.min(index,report.trend.length-1)];
 const simulated=report.source==='simulated';
 const params=new URLSearchParams({from:report.bounds.from,to:report.bounds.to,segment:report.selectedSegment,mode:report.source});
 const exportUrl='/api/bi/'+encodeURIComponent(report.organizationId)+'/export?'+params.toString();
 const domains=[['usage','Uso y adopción'],['customers','Clientes'],['workforce','Plantilla'],['support','Soporte'],['billing','Monetización']];
 const trendChart=(<svg role="group" aria-label={'Serie temporal de '+measureLabel(metric)} className={styles.chart} viewBox="0 0 760 240">
      <path d="M32 30 V202 H728" fill="none" stroke="currentColor" strokeOpacity=".6"/>
      <path d="M32 116 H728" stroke="currentColor" strokeOpacity=".2" strokeDasharray="4 4"/>
      {path&&<path d={path} stroke="currentColor" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>}
      {coords.map((p,i)=>p?<g key={i}><circle cx={p.x} cy={p.y} r="22" fill="transparent" role="button" tabIndex={0} aria-label={report.trend[i].day+": "+display(series[i],metric)} aria-pressed={i===index} onClick={()=>setIndex(i)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setIndex(i);}}}/><circle cx={p.x} cy={p.y} r={i===index?5:2.5} fill="currentColor" pointerEvents="none"/></g>:null)}
      <text x="34" y="23" fontSize="12" fill="currentColor">{display(max,metric)}</text>
      <text x="32" y="225" fontSize="12" fill="currentColor">{report.bounds.from}</text>
      <text x="728" y="225" textAnchor="end" fontSize="12" fill="currentColor">{report.bounds.to}</text>
    </svg>);
 const filtersForm=(<form method="get" className={styles.filters}>
    <DatePicker label="Desde (UTC)" name="from" defaultValue={report.bounds.from} mark="required" />
    <DatePicker label="Hasta (UTC)" name="to" defaultValue={report.bounds.to} mark="required" />
    <label>Segmento<select name="segment" defaultValue={report.selectedSegment}>
      <option value="all">Todos</option>{report.segments.map(s=><option key={s} value={s}>{s}</option>)}
    </select></label>
    <Select label="Origen" name="mode" defaultValue={report.source} options={[{ id: "simulated", label: "Demostración simulada" }, { id: "live", label: "Datos reales autorizados" }]} />
    <button type="submit" className={styles.action}>Aplicar filtros</button>
   </form>);
 return <main className={'wrap '+styles.root}>
   <header className={styles.top}>
    <div><span className={styles.eyebrow}>Garciloga · Business Intelligence</span><h1>Tablero ejecutivo</h1>
     <p>{organizationName} · Indicadores consolidados de la organización</p></div>
    <Link className={styles.action} href="/dashboard">Volver al inicio</Link>
   </header>
   <aside role="status" className={styles.warning}>
    <strong>{simulated?'DEMOSTRACIÓN — TODOS LOS VALORES SON SIMULADOS':'FUENTE REAL AUTORIZADA'}</strong>
    <p>{simulated?'Estas cifras son ficticias y no representan clientes, empleados, pagos ni actividad real.':
       'Cada métrica procede del contrato de lectura autorizado. Las ausencias de datos no se sustituyen por ceros.'}</p>
   </aside>
   <div className={styles.desktopFilters}>{filtersForm}</div>
   <button ref={filtersTrigger} type="button" className={styles.mobileFilters+' '+styles.action} aria-haspopup="dialog" onClick={()=>filtersDialog.current?.showModal()}>{words.filters}</button>
   <dialog ref={filtersDialog} className={styles.filterSheet} aria-labelledby="bi-filter-title" onClose={()=>filtersTrigger.current?.focus()}>
    <header><h2 id="bi-filter-title">{words.filters}</h2><button type="button" className={styles.action} onClick={()=>filtersDialog.current?.close()}>{words.close}</button></header>
    {filtersForm}
   </dialog>
   <p>Período: {report.bounds.from} a {report.bounds.to}; comparación: {report.bounds.previousFrom} a {report.bounds.previousTo} (UTC). Ambos de {report.bounds.days} días.</p>
   <nav aria-label="Descargar reportes" className={styles.actions}>
    <a className={styles.action} href={exportUrl+'&format=csv&scope=summary'}>Resumen CSV</a>
    <a className={styles.action} href={exportUrl+'&format=xlsx&scope=summary'}>Resumen Excel</a>
    <a className={styles.action} href={exportUrl+'&format=csv&scope=trend'}>Tendencia CSV</a>
    <a className={styles.action} href={exportUrl+'&format=xlsx&scope=trend'}>Tendencia Excel</a>
    {(simulated||report.segments.length>0)&&<>
      <a className={styles.action} href={exportUrl+'&format=csv&scope=detail'}>Detalle CSV</a>
      <a className={styles.action} href={exportUrl+'&format=xlsx&scope=detail'}>Detalle Excel</a>
    </>}
   </nav>
   <section className={styles.panel} aria-labelledby="bi-quality">
    <h2 id="bi-quality">Calidad y cobertura de indicadores</h2>
    <p role="status">Indicadores con valor disponible: <strong>{report.quality.availableMeasures} de {report.quality.totalMeasures}</strong>. Variaciones comparables: <strong>{report.quality.comparableMeasures} de {report.quality.totalMeasures}</strong>. Los valores disponibles pueden corresponder a fechas anteriores.</p>
    <p>Flujos con cobertura completa: <strong>{report.quality.completeCurrentFlows} de {report.quality.totalFlows}</strong> en el período actual y <strong>{report.quality.completePreviousFlows} de {report.quality.totalFlows}</strong> en el período anterior. Esta cobertura no sustituye la conciliación contra las fuentes.</p>
    {report.quality.missingMeasures.length>0&&<p><strong>Sin valor suficiente:</strong> {report.quality.missingMeasures.map(key=>measureLabel(key)).join(', ')}.</p>}
    {report.quality.incompleteFlows.length>0&&<p><strong>Flujos con días faltantes (actual):</strong> {report.quality.incompleteFlows.map(key=>measureLabel(key)).join(', ')}. Sus totales no se calculan con cobertura parcial.</p>}
    {report.quality.incompletePreviousFlows.length>0&&<p><strong>Flujos con días faltantes (anterior):</strong> {report.quality.incompletePreviousFlows.map(key=>measureLabel(key)).join(', ')}. Las comparaciones históricas requieren la ventana completa.</p>}
    {report.quality.staleSnapshots.length>0&&<p><strong>Último registro anterior al cierre:</strong> {report.quality.staleSnapshots.map(key=>measureLabel(key)).join(', ')}.</p>}
    {!report.quality.adoptionAvailable&&<p>La adopción del último día no puede calcularse con los datos disponibles.</p>}
    {!report.quality.missingMeasures.length&&!report.quality.incompleteFlows.length&&!report.quality.staleSnapshots.length&&report.quality.adoptionAvailable&&<p>Hay valores disponibles al cierre para los indicadores previstos. Esto no certifica exactitud ni conciliación con las fuentes de origen.</p>}
    <p><small>El diagnóstico usa solo los agregados autorizados para el período seleccionado; no accede a expedientes ni datos personales.</small></p>
   </section>
   <section aria-labelledby="bi-adoption"><h2 id="bi-adoption">Adopción diaria</h2>
    <div className={styles.tiles}><article className={styles.tile}>
      <p>Usuarios activos / registrados, último día</p>
      <strong className={styles.value}>{report.adoption.value===null?'Sin datos':report.adoption.value+'%'}</strong>
      <p>Cambio frente al último día previo: {report.adoption.changePp===null?'No calculable':report.adoption.changePp+' puntos porcentuales'}</p>
      {simulated&&<small className={styles.source}>SIMULADO</small>}
    </article></div>
    <p>Se calcula únicamente cuando existen ambos conteos del mismo día. No representa usuarios únicos del período.</p>
   </section>
   {domains.map(([domain,title])=><section key={domain} aria-label={title}>
     <h2>{title}</h2><div className={styles.tiles}>
      {report.measures.filter(m=>m.domain===domain).map(m=><article className={styles.tile} key={m.key}>
       <div>{biLabel(m)}</div>
       <strong className={styles.value}>{display(m.value,m.key)}</strong>
       <p>Anterior: {display(m.previous,m.key)} · Variación: {m.changePct===null?'No comparable':m.changePct+'%'}</p>
       {m.comparisonStatus!=='valid'&&<p>Motivo: {COMPARISON_REASONS[m.comparisonStatus]}</p>}
       <p>Cobertura anterior: {m.previousCoveredDays}/{m.previousExpectedDays} días{m.previousAsOfDay?' · Dato al '+m.previousAsOfDay:''}</p>
       <p>Cobertura: {m.coveredDays}/{m.expectedDays} días{m.kind==='snapshot'&&m.asOfDay?' · Dato al '+m.asOfDay:''}{m.coveredDays<m.expectedDays?' · Cobertura parcial':''}</p>
       <small className={styles.source}>{simulated?'SIMULADO':'REAL'} · {m.kind==='flow'?'Total del período':'Último valor'}</small>
      </article>)}
     </div>
    </section>)}
   <section className={styles.panel} aria-labelledby="bi-trends">
    <h2 id="bi-trends">Tendencia interactiva</h2>
    <label>Indicador<select value={metric} onChange={e=>{setMetric(e.target.value as MeasureKey);setIndex(report.trend.length-1);}}>
     {report.measures.map(m=><option key={m.key} value={m.key}>{biLabel(m)}</option>)}
    </select></label>
    <div className={styles.chartScroll}>{trendChart}</div>
    <button ref={chartTrigger} type="button" className={styles.action} aria-haspopup="dialog" onClick={()=>chartDialog.current?.showModal()}>{chartWords.expand}</button>
    <dialog ref={chartDialog} className={styles.chartDialog} aria-labelledby="bi-chart-title" onClose={()=>chartTrigger.current?.focus()}>
     <header><h2 id="bi-chart-title">Tendencia interactiva</h2><button type="button" className={styles.action} onClick={()=>chartDialog.current?.close()}>{chartWords.close}</button></header>
     <div className={styles.chartScroll}>{trendChart}</div>
     <p role="status">{point?.day}: {display(point?.values[metric]??null,metric)}</p>
    </dialog>
    <label>Explorar día <input type="range" min="0" max={report.trend.length-1} value={index} onChange={e=>setIndex(Number(e.target.value))} aria-label="Seleccionar día de la tendencia"/></label>
    <p aria-live="polite"><strong>{point?.day}:</strong> {display(point?.values[metric]??null,metric)} {simulated?'(simulado)':''}</p>
    {!actual.length&&<p>No existen observaciones para este indicador.</p>}
    <details className={styles.seriesDetail}>
     <summary>Consultar datos de la tendencia en tabla</summary>
     <div className={styles.scroller} role="region" aria-label="Consultar datos de la tendencia en tabla" tabIndex={0}>
      <table>
       <caption>Serie diaria del indicador seleccionado: {measureLabel(metric)}. Fechas UTC; «Sin datos» indica valor desconocido.</caption>
       <thead><tr><th scope="col">Día (UTC)</th><th scope="col">Valor</th><th scope="col">Adopción diaria</th></tr></thead>
       <tbody>{report.trend.map(row=><tr key={row.day}>
        <th scope="row">{row.day}</th>
        <td><span className={styles.cellLabel}>Valor</span>{display(row.values[metric],metric)}</td>
        <td><span className={styles.cellLabel}>Adopción diaria</span>{row.adoptionRatePct===null?'Sin datos':row.adoptionRatePct+'%'}</td>
       </tr>)}</tbody>
      </table>
     </div>
    </details>
   </section>
   {(simulated||report.segments.length>0)&&<details className={styles.panel}><summary>Comparación por segmento</summary><div className={styles.scroller}>
    <table><caption>Indicadores por segmento de la organización para el período seleccionado</caption><thead><tr><th scope="col">Segmento</th>{report.measures.map(m=><th scope="col" key={m.key}>{biLabel(m)}</th>)}</tr></thead>
      <tbody>{report.breakdown.map(s=><tr key={s.segment}><th scope="row">{s.segment}</th>
       {report.measures.map(m=><td key={m.key}><span className={styles.cellLabel}>{biLabel(m)}</span>{display(s.values[m.key],m.key)}</td>)}</tr>)}</tbody>
    </table>
   </div></details>}
   <p><small>Los importes de ingresos del tablero y la tendencia se muestran en pesos MXN; las exportaciones numéricas conservan los valores originales en centavos. «Sin datos» nunca significa cero. Ingresos expresados en MXN a partir de centavos confirmados por la fuente. El cálculo del cobro pertenece a Billing. Generado: {report.generatedAt}.</small></p>
 </main>;
}
