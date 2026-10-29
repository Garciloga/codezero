import {validId} from './shared.ts';

export interface CareerAccessibleActivity {
  readonly key:string;
  readonly title:string;
  readonly route:string;
  readonly competencies:readonly string[];
}
export interface CareerActivityLink extends CareerAccessibleActivity {
  /** A hint for navigation only; the destination always rechecks entitlements. */
  readonly href:string;
}
export interface CareerActivityAccess {
  /** Filled only by the server from an authenticated session profile. */
  readonly hasPaidTrainingEntitlement:boolean;
  /** Filled only by the server's existing P0 position-lock policy. */
  readonly positionLockOn:boolean;
  readonly organizationId:string|null;
  readonly publishedRouteKeys:readonly string[];
}

/** Safe *navigation hints*, not authority: final pages independently check
 * session, plan, memberships, assigned position, publication and RLS.
 *
 * When position lock is active we deliberately suppress legacy /role-training
 * links, including personal links: the existing route can redirect to
 * /positions based on active memberships. Never present an inaccessible route.
 */
export function accessibleCareerActivities(
  source:readonly CareerAccessibleActivity[], access:CareerActivityAccess,
):readonly CareerActivityLink[] {
  if(!access||typeof access.hasPaidTrainingEntitlement!=='boolean'||
    typeof access.positionLockOn!=='boolean'||
    !Array.isArray(access.publishedRouteKeys)||
    !access.publishedRouteKeys.every(validId)||
    access.organizationId!==null&&!validId(access.organizationId)||
    !Array.isArray(source)||source.length>500)throw Error('INVALID_CAREER_ACCESS');
  if(access.positionLockOn)return [];
  const routes=new Set(access.publishedRouteKeys);
  if(routes.size!==access.publishedRouteKeys.length)throw Error('INVALID_CAREER_ACCESS');
  const result:CareerActivityLink[]=[];
  const seen=new Set<string>();
  for(const item of source){
    if(!item||!validId(item.key)||!validId(item.route)||
       typeof item.title!=='string'||!item.title.trim()||item.title.length>160||
       !Array.isArray(item.competencies)||seen.has(item.key))throw Error('INVALID_CAREER_ACTIVITY');
    seen.add(item.key);
    const route=item.route==='common'?'customer_success':item.route;
    // A published course can still be unlicensed. Only common lessons are
    // accessible without a paid entitlement in the current role-training route.
    if(!routes.has(route)||
       (item.route!=='common'&&!access.hasPaidTrainingEntitlement))continue;
    const params=new URLSearchParams({route,activity:item.key});
    if(access.organizationId!==null)params.set('organization_id',access.organizationId);
    result.push({...item,href:'/role-training?'+params.toString()});
  }
  return result;
}
