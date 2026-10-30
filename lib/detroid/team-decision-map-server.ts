import 'server-only';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {syntheticPlannedMonthsMap, type TeamDecisionMapSnapshot} from './team-decision-map';

/** Preview OFF by default. It never accesses a real employee's decisions. */
export function teamDecisionMapPreviewEnabled(env:Record<string,string|undefined>=process.env){
  return env.CODEZERO_PRISMA_ANALYTICS === '1' &&
    env.CODEZERO_PRISMA_TEAM_DECISION_MAP_PREVIEW === '1';
}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEADERS=new Set(['owner','admin','manager','supervisor']);
type TeamScope={level:string;role:string;members:unknown[];teams:unknown[]};
type PreviewResult={kind:'ready';snapshot:TeamDecisionMapSnapshot} |
  {kind:'unauthenticated'|'denied'};

/**
 * Fail-closed first-stage preview. Use the existing, audited live analytics
 * scope for navigation. Do not cross-read the owner-only personal attempt
 * store; real corporate journeys require a dedicated organization journal,
 * explicit member mapping and row-level policies before going live.
 */
export async function readTeamDecisionMapPreview(organizationId:string):Promise<PreviewResult>{
  if(!teamDecisionMapPreviewEnabled()||!UUID.test(organizationId))return {kind:'denied'};
  const session=await workspaceUser();
  if(!session)return {kind:'unauthenticated'};
  const actor=session.user.id;

  async function authorized(){
    const fresh=await workspaceUser();
    if(!fresh||fresh.user.id!==actor)return false;
    const {data,error}=await createAdminSupabase().rpc('prisma_analytics_scope',{
      p_actor:actor,p_org:organizationId,p_level:'team',
    });
    if(error){if(error.code==='42501')return false;throw Error('TEAM_MAP_SCOPE_UNAVAILABLE');}
    const scope=data as TeamScope|null;
    return !!scope&&scope.level==='team'&&LEADERS.has(scope.role)&&
      Array.isArray(scope.members)&&Array.isArray(scope.teams);
  }

  if(!await authorized())return {kind:'denied'};
  const snapshot=syntheticPlannedMonthsMap();
  if(!await authorized())return {kind:'denied'};
  return {kind:'ready',snapshot};
}
