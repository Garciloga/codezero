import {dashboardFixtureData,DASHBOARD_QA_ORG_A} from './dashboard-fixture-data.mjs';
export function commandFixtureData(personas){
 const tables=dashboardFixtureData(personas),org=DASHBOARD_QA_ORG_A;
 const member=(key,role,parent)=>({organization_id:org,user_id:personas[key].id,display_name:'Command QA '+key,active:true,role,job_title:'Puesto '+role,reports_to:parent,learning_position_key:'customer_success'});
 tables.organization_memberships.push(member('manager','manager',personas.owner.id),member('supervisor','supervisor',personas.manager.id),member('companyAdmin','admin',personas.owner.id));
 tables.organization_memberships.find(p=>p.user_id===personas.learner.id).reports_to=personas.supervisor.id;
 for(const key of ['owner','manager','supervisor','companyAdmin'])tables.organization_team_members.push({organization_id:org,team_id:'qa-team-a',user_id:personas[key].id});
 return tables;
}
/** Synthetic directory authorization only. The production SQL/RLS is tested separately. */
export function commandFixtureRpc(tables,name,args){
 if(name!=='workspace_directory')return undefined;
 const roster=tables.organization_memberships.filter(p=>p.organization_id===args.p_org&&p.active).map(p=>({...p,private_email:'PRIVATE_EMAIL_NOT_FOR_GRAPH'})),actor=roster.find(p=>p.user_id===args.p_actor);if(!actor)return [];
 if(['owner','admin'].includes(actor.role))return roster;
 if(actor.role==='supervisor')return roster.filter(p=>p.user_id===actor.user_id||p.reports_to===actor.user_id);
 if(actor.role==='manager')return roster.filter(p=>{const seen=new Set();let current=p;while(current&&!seen.has(current.user_id)){if(current.user_id===actor.user_id)return true;seen.add(current.user_id);current=roster.find(m=>m.user_id===current.reports_to);}return false;});
 return roster.filter(p=>p.user_id===actor.user_id);
}
