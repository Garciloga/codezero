'use client';

import LocalizedClient from "../components/localization/client";
import {useId,useRef,useState} from 'react';
import {progressChartLabels} from '../../lib/localization/mobile-experience';
import {dashboardAvailability} from '../../lib/dashboard-availability';
import type {HomeInsights} from '../../lib/home-insights';
import { Button } from "../ui";

type Props={data:HomeInsights;self:boolean;locale:string};
export default function ProgressVisuals({data,self,locale}:Props){
  const [selected,setSelected]=useState<string|null>(null);
  const [selectedPoint,setSelectedPoint]=useState<number|null>(null);
  const chartDialog=useRef<HTMLDialogElement>(null);
  const chartTitleId=useId();
  const chartWords=progressChartLabels[locale as keyof typeof progressChartLabels]??progressChartLabels.es;
  const available=dashboardAvailability(data.errors);
  const progressError=!available.progress;
  const evidenceError=!available.evidence;
  const percent=progressError?null:data.percent;
  const points=data.rows[0]?.timeline??[];
  const date=(at:string)=>new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',timeZone:'America/Mexico_City'}).format(new Date(at));
  const keys=data.competencyKeys;
  const selectedCell=data.rows.flatMap(p=>p.competencies.map(c=>({id:p.user_id+':'+c.key,person:p.display_name,...c}))).find(c=>c.id===selected);
  const description=selectedCell?`${selectedCell.person} · ${selectedCell.name}: ${evidenceError?'No disponible':selectedCell.count<3?'Evidencia insuficiente':`nivel ${selectedCell.level} de 4; esperado ${selectedCell.expected??'sin definir'}; ${selectedCell.count} evidencias`}.`:'Selecciona una celda para consultar el nivel y la evidencia.';
  const chosenPoint=points[selectedPoint??-1];
  const trendChart=<svg className="inicio-trend" viewBox="0 0 480 190" role="group" aria-label={chartWords.title}>
    {[0,1,2,3,4].map(level=><g key={level}><line x1="36" x2="450" y1={155-level*32} y2={155-level*32} className="inicio-chart-grid"/><text x="12" y={160-level*32}>{level}</text></g>)}
    {points.map((p,i)=>{const x=points.length===1?243:48+i*390/(points.length-1);const prev=points[i-1];return p.level===null?null:<g key={p.at}>
      {prev?.level!==null&&prev&&<line x1={48+(i-1)*390/(points.length-1)} y1={155-prev.level*32} x2={x} y2={155-p.level*32} className="inicio-chart-line" pointerEvents="none"/>}
      <circle className="inicio-chart-hit" cx={x} cy={155-p.level*32} r="22" fill="transparent" stroke="none" role="button" tabIndex={0} aria-label={date(p.at)+": "+p.level+"/4"} aria-pressed={selectedPoint===i} onClick={()=>setSelectedPoint(i)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setSelectedPoint(i);}}}/>
      <circle cx={x} cy={155-p.level*32} r={selectedPoint===i?8:6} className="inicio-chart-point" aria-hidden="true" pointerEvents="none"/>
    </g>;})}
  </svg>;
  return <LocalizedClient><section className="inicio-visuals" aria-label="Tu avance en gráficas">
    <div className="inicio-card inicio-progress-card">
      <div className="inicio-card-head"><h2>{self?'Tu avance, de un vistazo':'Pulso del equipo'}</h2><span className="inicio-pill none">{data.period}</span></div>
      <div className="inicio-progress-body">
        <div className="inicio-ring" role="img" aria-label={percent===null?'Avance no disponible':`${percent}% de avance${self?'':' promedio por persona'}`}>
          <svg viewBox="0 0 160 160" aria-hidden="true"><circle className="inicio-ring-track" cx="80" cy="80" r="64"/><circle className="inicio-ring-fill" cx="80" cy="80" r="64" pathLength="100" strokeDasharray={`${percent??0} 100`} transform="rotate(-90 80 80)"/></svg>
          <div><strong>{percent===null?'—':`${percent}%`}</strong><span>{self?'completado':'promedio'}</span></div>
        </div>
        <div className="inicio-progress-copy"><h3>{percent===null?(progressError?'Lectura no disponible':'Tu siguiente paso cuenta'):percent===100?'Un objetivo alcanzado':'Cada paso construye tu avance'}</h3><p className="inicio-muted">{progressError?'Vuelve a cargar para consultar tus actividades.':data.total?`${data.completed} de ${data.total} actividades asignadas completadas.`:'Las gráficas se actualizarán cuando tengas actividades asignadas.'}</p>{!self&&<p className="inicio-muted">Promedio de {data.measured} de {data.assigned} personas con asignaciones y datos válidos.</p>}</div>
      </div>
    </div>
    {self&&<div className="inicio-card inicio-trend-card"><div className="inicio-card-head"><h2>Evolución validada</h2><span className="inicio-pill none">Nivel / 4</span></div>
      {evidenceError?<p className="inicio-empty">La evolución no está disponible. Vuelve a cargar para reintentar.</p>:points.some(p=>p.level!==null)?<>
        <div className="inicio-chart-scroll" role="region" aria-label={chartWords.title} tabIndex={0}>{trendChart}</div>
        <p className="inicio-chart-tooltip" role="status">{chosenPoint?date(chosenPoint.at)+": "+chosenPoint.level+"/4":chartWords.hint}</p>
        <Button variant="secondary" aria-haspopup="dialog" onClick={()=>chartDialog.current?.showModal()}>{chartWords.expand}</Button>
        <dialog ref={chartDialog} className="inicio-chart-dialog" aria-labelledby={chartTitleId}>
          <header><h2 id={chartTitleId}>{chartWords.title}</h2><Button variant="secondary" onClick={()=>chartDialog.current?.close()}>{chartWords.close}</Button></header>
          <div className="inicio-chart-scroll" role="region" aria-label={chartWords.title} tabIndex={0}>{trendChart}</div>
          <p role="status">{chosenPoint?date(chosenPoint.at)+": "+chosenPoint.level+"/4":chartWords.hint}</p>
        </dialog>
        <div className="inicio-chart-values">{points.map(p=><div key={p.at}><time dateTime={p.at}>{date(p.at)}</time><strong>{p.level===null?'Sin evidencia':`${p.level}/4`}</strong><small>{p.count} competencias medidas</small></div>)}</div>
      </>:<p className="inicio-empty">Aún no hay evidencia suficiente para dibujar tu evolución. Cada competencia requiere al menos tres evidencias válidas.</p>}
      <p className="inicio-muted">Media de competencias validadas en cada corte. Los cortes sin evidencia se mantienen vacíos.</p>
    </div>}
    <div className="inicio-card inicio-heat-card"><div className="inicio-card-head"><h2>{self?'Mapa de tus competencias':'Mapa de calor del equipo'}</h2><span className="inicio-pill none">Nivel validado</span></div>
      <p className="inicio-muted">{self?'Explora tus fortalezas y los siguientes niveles de tu desarrollo.':'Consulta las competencias de las personas autorizadas en los filtros actuales.'} Cada celda incluye su valor; el color acompaña la lectura.</p>
      {!data.rows.length?<p className="inicio-empty">No hay personas visibles con los filtros actuales.</p>:!keys.length?<p className="inicio-empty">Aún no hay competencias disponibles.</p>:<div className="inicio-heat-scroll" role="region" aria-label="Mapa de competencias desplazable" tabIndex={0}><table className="inicio-heatmap"><caption className="sr-only">Nivel validado de cero a cuatro por competencia y persona</caption><thead><tr><th scope="col">{self?'Tu perfil':'Persona'}</th>{keys.map(key=><th scope="col" key={key}>{data.rows.flatMap(p=>p.competencies).find(c=>c.key===key)?.name??key}</th>)}</tr></thead><tbody>{data.rows.map(p=><tr key={p.user_id}><th scope="row" translate="no">{p.display_name}</th>{keys.map(key=>{const c=p.competencies.find(c=>c.key===key);const valid=!evidenceError&&c&&c.count>=3;const id=p.user_id+':'+key;return <td key={key}><button type="button" className={`inicio-heat-button heat-${valid?c.level:'empty'}`} aria-pressed={selected===id} aria-label={`${p.display_name}, ${c?.name??key}: ${evidenceError?'no disponible':valid?`nivel ${c.level} de 4`:'evidencia insuficiente'}`} onClick={()=>setSelected(id)}>{valid?`${c.level}/4`:'—'}</button></td>;})}</tr>)}</tbody></table></div>}
      <p className="inicio-heat-detail" role="status" aria-live="polite">{description}</p>
      <div className="inicio-heat-legend" aria-label="Escala del mapa"><span>— Sin evidencia suficiente</span>{[0,1,2,3,4].map(n=><span key={n}><i className={`heat-${n}`} aria-hidden="true"/>{n}/4</span>)}</div>
      <p className="inicio-muted">Al menos tres evidencias válidas por competencia. La autoevaluación no acredita niveles.</p>
    </div>
  </section></LocalizedClient>;
}
