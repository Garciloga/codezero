import 'server-only';
import type {organizationView} from './organization-server';
import {loadHomeInsights} from './home-insights-server';
import {readWorkspacePages} from './workspace-pages';
import {organizationCommandData,type OrganizationCommand} from './organization-command';
// Labels for the currently published learning position keys, without loading course content into the organigram.
const LEARNING_POSITION_LABELS:Record<string,string>={
 customer_success:'Customer Success',onboarding:'Onboarding / Implementación',
 account_manager:'Account Manager',customer_support:'Atención al cliente',
 tech_support_l3:'Soporte técnico L3',key_account_manager:'Key Account Manager',
 product_specialist:'Product Specialist',project_manager:'Project Manager',
 manager_team_lead:'Manager / Team Lead',
};
/** Caller supplies the already authorized result of requireOrganization; no service-role expansion. */
export async function loadOrganizationCommand(data:NonNullable<Awaited<ReturnType<typeof organizationView>>>,period:OrganizationCommand['period']){
 if(!Array.isArray(data.directory))return null;
 const allowed=new Set(data.directory.filter(p=>p.active).map(p=>p.user_id));
 const people=data.people.filter(p=>p.active&&allowed.has(p.user_id));
 const org=data.organization.id;
 const [insights,grants,careers]=await Promise.all([
  loadHomeInsights(org,'company',people.map(p=>({user_id:p.user_id,display_name:p.display_name,learning_position_key:null})),{period}),
  readWorkspacePages<{team_id:string}>((a,b)=>data.supabase.from('organization_team_grants').select('team_id').eq('organization_id',org).eq('user_id',data.user.id).eq('can_view',true).order('team_id').range(a,b)),
  readWorkspacePages<{user_id:string;career_target_title:string|null;learning_position_key:string|null}>((a,b)=>data.supabase.from('organization_memberships')
   .select('user_id,career_target_title,learning_position_key').eq('organization_id',org).eq('active',true).order('user_id').range(a,b)),
 ]);
 return organizationCommandData({org,name:data.organization.name,viewer:data.user.id,role:data.own.role,directory:data.directory,people,insights,teamMembers:insights.teamMemberships,grants:grants.data??[],grantError:Boolean(grants.error),careerRows:(careers.data??[]).filter(p=>allowed.has(p.user_id)).map(p=>({user_id:p.user_id,career_target_title:p.career_target_title,learning_route_title:p.learning_position_key?LEARNING_POSITION_LABELS[p.learning_position_key]??null:null})),careerError:Boolean(careers.error),period});
}
