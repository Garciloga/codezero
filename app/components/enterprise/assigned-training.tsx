import Link from 'next/link';
import LocalizedContent from '../localization/server';
import {assignmentDueDate,type assignedTrainingItems} from '../../../lib/assigned-training';
export default function AssignedTraining({items,locale,error=false}:{items:ReturnType<typeof assignedTrainingItems>;locale:string;error?:boolean}){
 return <LocalizedContent><section className="card" aria-labelledby="assigned-training-heading"><h2 id="assigned-training-heading">Mis actividades asignadas</h2><p>Estas son las actividades que te asignó tu equipo. Las fechas se muestran en horario de Ciudad de México.</p>
 {error?<p role="alert">No pudimos cargar tus actividades asignadas. Recarga la página para volver a intentarlo.</p>:!items.length?<p>No tienes actividades asignadas en este equipo.</p>:<ul style={{paddingInlineStart:20}}>{items.map(item=>{
  const date=assignmentDueDate(item.due_at,locale);
  return <li key={item.activity_key} style={{marginBlock:16,overflowWrap:'anywhere'}}><h3>{item.title}</h3><p>{date?<><span>Fecha de entrega:</span> <time dateTime={item.due_at!}>{date}</time></>:'Sin fecha de entrega'}{item.overdue&&<> · <strong>Fecha vencida</strong></>}</p>
   <p>{item.state==='reviewed'?'Revisión registrada':item.state==='submitted'?'Entrega registrada':item.state==='unavailable'?'Acceso por revisar':'Por entregar'}</p>
   {item.href?<Link prefetch={false} className="btn secondary" style={{minHeight:44,whiteSpace:'normal',maxWidth:'100%'}} href={item.href}>Abrir actividad asignada</Link>:<p>Esta actividad no está disponible para abrirla. Pide a tu manager que revise la asignación y el acceso.</p>}
  </li>;
 })}</ul>}
 <p>Registrar una entrega no equivale a aprobarla ni a validar una competencia.</p></section></LocalizedContent>;
}
