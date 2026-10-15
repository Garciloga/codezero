import Link from 'next/link';
import LocalizedContent from '../localization/server';
import {COMPETENCIES,type CompetencyEvidence} from '../../../lib/competency-matrix';
import {findTrainingActivity} from '../../../lib/role-training-content';
import {PROFESSIONAL_ROUTES} from '../../../lib/professional-route-content';
import {submissionReview,type TrainingSubmission} from '../../../lib/training-submissions';
import type {ReviewRun,ReviewVote} from '../../../lib/project-review-flow';
export default function SubmissionHistory({submissions,hasMore,evidence,runs,votes,org,route}:{submissions:TrainingSubmission[];hasMore:boolean;evidence:CompetencyEvidence[];runs:ReviewRun[];votes:ReviewVote[];org:string|null;route:string}){
 return <LocalizedContent><section className="card" aria-labelledby="submission-history-heading"><h2 id="submission-history-heading">Mis entregas y feedback</h2>
 <p>Consulta lo que enviaste y las observaciones de revisión. Una entrega registrada no equivale a una aprobación ni a una competencia validada.</p>
 {!submissions.length&&<p>Aún no tienes entregas en este espacio. Envía una actividad para empezar.</p>}
 {hasMore&&<p>Se muestran las 20 entregas más recientes de este espacio.</p>}
 {submissions.map(s=>{
  const review=submissionReview(s,evidence,runs,votes),activity=findTrainingActivity(s.activity?.content_key??'');
  const targetRoute=activity?.route==='customer_success'?'customer_success':activity?.route&&PROFESSIONAL_ROUTES.some(r=>r.key===activity.route)?activity.route:route;
  const canReturn=activity&&((activity.route==='common')||activity.route==='customer_success'||PROFESSIONAL_ROUTES.some(r=>r.key===activity.route));
  const query=new URLSearchParams({route:targetRoute,activity:s.activity?.content_key??'',resume:s.id});if(org)query.set('organization_id',org);
  return <details key={s.id} style={{marginBlock:16,overflowWrap:'anywhere'}}><summary style={{minHeight:44,paddingBlock:10}}><span>{s.activity?.title??'Actividad no disponible'}</span> · <time dateTime={s.created_at}>{s.created_at.slice(0,10)}</time> · {({submitted:'Entrega registrada',in_review:'En revisión',changes_requested:'Cambios solicitados',reviewed:'Revisión completada'})[review.state]}</summary>
   <h3>Tu respuesta guardada</h3><pre translate="no" style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',maxWidth:'100%'}}>{s.draft||'—'}</pre>
   <h3>Feedback de revisión</h3>
   {!review.reviews.length&&!review.decisions.length&&<p>Todavía no hay feedback humano para esta entrega.</p>}
   {review.decisions.map(d=><div key={d.id}><p><time dateTime={d.observed_at}>{d.observed_at.slice(0,10)}</time> · {d.decision==='approve'?'Aprobación de un paso':'Solicitud de cambios'}</p><p translate="no" style={{whiteSpace:'pre-wrap'}}>{d.feedback}</p></div>)}
   {review.reviews.map(e=><div key={e.id}><p><time dateTime={e.observed_at}>{e.observed_at.slice(0,10)}</time> · Revisión humana registrada</p><p translate="no" style={{whiteSpace:'pre-wrap'}}>{e.feedback||'—'}</p><ul>{Object.entries(e.competency_scores).map(([key,value])=><li key={key}>{COMPETENCIES[key as keyof typeof COMPETENCIES]}: {value}/4</li>)}</ul></div>)}
   {review.state==='changes_requested'&&<p>Revisa las observaciones y prepara una nueva entrega. La anterior y su feedback se conservan.</p>}
   {canReturn&&activity.kind!=='exercise'&&<Link className="btn secondary" prefetch={false} href={'/role-training?'+query.toString()+'#'+encodeURIComponent(activity.key)} style={{minHeight:44,whiteSpace:'normal',maxWidth:'100%'}}>Preparar una nueva entrega con mi respuesta guardada</Link>}
  </details>;
 })}
 </section></LocalizedContent>;
}
