import {positionItem} from '../../../lib/position-curriculum';
import curriculumCopy from '../../../lib/position-curricula/ui.json';
import LocalizedContent from '../../components/localization/server';
import {notFound,redirect} from 'next/navigation';
import {roleTrainingEnabled,roleTrainingSession} from '../../../lib/role-training-server';
import {createAdminSupabase} from '../../../lib/admin';
import {readWorkspacePages} from '../../../lib/workspace-pages';
import {findTrainingActivity,TRAINING_NOTICE} from '../../../lib/role-training-content';
import {COMPETENCIES} from '../../../lib/competency-matrix';
import type {ReviewRun,ReviewVote} from '../../../lib/project-review-flow';
import {isUuid} from '../../../lib/workspace-sandbox';
import {ADVANCED_ACTIVITY_KEY,ADVANCED_COMPETENCIES} from '../../../lib/advanced-assessment';
import {advancedCopyFor} from '../../../lib/localization/advanced-assessment';
import {localeContext} from '../../../lib/localization/server';
import Link from 'next/link';
import {mobileEvidenceEnabled} from '../../../lib/mobile-evidence';
import {reviewerMobileEvidence} from '../../../lib/mobile-evidence-review';
import {prismaReviewActivity} from '../../../lib/detroid/chapter-academics';
import {DETROID_CASE_ACTIVITY} from '../../../lib/detroid/academic-evidence';
import {learningReviewerAccess} from '../../../lib/p0/learning-reviewer-access.mjs';
import { Button, Select, TextArea } from "../../ui";
type Submission={id:string;user_id:string;organization_id:string|null;activity_id:number;draft:string;assistance:string;created_at:string};
export default async function TrainingReview({searchParams}:{searchParams:Promise<{organization_id?:string}>}){
 if(!roleTrainingEnabled())notFound();const session=await roleTrainingSession();if(!session)redirect('/login');
 const org=(await searchParams).organization_id??null,privileged=['owner','admin'].includes(session.profile.role);
 const {locale}=await localeContext();
 const advanced=advancedCopyFor(locale);
 if(org&&!isUuid(org))notFound();
 // Enforce reviewer authorization BEFORE querying submission content.
 // A learner's active membership is not equivalent to reviewer permission.
 let membership=null;
 if(!privileged&&org){
  const {data,error}=await session.supabase.from('organization_memberships')
    .select('user_id,organization_id,active,role')
    .eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle();
  if(error)notFound();
  membership=data;
 }
 const access=learningReviewerAccess({
  platformRole:session.profile.role,organizationId:org,
  membership,userId:session.user.id
 });
 if(!access.allowed)notFound();
 const leader=true;
 const reader=privileged?createAdminSupabase():session.supabase;
 const [r,history,runs,votes,catalogResult]=await Promise.all([
 readWorkspacePages<Submission>((a,b)=>{let q=reader.from('learning_practice_submissions').select('id,user_id,organization_id,activity_id,draft,assistance,created_at');if(org)q=q.eq('organization_id',org);return q.order('created_at').order('id').range(a,b);}),
 readWorkspacePages<{id:string;submission_id:string;feedback?:string}>((a,b)=>{let q=reader.from('learning_evidence_history').select('id,submission_id').in('review_source',['admin','manager']);if(org)q=q.eq('organization_id',org);return q.order('observed_at',{ascending:false}).order('id',{ascending:false}).range(a,b);}),
 readWorkspacePages<ReviewRun>((a,b)=>{let q=reader.from('learning_project_review_runs').select('*');if(org)q=q.eq('organization_id',org);return q.order('created_at').order('submission_id').range(a,b);}),
 readWorkspacePages<ReviewVote>((a,b)=>{let q=reader.from('learning_project_review_votes').select('id,submission_id,stage_index,user_id,decision,feedback,observed_at').eq('user_id',session.user.id);if(org)q=q.eq('organization_id',org);return q.order('observed_at',{ascending:false}).order('id',{ascending:false}).range(a,b);}),
 reader.from('learning_activity_catalog').select('id,content_key')]);
 if(r.error||catalogResult.error||history.error||runs.error||votes.error)throw Error('REVIEW_DATA_UNAVAILABLE');
 const eligible=(r.data??[]).flatMap(s=>{const key=catalogResult.data?.find(c=>c.id===s.activity_id)?.content_key??'',curriculum=positionItem(key),activity=curriculum?{...curriculum.source,key:curriculum.key,title:curriculum.title.es,kind:curriculum.type==='project'?'project' as const:curriculum.source.kind}:key===ADVANCED_ACTIVITY_KEY?{key:ADVANCED_ACTIVITY_KEY,title:advanced.heading,kind:'deliverable' as const,competencies:[...ADVANCED_COMPETENCIES],rubric:[...advanced.reviewRubric],sourceRubric:[] as string[]}:prismaReviewActivity(key)??findTrainingActivity(key),run=runs.data?.find(x=>x.submission_id===s.id);if(!activity||activity.kind==='exercise'||s.user_id===session.user.id||!run&&(!leader||!privileged&&activity.kind==='capstone'))return [];return [{s,activity,run}];});
 // PR #220 · M3/M12: evidence attached from the phone, only what this reviewer may see.
 const mobileEvidence=mobileEvidenceEnabled()?await reviewerMobileEvidence(session.user.id,eligible.map(e=>e.s.id)):new Map<string,{id:string;kind:string;note:string|null;created_at:string}[]>();
 return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Revisión humana · formación por puesto</h1></header><p>{TRAINING_NOTICE}</p><p>Supervisores y managers califican entregables y proyectos dentro de su alcance. Si el proyecto tiene flujo, únicamente revisan las personas elegidas en el paso activo. Capstones: Administración.</p><Link href={'/role-training'+(org?'?organization_id='+org:'')}>Volver al aprendizaje</Link>{org&&leader&&<> · <Link href={`/role-training/approval-flow?organization_id=${org}`}>Configurar flujo opcional</Link></>}
 {eligible.map(({s,activity,run})=>{const latest=run?votes.data?.find(e=>e.submission_id===s.id&&e.stage_index===run.current_stage):history.data?.find(e=>e.submission_id===s.id);const canReview=!run||run.state!=='approved'&&run.snapshot[run.current_stage]?.reviewers.some(p=>p.id===session.user.id);return <section className="card" key={s.id} style={{marginTop:20}}><h2>{activity.title}</h2><p>Entrega {s.id} · {latest?'Ya revisada; cualquier corrección agrega historial':'Pendiente de revisión'}</p>{run&&<><p>{run.state==='approved'?'Flujo aprobado':run.state==='changes_requested'?'Cambios solicitados':'En revisión'}</p><ol>{run.snapshot.map((step,i)=><li key={i}>{step.name} · {run.progress[String(i)]?.approved??0}/{step.required} aprobaciones · {i===run.current_stage&&run.state!=='approved'?'paso activo':i<run.current_stage||run.state==='approved'?'completado':'en espera'} · {step.reviewers.map(p=>p.name||p.id).join(', ')}</li>)}</ol></>}<p style={{whiteSpace:'pre-wrap'}} translate="no">{s.draft}</p>{(mobileEvidence.get(s.id)??[]).length>0&&<div className="review-mobile-evidence"><h3>Evidencias desde el teléfono</h3><ul>{mobileEvidence.get(s.id)!.map(e=><li key={e.id}><a href={'/api/mobile/evidence/'+e.id} target="_blank" rel="noopener">{e.kind==='photo'?'Foto':e.kind==='audio'?'Nota de voz':'Video'}</a>{e.note&&<> · <span translate="no">{e.note}</span></>}</li>)}</ul></div>}{positionItem(activity.key)?.type==='project'&&positionItem(activity.key)?.level===15&&<><h3>{curriculumCopy[locale].finalReviewHeading}</h3><ol>{curriculumCopy[locale].finalCriteria.map(c=><li key={c}>{c}</li>)}</ol><p>{curriculumCopy[locale].finalApproval}</p></>}{activity.sourceRubric&&<ul>{activity.sourceRubric.map(r=><li key={r}>{r}</li>)}</ul>}<ul>{activity.rubric.map(t=><li key={t}>{t}</li>)}</ul>{canReview?<form action="/api/role-training/review" method="post"><input type="hidden" name="submission_id" value={s.id}/><input type="hidden" name="expected" value={latest?.id??''}/>{run&&<input type="hidden" name="stage" value={run.current_stage}/>} {activity.competencies.map(k=><label key={k}>{COMPETENCIES[k]}<select name={'score_'+k} required defaultValue=""><option value="" disabled>Valora la evidencia</option>{[0,1,2,3,4].map(v=><option key={v} value={v}>{v}/4</option>)}</select></label>)}<Select label="Autonomía comprobada" name="assistance" defaultValue="guided" options={[{ id: "guided", label: "Aplicó con guía o autonomía sin comprobar" }, { id: "independent", label: "Aplicó sin guía; evidencia suficiente" }]} /><fieldset><legend>Errores críticos observados</legend>{[['data_exposure','Exposición de datos o credenciales'],['unauthorized_change','Cambio sin autorización'],['invented_commitment','Hecho o compromiso inventado'],['unverified_closure','Cierre sin verificar']].map(([key,label])=><label key={key} style={{display:'block'}}><input type="checkbox" name="errors" value={key}/>{label}</label>)}</fieldset>{run&&<Select label="Decisión" name="decision" defaultValue="request_changes" options={[{ id: "request_changes", label: "Solicitar cambios" }, { id: "approve", label: "Aprobar: todas las competencias ≥3/4 y sin errores críticos" }]} />}<TextArea label="Feedback con evidencia y siguiente paso" name="feedback" maxLength={6000} minLength={40} defaultValue={run?(latest?.feedback??''):''} isRequired rows={5} /><Button type="submit">Guardar revisión humana</Button></form>:<p>La revisión está cerrada o corresponde a otro paso del flujo.</p>}</section>;})}
 {!eligible.length&&<p className="gds-empty-inline">No hay entregas para revisar.</p>}</main></LocalizedContent>;
}
