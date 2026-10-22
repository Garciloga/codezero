import 'server-only';
import {organizationView} from './organization-server';
import {readWorkspacePages} from './workspace-pages';
import {competencyMatrix} from './validated-evidence';
import {findTrainingActivity} from './role-training-content';
import type {CompetencyEvidence} from './competency-matrix';
const MANAGERS=['owner','admin','manager','supervisor'];
/** B3.4: data read with the actor's RLS client, limited to people they can see. */
export async function loadCompetencyMatrix(org:string){
 const d=await organizationView(org,MANAGERS);if(!d||!MANAGERS.includes(d.own.role))return null;
 const history=await readWorkspacePages<CompetencyEvidence&{reviewed_by:string|null}>((a,b)=>d.supabase.from('learning_evidence_history').select('*').eq('organization_id',org).order('observed_at').order('id').range(a,b));
 if(history.error)throw Error('COMPETENCY_MATRIX_UNAVAILABLE');
 const people=d.people.filter(p=>p.user_id!==d.user.id).map(p=>({user_id:p.user_id,name:p.display_name}));
 const keys=[...new Set((history.data??[]).map(e=>e.activity_key))];
 const titles=new Map(keys.map(k=>[k,findTrainingActivity(k)?.title??k]));
 const reviewers=new Map(d.people.map(p=>[p.user_id,p.display_name]));
 return {organization:d.organization,rows:competencyMatrix(people,history.data??[],titles,reviewers)};
}
