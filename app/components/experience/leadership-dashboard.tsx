import type {LeaderDashboardData} from '../../../lib/leader-dashboard-server';
import Link from 'next/link';
function safePercent(value:number|null|undefined){
 return typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=100?value:null;
}
export default function LeadershipDashboard({data,base}:{
 data:LeaderDashboardData;base:string;
}){
 const {own,hierarchy}=data;
 const ownPercent=safePercent(own?.percent);
 return <section className="gx-leadership-dashboard" aria-labelledby="gx-leadership-title">
   <header className="gx-leadership-head">
     <p className="gx-experience-label">GARCILOGA · LIDERAZGO PROFESIONAL</p>
     <h2 id="gx-leadership-title">Mi avance y los equipos que acompaño</h2>
     <p>Un líder también es integrante de un equipo. Tu progreso es independiente del de las personas bajo tu responsabilidad.</p>
   </header>
   <div className="gx-leadership-stats">
     <article className="gx-leadership-card">
       <small>MI PROGRESO</small><strong>{ownPercent===null?'—':ownPercent+'%'}</strong>
       <p>{own?.total?own.completed+' de '+own.total+' actividades completadas': 'Sin asignaciones o datos disponibles'}</p>
       <Link prefetch={false} href="/inicio?vista=alumno">Mi ruta personal</Link>
       {data.reportsToSomeone&&<p className="gx-leadership-note">{data.supervisorName?
          'También formas parte del equipo de '+data.supervisorName+'.':
          'También reportas a otro responsable.'}</p>}
     </article>
     <article className="gx-leadership-card">
       <small>PERSONAS A MI CARGO</small><strong>{hierarchy.total.people}</strong>
       <p>{hierarchy.directReports.length} reportes directos · {hierarchy.indirectReports.length} indirectos</p>
       <p>Avance medido: {hierarchy.total.average===null?'No disponible':hierarchy.total.average+'%'}</p>
     </article>
   </div>
   <div className="gx-leadership-teams">
     <h3>Progreso por equipo autorizado</h3>
     {hierarchy.groups.length?
       <div className="gx-leadership-team-grid">
         {hierarchy.groups.map(team=><article className="gx-leadership-card" key={team.id}>
           <h4>{team.name}</h4><strong>{team.average===null?'—':team.average+'%'}</strong>
           <p>{team.measured} de {team.assigned} integrantes con progreso medido · {team.people} visibles</p>
         </article>)}
       </div>:
       <p>No hay equipos con métricas autorizadas para mostrar.</p>}
     {data.ownTeamNames?.length?<p className="gx-leadership-note">Tus grupos: {data.ownTeamNames.join(', ')}.</p>:null}
   </div>
 </section>;
}
