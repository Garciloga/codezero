import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox.ts';
import {roleTrainingSession} from '../role-training-server.ts';
import {readTrainingPerson} from '../role-training-reader.ts';
import {readCompetencyCatalogPort} from '../detroid/competency-catalog-reader.ts';
import {TRAINING_ACTIVITIES} from '../role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES,PROFESSIONAL_ROUTES} from '../professional-route-content.ts';
import {publishedWeeklyCases} from '../weekly-cases.ts';
import {readOwnCareerGPS} from './career-gps-service.ts';
import {hasCustomerSuccessCourse} from '../customer-success-course.ts';
import {positionLockEnabled} from '../p0/position-lock-server.ts';
import {accessibleCareerActivities} from './career-gps-access.ts';

/** The feature stays unavailable in production and without explicit opt-in.
 * All reads go through an authenticated Supabase client under existing RLS.
 * No service-role client, new SQL schema, or personal-evidence export.
 */
export function careerGPSSandboxEnabled(env:Record<string,string|undefined>=process.env){
  return workspaceSandboxEnabled(env)&&env.GARCILOGA_EVOLUTION_CAREER_GPS==='1';
}

export async function readCareerGPSSandbox(input:{
  organizationId:string|null;targetPositionKey?:string;
}){
  if(!careerGPSSandboxEnabled())return {ok:false as const,reason:'DISABLED' as const};
  const session=await roleTrainingSession();
  if(!session)return {ok:false as const,reason:'FORBIDDEN' as const};
  const now=new Date();
  const scope=input.organizationId??'personal';
  return readOwnCareerGPS(session,{organizationId:scope,
    ...(input.targetPositionKey?{targetPositionKey:input.targetPositionKey}:{}),now},{
    // This reader verifies active membership and source-history RLS for the
    // CURRENT user and organization; we never accept another subject ID.
    readPerson:(s,user,org,time)=>readTrainingPerson(s,user,org==='personal'?null:org,time),
    readCatalog:(s,org,time)=>readCompetencyCatalogPort(s,org==='personal'?null:org,{now:time}),
    activities:(s,org,time)=>accessibleCareerActivities(
      [...TRAINING_ACTIVITIES,...PROFESSIONAL_ACTIVITIES,...publishedWeeklyCases(time)]
        .map(item=>({key:item.key,title:item.title,route:item.route,competencies:item.competencies})),
      {organizationId:org==='personal'?null:org,
        hasPaidTrainingEntitlement:hasCustomerSuccessCourse(s.profile),
        positionLockOn:positionLockEnabled(),
        publishedRouteKeys:['customer_success',...PROFESSIONAL_ROUTES.map(route=>route.key)],
      }),
  });
}
