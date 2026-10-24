import {POSITION_PROGRAMS} from '../../lib/position-curriculum.ts';
export const DASHBOARD_QA_ORG_A='00000000-0000-4000-8000-000000000601';
export const DASHBOARD_QA_ORG_B='00000000-0000-4000-8000-000000000602';
export function dashboardFixtureData(personas){
 const a=DASHBOARD_QA_ORG_A,b=DASHBOARD_QA_ORG_B,at='2026-10-23T12:00:00Z',lesson=POSITION_PROGRAMS.customer_success.lessons[0];
 const member=(user,organization_id,role,display_name)=>({user_id:user.id,organization_id,role,display_name,active:true,job_title:'Aprendizaje QA',reports_to:null,learning_position_key:'customer_success'});
 return {organizations:[{id:a,name:'Organización QA A',active:true},{id:b,name:'Organización QA B',active:true}],
  organization_memberships:[member(personas.owner,a,'owner','Responsable A'),member(personas.learner,a,'learner','Aprendiz A'),member(personas.reviewer,b,'owner','Responsable B privado')],
  organization_contracts:[{organization_id:a,active:true,seat_limit:5,plan_name:'pro',valid_until:null},{organization_id:b,active:true,seat_limit:5,plan_name:'pro',valid_until:null}],
  organization_teams:[{id:'qa-team-a',organization_id:a,name:'Equipo QA A'},{id:'qa-team-b',organization_id:b,name:'Equipo QA B privado'}],
  organization_team_members:[{organization_id:a,team_id:'qa-team-a',user_id:personas.learner.id},{organization_id:b,team_id:'qa-team-b',user_id:personas.reviewer.id}],
  learning_assignments:[{organization_id:a,user_id:personas.learner.id,activity_key:lesson.key,title:lesson.title.es,competency:'data',created_at:at,due_at:'2026-10-22T12:00:00Z'}],
  learning_evidence:[{organization_id:a,user_id:personas.learner.id,activity_key:lesson.key,completed:false,score:0,observed_at:at}],
  learning_activity_catalog:[{id:601,content_key:lesson.key,active:true}],
  learning_practice_submissions:[{id:'00000000-0000-4000-8000-000000000701',user_id:personas.learner.id,organization_id:a,activity_id:601,created_at:at,draft:'Práctica sintética local de QA',assistance:'guided',answers:lesson.decisions.map(q=>(q.correct+1)%q.options.length)}],
 };
}
