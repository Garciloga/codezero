import 'server-only';
import {attemptListCursor,validAttemptList,type AttemptListPage} from './attempt-list.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Attempt,AttemptRepository,Actor,Access} from './attempt-service';

/** The actor ID must come from getUser()/workspaceUser(), never request JSON.
 * The private store RPC is service_role only. No service key is passed to a client.
 * This initial durable adapter supports personal contexts only; team scope stays denied.
 */
const validContext=(org:unknown)=>org===null||(typeof org==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(org));
export function supabaseAttemptRepository(client:Pick<SupabaseClient,'rpc'>,actorId:string):AttemptRepository {
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId))throw Error('INVALID_ACTOR');
 async function run(action:string,id:string,expected:number|null=null,attempt:Attempt|null=null){
  if(attempt&&(attempt.ownerId!==actorId||!validContext(attempt.organizationId)))throw Error('CONTEXT_UNSUPPORTED');
  const {data,error}=await client.rpc('detroid_attempt_store',{p_actor:actorId,p_action:action,p_id:id,p_expected:expected,p_attempt:attempt});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':'ATTEMPT_STORE_UNAVAILABLE');
  if(!data||typeof data.applied!=='boolean'||!Object.hasOwn(data,'attempt'))throw Error('INVALID_STORE_RESPONSE');
  const row=data.attempt as Attempt|null;
  if(row&&(row.id!==id||row.ownerId!==actorId||!validContext(row.organizationId)||!Array.isArray(row.commands)||!Number.isSafeInteger(row.revision)))throw Error('INVALID_STORE_RESPONSE');
  return {applied:data.applied as boolean,attempt:row};
 }
 return {
  async read(id){return (await run('read',id)).attempt;},
  async insert(attempt){return (await run('insert',attempt.id,null,attempt)).applied;},
  async compareAndSwap(id,expected,next){return (await run('compare_and_swap',id,expected,next)).applied;},
 };
}

/** Paired with the store's live profile check on every read/write. */
export async function personalAttemptAccess(actor:Actor,attempt:Attempt):Promise<Access>{
 const own=actor.active&&actor.id===attempt.ownerId&&attempt.organizationId===null;
 return {read:own,decide:own,configure:own};
}
/** Owner access in personal or company context. `memberOf` must come from a live server read of the
 * actor's active memberships; the store rechecks membership inside every transaction as well.
 * Leaders never get access here: their visibility goes through the review queue policy. */
export function ownerContextAccess(memberOf:ReadonlySet<string>){
 return async(actor:Actor,attempt:Attempt):Promise<Access>=>{
  const own=actor.active&&actor.id===attempt.ownerId&&(attempt.organizationId===null||memberOf.has(attempt.organizationId));
  return {read:own,decide:own,configure:own};
 };
}

/** Separate metadata read: listing never loads or returns the command history. */
export function supabaseAttemptLister(client:Pick<SupabaseClient,'rpc'>){
 return async(actor:Actor,before:string|null):Promise<AttemptListPage>=>{
  if(!actor.active||!actor.id)throw Error('FORBIDDEN');
  const cursor=before===null?null:attemptListCursor(before);
  if(before!==null&&!cursor)throw Error('INVALID_ATTEMPT_CURSOR');
  const {data,error}=await client.rpc('list_detroid_attempts',{p_actor:actor.id,p_before_at:cursor?.at??null,p_before_id:cursor?.id??null});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':'ATTEMPT_LIST_UNAVAILABLE');
  if(!validAttemptList(data)||data.nextCursor!==null&&data.nextCursor===before)throw Error('INVALID_ATTEMPT_LIST');
  return data;
 };
}
