import type {SupabaseClient} from '@supabase/supabase-js';
import type {CompetencyEvidence} from './competency-matrix.ts';
import type {ReviewRun,ReviewVote} from './project-review-flow.ts';
export type TrainingSubmission={id:string;user_id:string;organization_id:string|null;activity_id:number;draft:string;self_scores:Record<string,number>;assistance:string;created_at:string;activity:{content_key:string;title:string}|null};
const fields='id,user_id,organization_id,activity_id,draft,self_scores,assistance,created_at,activity:learning_activity_catalog(content_key,title)';
export async function readTrainingSubmissions(client:SupabaseClient,userId:string,org:string|null,resumeId?:string){
 let query=client.from('learning_practice_submissions').select(fields).eq('user_id',userId);
 query=org?query.eq('organization_id',org):query.is('organization_id',null);
 if(resumeId)query=query.eq('id',resumeId);
 const {data,error}=await query.order('created_at',{ascending:false}).order('id',{ascending:false}).limit(resumeId?1:21);
 if(error)return {data:[] as TrainingSubmission[],hasMore:false,error};
 const rows=(data??[]) as unknown as TrainingSubmission[];
 if(rows.some(s=>s.user_id!==userId||s.organization_id!==org||(resumeId&&s.id!==resumeId)))return {data:[] as TrainingSubmission[],hasMore:false,error:new Error('SUBMISSIONS_UNAVAILABLE')};
 return {data:rows.slice(0,20),hasMore:rows.length>20,error:null};
}
export function submissionReview(submission:TrainingSubmission,evidence:CompetencyEvidence[],runs:ReviewRun[],votes:ReviewVote[]){
 const reviews=evidence.filter(e=>e.submission_id===submission.id&&e.user_id===submission.user_id&&e.organization_id===submission.organization_id&&['manager','admin'].includes(e.review_source)).sort((a,b)=>a.observed_at.localeCompare(b.observed_at)||a.id.localeCompare(b.id));
 const run=runs.find(r=>r.submission_id===submission.id&&r.learner_id===submission.user_id&&r.organization_id===submission.organization_id);
 const decisions=run?votes.filter(v=>v.submission_id===submission.id&&run.snapshot[v.stage_index]?.reviewers.some(r=>r.id===v.user_id)).sort((a,b)=>a.observed_at.localeCompare(b.observed_at)||a.id.localeCompare(b.id)):[];
 const state=run?.state==='changes_requested'?'changes_requested':run?.state==='approved'?'reviewed':run?'in_review':reviews.length?'reviewed':'submitted';
 return {state,reviews,decisions};
}
