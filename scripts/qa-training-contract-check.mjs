import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

export const QA_PROJECT='lfbviwinvgcydgcpfezp';
// Scoped to reinforce -> common-communication -> submit -> direct manager review -> feedback.
// Structural preflight only: never certifies seed content, policies, behavior, or E2E success.
export const TABLES={
 profiles:'id role status plan_name learning_position_key',
 organizations:'id active',
 organization_memberships:'organization_id user_id display_name role active learning_position_key',
 learning_assignments:'organization_id user_id activity_key activity_type activity_id title competency due_at reinforcement_before reinforcement_after assigned_by',
 learning_activity_catalog:'id content_key route_key title kind competencies active',
 learning_practice_submissions:'id user_id organization_id activity_id draft assistance created_at',
 learning_evidence_history:'id submission_id user_id organization_id activity_key independent_key kind competency_scores assistance review_source observed_at reevaluation_of critical_errors feedback approval_submission_id',
 learning_job_profiles:'position_key version weights expected',
 learning_project_review_runs:'submission_id organization_id learner_id authorizer_id state current_stage snapshot progress created_at',
 learning_project_review_votes:'id submission_id stage_index user_id organization_id learner_id decision feedback observed_at',
};
export const RPCS={
 assign_training_reinforcement:'p_org uuid, p_actor uuid, p_user uuid, p_activities bigint[], p_due timestamp with time zone, p_before jsonb',
 submit_training_practice:'p_actor uuid, p_activity bigint, p_request uuid, p_org uuid, p_draft text, p_scores jsonb, p_assistance text, p_answers jsonb, p_auto_results jsonb, p_reevaluation uuid',
 review_training_practice:'p_actor uuid, p_submission uuid, p_scores jsonb, p_feedback text, p_errors text[], p_expected uuid, p_assistance text, p_stage integer, p_decision text',
 complete_training_reinforcement:'p_actor uuid, p_org uuid, p_user uuid, p_activity bigint, p_after jsonb',
};
export function checkTrainingContract(snapshot){
 const issues=[];
 if(!snapshot||snapshot.schema_version!==1||snapshot.project_ref!==QA_PROJECT||snapshot.metadata_only!==true||!Array.isArray(snapshot.tables)||!Array.isArray(snapshot.functions)){
  return {ok:false,issues:['INVALID_SNAPSHOT: require schema_version=1, exact QA project_ref, metadata_only=true, tables/functions arrays']};
 }
 const names=new Set();
 for(const table of snapshot.tables){
  if(!table||typeof table.name!=='string'||!Array.isArray(table.columns)||table.columns.some(c=>typeof c!=='string')||names.has(table.name))return {ok:false,issues:['INVALID_SNAPSHOT: malformed or duplicate table']};
  names.add(table.name);
 }
 for(const rpc of snapshot.functions)if(!rpc||typeof rpc.name!=='string'||typeof rpc.arguments!=='string')return {ok:false,issues:['INVALID_SNAPSHOT: malformed function']};
 for(const [name,list] of Object.entries(TABLES)){
  const table=snapshot.tables.find(t=>t.name===name);
  if(!table){issues.push('MISSING_TABLE: public.'+name);continue;}
  for(const column of list.split(' '))if(!table.columns.includes(column))issues.push('MISSING_COLUMN: public.'+name+'.'+column);
  for(const flag of ['rls','authenticated_select','service_role_select'])if(table[flag]!==true)issues.push('UNVERIFIED_ACCESS: public.'+name+'.'+flag);
 }
 for(const [name,args] of Object.entries(RPCS)){
  const rpc=snapshot.functions.find(f=>f.name===name&&f.arguments===args);
  if(!rpc){issues.push('MISSING_RPC_SIGNATURE: public.'+name+'('+args+')');continue;}
  if(rpc.service_role_execute!==true||snapshot.functions.filter(f=>f.name===name).some(f=>f.authenticated_execute!==false||f.anon_execute!==false))issues.push('UNSAFE_RPC_GRANTS: public.'+name);
 }
 return {ok:issues.length===0,issues,scope:'Structural metadata preflight only; seed common-communication, job-profile seed, SQL behavior and Auth E2E remain unverified',sqlSources:['supabase/migrations/20261008044128_production_role_training_and_project_approval.sql','supabase/sandbox/role_training_catalog_seed.sql']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length!==3)throw Error('Usage: node scripts/qa-training-contract-check.mjs metadata-snapshot.json');
  const result=checkTrainingContract(JSON.parse(readFileSync(process.argv[2],'utf8')));
  console.log(JSON.stringify(result,null,2));process.exitCode=result.ok?0:1;
 }catch(error){console.error('INVALID_SNAPSHOT: '+error.message);process.exitCode=2;}
}
