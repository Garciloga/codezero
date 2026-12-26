'use client';
import {chartObservations,chartPath} from '../../lib/orbit-analytics';
import {useLanguage} from './localization/provider';
import styles from './orbit-surface.module.css';

/** Chart and accessible table consume the SAME sanitized authorized observations.
 * Invalid/non-finite/negative values remain missing and never become zero. */
export default function OrbitChart({title,points,max,unit}:{
 title:string;points:{label:string;value:number|null}[];max:number;unit:string
}){
 const {t}=useLanguage();
 const safe=chartObservations(points);
 const observedMax=safe.reduce((highest,p)=>Math.max(highest,p.value??0),1);
 const scale=Number.isFinite(max)&&max>0?Math.max(max,observedMax):observedMax;
 const valid=safe.some(p=>p.value!==null);
 return <section className={styles.panel}>
  <h2>{title}</h2>
  {valid?<svg className={styles.chart} viewBox="0 0 640 220" role="img" aria-label={title+' · '+unit}>
   <title>{title+'. '+t('Valores en')+' '+unit+'; '+t('consulta la tabla de datos.')}</title>
   {[0,1,2,3,4].map(i=><g key={i}><path d={'M32 '+(180-i*36)+' H608'} fill="none" stroke="currentColor" opacity=".15"/><text x="2" y={184-i*36} fill="currentColor" fontSize="10">{Math.round(scale*i/4)}</text></g>)}
   <defs><linearGradient id={'ep2-orbit-'+title.replace(/[^a-z0-9]/gi,'')} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".28"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
   {safe.length>1&&safe.every(p=>p.value!==null)&&<path d={chartPath(safe.map(p=>p.value),scale)+' L608 180 L32 180 Z'} fill={'url(#ep2-orbit-'+title.replace(/[^a-z0-9]/gi,'')+')'} stroke="none"/>}
   <path d={chartPath(safe.map(p=>p.value),scale)} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
   {safe.map((p,i)=>p.value===null?null:<circle key={p.label+':'+i} cx={32+(safe.length<2?0:i*576/(safe.length-1))} cy={180-Math.min(1,p.value/scale)*144} r="4" fill="currentColor"><title>{p.label+': '+p.value+' '+unit}</title></circle>)}
   <text x="32" y="210" fontSize="11" fill="currentColor">{safe[0]?.label}</text>
   <text x="608" y="210" textAnchor="end" fontSize="11" fill="currentColor">{safe.at(-1)?.label}</text>
  </svg>:<p>{t('Sin evidencia suficiente para dibujar esta serie.')}</p>}
  <details><summary>{t('Consultar datos de la gráfica')}</summary>
   <div className={styles.scroll}><table>
    <caption>{title} · {unit}</caption>
    <thead><tr><th scope="col">{t('Periodo')}</th><th scope="col">{t('Valor')}</th></tr></thead>
    <tbody>{safe.map((p,i)=><tr key={p.label+':'+i}><th scope="row">{p.label}</th><td>{p.value===null?t('Sin datos'):p.value+' '+unit}</td></tr>)}</tbody>
   </table></div>
  </details>
 </section>;
}
