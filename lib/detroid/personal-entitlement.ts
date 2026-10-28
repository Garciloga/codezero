import type {Actor,Attempt,Access} from './attempt-service.ts';
import {FIRST_CHAPTER} from './campaign.ts';

export type PersonalIdentity={id:string;active:boolean;plan:string;role:string};
/** Resolve from the verified server session, never request JSON or user_metadata.
 * Only the reconciled first chapter is executable. Paid plans do not publish drafts.
 * Internal sandbox reviewers preserve their existing preview access.
 */
export function personalChapterEntitled(identity:PersonalIdentity,scenarioId:string,version:number){
 return identity.active===true&&scenarioId===FIRST_CHAPTER.id&&version===FIRST_CHAPTER.version&&
  (['starter','pro','enterprise'].includes(identity.plan)||['owner','admin'].includes(identity.role));
}
export function livePersonalAccess(resolve:()=>Promise<PersonalIdentity|null>){
 return async(actor:Actor,attempt:Attempt):Promise<Access>=>{
  const current=await resolve();
  const own=actor.active===true&&!!current&&current.id===actor.id&&attempt.ownerId===actor.id&&
   attempt.organizationId===null&&personalChapterEntitled(current,attempt.scenarioId,attempt.scenarioVersion);
  return {read:own,decide:own,configure:own};
 };
}
