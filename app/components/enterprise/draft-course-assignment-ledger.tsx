import Link from "next/link";
import {DRAFT_ASSIGNMENT_NOTICE} from "../../../lib/draft-course-assignment-policy";

export type DraftAssignmentRow={
 assignment_id:string;user_id:string;display_name:string;team_id:string|null;team_name:string|null;
 course_key:string;competency:string;emphasis:string;due_at:string;status:string;
 created_at:string;updated_at:string;submitted_phases:number;approved_phases:number;changes_requested_phases:number;
};
const statusNames:Record<string,string>={draft:"Planificado",revoked:"Cancelado"};
const courseNames:Record<string,string>={
 grc_advanced:"GRC avanzado",red_flags:"Detector de red flags",cross_sell:"Cross-sell",
 upsell:"Upsell",retention:"Retención",onboarding_30_60_90:"Onboarding corporativo 30-60-90",
 ai_at_work:"IA aplicada al puesto",professional_languages:"Idioma profesional",
 candidate_assessment:"Evaluación de candidatos",metrics_lab:"Laboratorio de métricas",
 employability:"Empleabilidad",manager_toolkit:"Kit del manager"
};
export default function DraftCourseAssignmentLedger({
 org,rows,page,error
}:{
 org:string;rows:DraftAssignmentRow[];page:number;error:boolean;
}){
 const live=rows.filter(x=>x.status==="draft").length;
 const url="/teams/"+org+"/assign?assignment_page=";
 return <section className="card draft-course-assignment" aria-label="Registro de asignaciones de cursos por equipos">
  <span className="pill">Sandbox · sin activación productiva</span>
  <h2>Asignaciones planificadas por equipo</h2>
  <p>{DRAFT_ASSIGNMENT_NOTICE}</p>
  <p>En esta página: <strong>{rows.length}</strong> registros · {live} planificados · {rows.length-live} cancelados.
  Las fases describen únicamente decisiones simuladas y revisadas; no representan avance ni certificación oficial.</p>
  <p><a className="btn secondary" href={"/api/teams/course-assign?organization_id="+encodeURIComponent(org)+"&export=csv"}>Exportar CSV de mi alcance</a></p>
  {error?<p role="alert">No se pudo cargar el registro autorizado. No se muestran resultados parciales.</p>:
   !rows.length?<p>Sin planes de prueba visibles. Puedes crear el primero en el formulario anterior.</p>:
   <div className="draft-course-ledger-scroll">
    <table className="draft-course-ledger">
     <thead><tr><th>Persona</th><th>Equipo</th><th>Curso y refuerzo</th><th>Fecha objetivo</th><th>Estado</th><th>Decisiones de prueba</th><th>Acción</th></tr></thead>
     <tbody>{rows.map(a=><tr key={a.assignment_id}>
      <td><span translate="no">{a.display_name}</span></td>
      <td><span translate="no">{a.team_name??"Individual"}</span></td>
      <td><strong>{courseNames[a.course_key]??a.course_key}</strong><div>{a.competency} · {a.emphasis}</div></td>
      <td><time dateTime={a.due_at}>{a.due_at}</time></td>
      <td>{statusNames[a.status]??a.status}</td>
      <td>{a.approved_phases} aprobadas · {a.submitted_phases} por revisar · {a.changes_requested_phases} por corregir</td>
      <td>{a.status==="draft"?<form action="/api/teams/course-assign" method="post">
       <input type="hidden" name="action" value="revoke"/>
       <input type="hidden" name="organization_id" value={org}/>
       <input type="hidden" name="assignment_id" value={a.assignment_id}/>
       <button type="submit" className="btn secondary">Cancelar plan</button>
      </form>:<span>Sin acciones</span>}</td>
     </tr>)}</tbody>
    </table>
   </div>}
  <nav className="draft-course-pagination" aria-label="Páginas de asignaciones">
   {page>1?<Link prefetch={false} href={url+(page-1)}>← Página anterior</Link>:<span>Página {page}</span>}
   {!error&&rows.length===100?<Link prefetch={false} href={url+(page+1)}>Siguiente página →</Link>:null}
  </nav>
  <p role="note">Los permisos se verifican de nuevo en el servidor para cada lectura, asignación y cancelación. No se envían correos ni se modifican calificaciones.</p>
 </section>;
}
