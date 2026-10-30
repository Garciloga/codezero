import 'server-only';
import {readTrainingPerson} from '../role-training-reader';
import {competencyEvolution} from '../detroid/competency-evolution';
import {monthlyEvolution,trailingMonths} from '../evolution/monthly-evolution';
import {summarizeEvidenceClasses} from '../evolution/evidence-classes';
import type {NaraContext} from './router';

type Session=Parameters<typeof readTrainingPerson>[0];
/** Owner-only: the canonical reader with the user's session (RLS). Nothing from other people. */
export async function naraCareerContext(session:Session,org:string|null,role:string|null,now=new Date()):Promise<NaraContext>{
 const empty:NaraContext={evidenceCount:0,activeMonths:0,levelUps:0,nextFocus:null,levels:{},validated:0,learning:0,certificates:0,isLeader:false};
 const isLeader=!!role&&['owner','admin','manager','supervisor'].includes(role);
 const person=await readTrainingPerson(session,session.user.id,org,now);
 if(!person)return {...empty,isLeader};
 const monthly=monthlyEvolution(competencyEvolution({scope:{userId:session.user.id,organizationId:org},evidence:person.evidence,profile:person.profile,...trailingMonths(now,12),now}),person.evidence);
 const certificates=await session.supabase.from('certificates').select('id',{count:'exact',head:true}).eq('user_id',session.user.id);
 const proof=summarizeEvidenceClasses({evidence:person.evidence,completedSimulations:null,certificates:certificates.error?0:certificates.count??0});
 return {evidenceCount:monthly.year.evidenceCount,activeMonths:monthly.year.activeMonths,levelUps:monthly.year.levelUps,nextFocus:monthly.nextFocus,
  levels:Object.fromEntries(person.summary.competencies.map(c=>[c.key,c.level])),validated:proof.counts.human_validation,learning:proof.counts.learning_evidence,
  certificates:proof.counts.formal_certification,isLeader};
}
