import { evolution, mobilityFit, type Bridge } from './model.ts';
import type { CompetencyEvidence, JobProfile } from '../../competency-matrix.ts';

type Reader = {
  bridge: () => Promise<(Bridge & {profile_version:number})|null>;
  person: (userId:string) => Promise<{evidence:CompetencyEvidence[];profiles:JobProfile[]}|null>;
};

/** Keep the canonical RLS reader as an independent permission boundary.
 * Recheck the consent version after reading evidence so a revoked grant or role
 * change during that read discards the projection, including in exports/mobility.
 */
export async function readLearningProjection(
  actor: {userId:string;organizationId:string;owner:boolean}, reader: Reader, targetPosition?:string,
) {
  const bridge = await reader.bridge();
  if (!bridge || bridge.organization_id!==actor.organizationId || bridge.state!=='active') return null;
  const self=bridge.user_id===actor.userId;
  if (!self && (!actor.owner || !bridge.skills_shared || (targetPosition && !bridge.mobility_shared))) return null;
  const person=await reader.person(bridge.user_id);
  if (!person) return null;
  const profile=person.profiles.find(p=>p.position_key===(targetPosition??bridge.position_key)
    && (targetPosition || p.version===bridge.profile_version));
  if (!profile) return null;
  const current=await reader.bridge();
  if (!current || current.version!==bridge.version || current.state!=='active') return null;
  const view=evolution(person.evidence,profile,{organizationId:actor.organizationId,userId:bridge.user_id});
  return {view,fit:mobilityFit(view),profileVersion:profile.version,self};
}
