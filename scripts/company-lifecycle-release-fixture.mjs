// Presentation fixtures only. SQL behavior is tested separately against PostgreSQL.
import {RELEASE_PERSONAS} from './release-supabase-fixture.mjs';
export const COMPANY_LIFECYCLE_FIXTURE_ORG='00000000-0000-4000-8000-000000000201';
export function companyLifecycleReleaseTables(){
 const org=COMPANY_LIFECYCLE_FIXTURE_ORG;
 return {
  organizations:[{id:org,name:'Compañía ficticia QA',active:true}],
  organization_memberships:[{organization_id:org,user_id:RELEASE_PERSONAS.owner.id,display_name:'A · Responsable QA',role:'owner',active:true,can_brand:false},...Array.from({length:30},(_,i)=>({organization_id:org,user_id:'00000000-0000-4000-8000-'+String(301+i).padStart(12,'0'),display_name:'Persona '+String(i+1).padStart(2,'0'),role:'learner',active:i%2===0,can_brand:false}))],
  organization_audit_log:[{id:'00000000-0000-4000-8000-000000000401',organization_id:org,target_id:'00000000-0000-4000-8000-000000000301',actor_id:RELEASE_PERSONAS.owner.id,action:'member_offboard',metadata:{reason:'Motivo ficticio de QA'},created_at:'2026-10-23T12:00:00Z'}]
 };
}
