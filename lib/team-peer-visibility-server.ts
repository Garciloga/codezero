import type {organizationView} from './organization-server';
type TeamData=NonNullable<Awaited<ReturnType<typeof organizationView>>>;
export type VisibilityOption={id:string;name:string;enabled:boolean};
/** Options only; database RPC is the final and sole authorization for writes. */
export async function controllablePeerTeams(data:TeamData,org:string):Promise<VisibilityOption[]>{
 const id=data.user.id,role=data.own.role;
 if(!['owner','admin','manager','supervisor'].includes(role))return [];
 const [teams,memberships,grants]=await Promise.all([
   data.supabase.from('organization_teams').select('id,name,peer_progress_visible').eq('organization_id',org),
   data.supabase.from('organization_team_members').select('team_id,user_id').eq('organization_id',org),
   data.supabase.from('organization_team_grants').select('team_id').eq('organization_id',org).eq('user_id',id).eq('can_view',true),
 ]);
 if(teams.error||memberships.error||grants.error)return [];
 const direct=new Set(data.people.filter(p=>p.reports_to===id&&p.active).map(p=>p.user_id));
 const own=new Set((memberships.data??[]).filter(m=>m.user_id===id).map(m=>m.team_id));
 const delegated=new Set((grants.data??[]).map(g=>g.team_id));
 return (teams.data??[]).filter(t=>role==='owner'||role==='admin'||delegated.has(t.id)||
   (own.has(t.id)&&(memberships.data??[]).some(m=>m.team_id===t.id&&direct.has(m.user_id))))
   .map(t=>({id:t.id,name:t.name,enabled:t.peer_progress_visible===true}));
}
