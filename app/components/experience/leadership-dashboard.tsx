import LocalizedServer from "../localization/server";
import type {LeaderDashboardData} from '../../../lib/leader-dashboard-server';
import {leadershipOutline,type LeadershipOutlineNode} from '../../../lib/orbit-leadership-outline';
import Link from 'next/link';
import orbit from '../orbit-surface.module.css';
function safePercent(value:number|null|undefined){
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
}
function Outline({nodes,base,depth=0}:{nodes:LeadershipOutlineNode[];base:string;depth?:number}){
 return <LocalizedServer><ul className={orbit.hierarchyList}>{nodes.map(node=><li key={node.id}>
  {node.children.length?<details open={depth===0}><summary><span translate="no">{node.name}</span><strong>{node.percent===null?'Sin avance disponible':node.percent+'%'}</strong></summary><Outline nodes={node.children} base={base} depth={depth+1}/></details>:
   <div className={orbit.hierarchyPerson}><span translate="no">{node.name}</span><strong>{node.percent===null?'Sin avance disponible':node.percent+'%'}</strong></div>}
  {node.detached&&<p>Rama separada por registros cíclicos o límites de profundidad. Consulta la lista de personas autorizadas.</p>}
  {node.limited&&<p>La vista se acota por profundidad. Consulta la ficha o la lista para continuar.</p>}
  <Link prefetch={false} href={base+'/person/'+encodeURIComponent(node.id)}>Ficha autorizada →</Link>
 </li>)}</ul></LocalizedServer>;
}
export default function LeadershipDashboard({data,base}:{data:LeaderDashboardData;base:string}){
 const {own,hierarchy}=data;
 const ownPercent=safePercent(own?.percent);
 const outline=leadershipOutline(hierarchy.people,own?.user_id??'');
 return <LocalizedServer><section className={'gx-leadership-dashboard '+orbit.surface} aria-labelledby="gx-leadership-title">
  <header className={orbit.hero}><p className={orbit.eyebrow}>GARCILOGA · LIDERAZGO PROFESIONAL</p><h2 id="gx-leadership-title">Mi avance y los equipos que acompaño</h2><p className={orbit.muted}>Un líder también es integrante de un equipo. Tu progreso es independiente del de las personas bajo tu responsabilidad.</p></header>
  <div className={orbit.grid}>
   <article className={orbit.panel}><p className={orbit.eyebrow}>MI PROGRESO</p><h3>{ownPercent===null?'—':ownPercent+'%'}</h3><p>{own?.total?own.completed+' de '+own.total+' actividades completadas':'Sin asignaciones o datos disponibles'}</p><Link prefetch={false} className={orbit.button} href="/inicio?vista=alumno">Mi ruta personal →</Link>
    {data.reportsToSomeone&&<p className={orbit.muted}>{data.supervisorName?'También formas parte del equipo de '+data.supervisorName+'.':'También reportas a otro responsable.'}</p>}
   </article>
   <article className={orbit.panel}><p className={orbit.eyebrow}>PERSONAS A MI CARGO</p><h3>{hierarchy.total.people} personas autorizadas</h3><p>{hierarchy.directReports.length} reportes directos · {hierarchy.indirectReports.length} indirectos</p><p>Avance medido: {hierarchy.total.average===null?'No disponible':hierarchy.total.average+'%'}</p><p className={orbit.muted}>No se amplía el alcance de la jerarquía ni se publican detalles entre compañeros.</p></article>
  </div>
  <section className={orbit.panel}><h3>Progreso por equipo autorizado</h3>{hierarchy.groups.length?<div className={orbit.grid}>{hierarchy.groups.map(team=><article className={orbit.metric} key={team.id}><h4 translate="no">{team.name}</h4><strong>{team.average===null?'—':team.average+'%'}</strong><p>{team.measured} de {team.assigned} integrantes con progreso medido · {team.people} visibles</p></article>)}</div>:<p className="gds-empty-inline">No hay equipos con métricas autorizadas para mostrar.</p>}
   {data.ownTeamNames?.length?<p className={orbit.muted}>Tus grupos: <span translate="no">{data.ownTeamNames.join(', ')}</span>.</p>:null}
  </section>
  <section className={orbit.panel}><h3>Vista jerárquica autorizada</h3><p className={orbit.muted}>Relaciones registradas dentro de tu alcance. Las personas sin superior visible en este alcance aparecen en la raíz.</p>{outline.length?<Outline nodes={outline} base={base}/>:<p className="gds-empty-inline">Sin relaciones de reporte disponibles.</p>}
   <details><summary>Alternativa accesible en lista</summary><ul>{hierarchy.people.map(person=><li key={person.user_id}><span translate="no">{person.display_name}</span> · {safePercent(person.percent)===null?'Sin avance disponible':person.percent+'%'} · <Link prefetch={false} href={base+'/person/'+encodeURIComponent(person.user_id)}>Consultar ficha</Link></li>)}</ul></details>
  </section>
 </section></LocalizedServer>;
}
