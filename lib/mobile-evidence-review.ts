import 'server-only';
import {createAdminSupabase} from './admin';
export type ReviewEvidence={id:string;kind:string;note:string|null;created_at:string};
/** Evidence for submissions the reviewer already sees, re-checked one by one with can_view_mobile_evidence. */
export async function reviewerMobileEvidence(actor:string,submissionIds:string[]){
 const out=new Map<string,ReviewEvidence[]>();if(!submissionIds.length)return out;
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('learning_mobile_evidence').select('id,submission_id,kind,note,created_at').in('submission_id',submissionIds.slice(0,500)).is('withdrawn_at',null).order('created_at');
 if(error)return out;
 for(const e of data??[]){
  const ok=await admin.rpc('can_view_mobile_evidence',{p_actor:actor,p_evidence:e.id});
  if(ok.error||ok.data!==true)continue;
  out.set(e.submission_id,[...(out.get(e.submission_id)??[]),{id:e.id,kind:e.kind,note:e.note,created_at:e.created_at}]);
 }
 return out;
}
