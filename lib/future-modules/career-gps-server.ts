import 'server-only';
import {workspaceSandboxEnabled} from '../workspace-sandbox.ts';
import {roleTrainingSession} from '../role-training-server.ts';
import {readTrainingPerson} from '../role-training-reader.ts';
import {readCompetencyCatalogPort} from '../detroid/competency-catalog-reader.ts';
import {TRAINING_ACTIVITIES} from '../role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES} from '../professional-route-content.ts';
import {publishedWeeklyCases} from '../weekly-cases.ts';
import {readOwnCareerGPS} from './career-gps-service.ts';

/** The feature stays unavailable in production and without explicit opt-in.
 * All reads go through an authenticated Supabase client under existing RLS.
 * No service-role client, new SQL schema, or personal-evidence export.
 */
export function careerGPSSandboxEnabled(env:Record<string,string|undefined>=process.env){
  return workspaceSandboxEnabled(env)&&env.GARCILOGA_EVOLUTION_CAREER_GPS==='1';
}

export async function readCareerGPSSandbox(input:{
  organizationId:string;targetPositionKey?:string;
}){
  if(!careerGPSSandboxEnabled())return {ok:false as const,reason:'DISABLED' as const};
  const session=await roleTrainingSession();
  if(!session)return {ok:false as const,reason:'FORBIDDEN' as const};
  const now=new Date();
  return readOwnCareerGPS(session,{...input,now},{
    // This reader verifies active membership and source-history RLS for the
    // CURRENT user and organization; we never accept another subject ID.
    readPerson:(s,user,org,time)=>readTrainingPerson(s,user,org,time),
    readCatalog:(s,org,time)=>readCompetencyCatalogPort(s,org,{now:time}),
    activities:time=>[...TRAINING_ACTIVITIES,...PROFESSIONAL_ACTIVITIES,
      ...publishedWeeklyCases(time)].map(item=>({
        key:item.key,title:item.title,competencies:item.competencies,
      })),
  });
}
