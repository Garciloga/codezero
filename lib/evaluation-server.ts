import 'server-only';
import {organizationView} from './organization-server';
import {readWorkspacePages} from './workspace-pages';
import {operationsEnabled} from './operations-feature';
import {personPlan,postPlanReport,type ReportAssignment,type ReportEvidence,type ReportError} from './evaluation-report';
/** People visible to the viewer (RLS + organization access) with their 7/30/90 plan. */
export async function evaluationReport(org:string){
 if(!operationsEnabled())return null;
 const view=await organizationView(org,['owner','admin','manager','supervisor']);if(!view)return null;
 const {supabase}=view;
 const [assignments,evidence,errors]=await Promise.all([
  readWorkspacePages<ReportAssignment>((a,b)=>supabase.from('learning_assignments').select('user_id,activity_key,competency,created_at').eq('organization_id',org).order('user_id').order('activity_key').range(a,b)),
  readWorkspacePages<ReportEvidence>((a,b)=>supabase.from('learning_evidence').select('user_id,activity_key,completed,score,observed_at').eq('organization_id',org).order('user_id').order('activity_key').range(a,b)),
  readWorkspacePages<ReportError>((a,b)=>supabase.from('learning_errors').select('user_id,activity_key').eq('organization_id',org).order('user_id').order('activity_key').range(a,b)),
 ]);
 if(assignments.error||evidence.error||errors.error)throw Error('TEAM_DATA_UNAVAILABLE');
 const now=Date.now();
 const plans=view.directory.filter(m=>m.user_id!==view.user.id).map(m=>personPlan(m,assignments.data??[],evidence.data??[],errors.data??[],now));
 return {organization:view.organization,plans,summary:postPlanReport(plans)};
}
