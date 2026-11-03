import "server-only";
import {randomUUID} from "node:crypto";
import {createServerSupabase} from "../../supabase-server";
import {requireTalent} from "../server/authz";
import {TalentError,talentErrorFromDb} from "../core/index.ts";
import {uuid,text,invalid,validateRubric,validateReview,officialTemplate,report,compare,type Rubric,type Review} from "./domain.ts";
import {validateDocument} from "./documents.ts";
import {ICalendarAdapter} from "./calendar.ts";
import {simulationCard,type EvidenceCard} from "../hiring/adapters.ts";

function checked<T>(result:{data:T;error:{message:string;code?:string}|null}):NonNullable<T> {
  if(result.error) throw new TalentError(result.error.code==="23505"?"TALENT_VERSION_CONFLICT":talentErrorFromDb(result.error.message));
  if(result.data===null) throw new TalentError("TALENT_NOT_FOUND");
  return result.data as NonNullable<T>;
}
export async function assessmentContext(org:string,write=false) {
  uuid(org);
  const ctx=await requireTalent(org,write?"assessments.write":"assessments.read","talent.assessments");
  // Both fronts must be enabled for this integrated surface.
  await requireTalent(org,"interviews.read","talent.interviews");
  return {ctx,db:await createServerSupabase()};
}
export async function application(org:string,id:string) {
  const {db}=await assessmentContext(org);
  return checked(await db.from("talent_applications").select("id,candidate_id,vacancy_id,stage").eq("organization_id",org).eq("id",uuid(id)).single());
}
export async function publishRubric(org:string,definition:unknown) {
  const {ctx,db}=await assessmentContext(org,true);
  if(!["owner","recruiter"].includes(ctx.role)) throw new TalentError("TALENT_FORBIDDEN");
  const rubric=validateRubric(definition);
  return checked(await db.from("talent05_rubrics").insert({organization_id:org,program:rubric.program,
    version:rubric.version,definition:rubric,created_by:ctx.userId}).select("id").single()).id as string;
}
export async function startRun(org:string,appId:string,rubricId:string) {
  const {ctx,db}=await assessmentContext(org,true);
  await application(org,appId);
  return checked(await db.from("talent05_runs").insert({organization_id:org,application_id:uuid(appId),
    rubric_id:uuid(rubricId),created_by:ctx.userId}).select("id").single()).id as string;
}
export async function startOfficial(org:string,appId:string,program:string) {
  const {db}=await assessmentContext(org,true), rubric=officialTemplate(program);
  let row=checked(await db.from("talent05_rubrics").select("id").eq("organization_id",org)
    .eq("program",program).eq("version",rubric.version)).at(0);
  if(!row) {
    try {row={id:await publishRubric(org,rubric)};}
    catch(e) {
      if(!(e instanceof TalentError) || e.code!=="TALENT_VERSION_CONFLICT") throw e;
      row=checked(await db.from("talent05_rubrics").select("id").eq("organization_id",org).eq("program",program).eq("version",rubric.version)).at(0);
    }
  }
  if(!row) throw new TalentError("TALENT_NOT_FOUND");
  return startRun(org,appId,row.id);
}
export async function dossier(org:string,runId:string) {
  const {db}=await assessmentContext(org);
  const run=checked(await db.from("talent05_runs").select("*").eq("organization_id",org).eq("id",uuid(runId)).single());
  const rubricRow=checked(await db.from("talent05_rubrics").select("*").eq("organization_id",org).eq("id",run.rubric_id).single());
  const app=await application(org,run.application_id);
  const [revisions,documents,interviews,candidate,committee,simulations,assessmentConsent]=await Promise.all([
    db.from("talent05_revisions").select("*").eq("organization_id",org).eq("run_id",run.id).order("version",{ascending:false}),
    db.from("talent05_documents").select("id,name,mime,byte_size,sha256,client_shareable,created_at,created_by").eq("organization_id",org).eq("application_id",app.id).order("created_at"),
    db.from("talent_interviews").select("*").eq("organization_id",org).eq("application_id",app.id).order("scheduled_at"),
    db.from("talent_candidates").select("id,full_name").eq("organization_id",org).eq("id",app.candidate_id).single(),
    db.from("talent05_committee").select("*").eq("organization_id",org).order("created_at",{ascending:false}).limit(500),
    db.from("talent_assessments").select("id,organization_id,application_id,author_id,notes").eq("organization_id",org).eq("application_id",app.id),
    db.from("talent_consent_state").select("granted").eq("organization_id",org).eq("candidate_id",app.candidate_id).eq("purpose","assessments"),
  ]);
  const versions=checked(revisions);
  const simulationEvidence:EvidenceCard[]=[];
  if(checked(assessmentConsent).some(c=>c.granted))for(const row of checked(simulations)){
    try{simulationEvidence.push(simulationCard({organizationId:org,applicationId:app.id},row));}catch{/* Non-simulation notes and corrupt artifacts are never projected. */}
  }
  return {run,app,rubric:rubricRow.definition as Rubric,revisions:versions,simulationEvidence,documents:checked(documents),
    interviews:checked(interviews),candidate:checked(candidate),
    committee:checked(committee).filter(v=>versions.some(r=>r.id===v.revision_id))};
}
export async function saveReview(org:string,runId:string,expectedVersion:number,input:unknown) {
  const {ctx,db}=await assessmentContext(org,true), room=await dossier(org,runId);
  if(!Number.isSafeInteger(expectedVersion) || expectedVersion<0) invalid();
  const review=validateReview(room.rubric,input);
  return checked(await db.from("talent05_revisions").insert({organization_id:org,run_id:uuid(runId),
    version:expectedVersion+1,review,created_by:ctx.userId}).select("id,version").single());
}
export async function committeeVote(org:string,revisionId:string,recommendation:string,rationale:string) {
  const {ctx,db}=await assessmentContext(org,true);
  if(!["advance","hold","request_evidence","decline"].includes(recommendation) || !text(rationale,4000).trim()) invalid();
  return checked(await db.from("talent05_committee").insert({organization_id:org,revision_id:uuid(revisionId),
    recommendation,rationale,created_by:ctx.userId}).select("id").single()).id as string;
}
export async function schedule(org:string,appId:string,date:string,duration:number) {
  const {ctx,db}=await assessmentContext(org,true);
  await requireTalent(org,"interviews.write","talent.interviews"); await application(org,appId);
  const at=new Date(date);
  if(!Number.isFinite(at.getTime()) || !/(Z|[+-]\d\d:\d\d)$/.test(date) ||
    !Number.isInteger(duration) || duration<15 || duration>240) invalid();
  checked(await db.from("talent_interviews").insert({organization_id:org,application_id:uuid(appId),
    interviewer_id:ctx.userId,kind:"technical",scheduled_at:at.toISOString(),duration_minutes:duration,status:"scheduled"}).select("id").single());
}
export async function updateInterview(org:string,id:string,status:string) {
  const {db}=await assessmentContext(org,true);
  await requireTalent(org,"interviews.write","talent.interviews");
  if(!["completed","cancelled","no_show"].includes(status)) invalid();
  checked(await db.from("talent_interviews").update({status}).eq("organization_id",org).eq("id",uuid(id)).select("id").single());
}
export async function uploadDocument(org:string,appId:string,file:File,shareable:boolean) {
  const {ctx,db}=await assessmentContext(org,true);await application(org,appId);
  if(file.size>5242880) invalid();
  if(shareable && !["owner","recruiter"].includes(ctx.role)) throw new TalentError("TALENT_FORBIDDEN");
  const payload=validateDocument(new Uint8Array(await file.arrayBuffer()),file.type,file.name);
  checked(await db.from("talent05_documents").insert({id:randomUUID(),organization_id:org,application_id:uuid(appId),
    name:file.name,mime:file.type,...payload,client_shareable:shareable,created_by:ctx.userId}).select("id").single());
}
export async function downloadDocument(org:string,id:string) {
  const {db}=await assessmentContext(org);
  return checked(await db.from("talent05_documents").select("name,mime,content_base64,sha256").eq("organization_id",org).eq("id",uuid(id)).single());
}
export async function calendar(org:string,runId:string) {
  return new ICalendarAdapter().render((await dossier(org,runId)).interviews);
}
export async function compareRuns(org:string,runIds:string[]) {
  if(runIds.length<2||runIds.length>10) invalid();
  const rooms=await Promise.all(runIds.map(id=>dossier(org,id)));
  return compare(rooms.map(r=>{
    if(!r.revisions[0]) invalid();
    return {applicationId:r.app.id,vacancyId:r.app.vacancy_id,rubricId:r.run.rubric_id,rubric:r.rubric,review:r.revisions[0].review as Review};
  }));
}
export async function exportClient(org:string,runId:string,revisionId:string) {
  const {ctx,db}=await assessmentContext(org), room=await dossier(org,runId);
  if(!["owner","recruiter"].includes(ctx.role)) throw new TalentError("TALENT_FORBIDDEN");
  const revision=room.revisions.find(r=>r.id===uuid(revisionId));
  if(!revision || revision.review.status!=="human_validated") invalid();
  const vacancy=checked(await db.from("talent_vacancies").select("client_id").eq("organization_id",org).eq("id",room.app.vacancy_id).single());
  // Consent and recipient are checked by the database on EVERY export, including repeats.
  const event=checked(await db.from("talent05_exports").insert({organization_id:org,revision_id:revision.id,
    client_id:vacancy.client_id,created_by:ctx.userId}).select("id,created_at").single());
  const result=report(room.rubric,revision.review as Review);
  // Explicit allowlist excludes internal notes, raw answers, and unshared documents.
  return {exportId:event.id,exportedAt:event.created_at,clientId:vacancy.client_id,candidate:room.candidate.full_name,
    applicationId:room.app.id,evaluationVersion:revision.version,rubricVersion:result.rubricVersion,
    status:result.status,coverage:result.coverage,score:result.score,competencies:result.competencies,
    automaticPreliminary:result.automaticPreliminary,recommendation:result.recommendation,
    criteria:result.results.map(r=>({id:r.criterionId,title:r.title,score:r.score,weight:r.weight})),
    strengths:result.strengths,gaps:result.gaps,unobserved:result.unobserved,reviewable:true,
    documents:room.documents.filter(d=>d.client_shareable).map(d=>({name:d.name,mime:d.mime,sha256:d.sha256})),
    notice:"Recomendación revisable. No constituye una decisión automática de contratación."};
}
