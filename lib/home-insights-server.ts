import 'server-only';
import {createServerSupabase,getServerUser} from './supabase-server';
import {readWorkspacePages} from './workspace-pages';
import {homeInsights,type HomeInput,type HomeFilters,type HomeMember} from './home-insights';
import {workspaceEnabled} from './workspace-sandbox';

/** Reads use the signed-in client's RLS, never service_role or client-supplied identity. */
export async function loadHomeInsights(org:string|null,mode:HomeInput['mode'],authorized:HomeMember[],filters:HomeFilters={}) {
  const {data:{user},error}=await getServerUser();
  if(error||!user)throw Error('HOME_AUTH_REQUIRED');
  const supabase=await createServerSupabase();
  const errors:string[]=[];
  const enabled=workspaceEnabled();
  async function read<T>(name:string,table:string,columns:string,order:string[],organization=true):Promise<T[]> {
    if(!enabled){errors.push(name);return [];}
    try {
      const r=await readWorkspacePages<T>((a,b)=>{
        let q=supabase.from(table).select(columns);
        if(organization)q=org?q.eq('organization_id',org):q.is('organization_id',null);
        if(organization&&mode==='self'&&table!=='organization_teams')q=q.eq('user_id',user!.id);
        for(const key of order)q=q.order(key);
        return q.range(a,b) as unknown as PromiseLike<{data:T[]|null;error:unknown}>;
      });
      if(r.error)throw r.error;
      return r.data??[];
    }catch{errors.push(name);return [];}
  }
  const [assignments,results,history,profiles,plans,teams,teamMembers,memberships]=await Promise.all([
    org?read<HomeInput['assignments'][number]>('assignments','learning_assignments','user_id,activity_key,title,competency,created_at,due_at',['user_id','activity_key']):Promise.resolve([]),
    org?read<HomeInput['results'][number]>('results','learning_evidence','user_id,activity_key,completed,score,observed_at',['user_id','activity_key']):Promise.resolve([]),
    read<HomeInput['history'][number]>('history','learning_evidence_history','id,submission_id,user_id,organization_id,activity_key,independent_key,kind,competency_scores,assistance,review_source,observed_at,reevaluation_of,critical_errors,approval_submission_id',['observed_at','id']),
    read<HomeInput['profiles'][number]>('profiles','learning_job_profiles','position_key,version,weights,expected',['position_key','version'],false),
    org?read<HomeInput['plans'][number]>('plans','learning_development_plans','id,organization_id,user_id,proposed_by,goals,due_at,state,revision,history,created_at,updated_at',['created_at','id']):Promise.resolve([]),
    org?read<HomeInput['teams'][number]>('teams','organization_teams','id,name',['id']):Promise.resolve([]),
    org?read<HomeInput['teamMembers'][number]>('teams','organization_team_members','team_id,user_id',['team_id','user_id']):Promise.resolve([]),
    org?read<HomeMember>('members','organization_memberships','user_id,display_name,learning_position_key',['user_id']):Promise.resolve(authorized),
  ]);
  if(!org){const {data,error}=await supabase.from('profiles').select('learning_position_key').eq('id',user.id).maybeSingle();if(error)errors.push('profiles');else for(const p of memberships)if(p.user_id===user.id)p.learning_position_key=data?.learning_position_key??null;}
  const allowed=new Set(authorized.filter(p=>mode!=='self'||p.user_id===user.id).map(p=>p.user_id));
  const safe=<T extends {user_id:string}>(rows:T[])=>rows.filter(r=>allowed.has(r.user_id));
  return homeInsights({organizationId:org,viewerId:user.id,mode,now:new Date().toISOString(),
    members:safe(memberships).filter(p=>authorized.some(a=>a.user_id===p.user_id)),assignments:safe(assignments),results:safe(results),history:safe(history),profiles,plans:safe(plans),teams,teamMembers:safe(teamMembers),errors:[...new Set(errors)]},filters);
}
