import 'server-only';
import {attemptListCursor,validAttemptList,type AttemptListPage} from './attempt-list.ts';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Attempt,AttemptRepository,Actor,Access} from './attempt-service';

/** The actor ID must come from getUser()/workspaceUser(), never request JSON.
 * The private store RPC is service_role only. No service key is passed to a client.
 * This initial durable adapter supports personal contexts only; team scope stays denied.
 */
export function supabaseAttemptRepository(client:Pick<SupabaseClient,'rpc'>,actorId:string):AttemptRepository {
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actorId))throw Error('INVALID_ACTOR');
 async function run(action:string,id:string,expected:number|null=null,attempt:Attempt|null=null){
  if(attempt&&(attempt.ownerId!==actorId||attempt.organizationId!==null))throw Error('CONTEXT_UNSUPPORTED');
  const {data,error}=await client.rpc('detroid_attempt_store',{p_actor:actorId,p_action:action,p_id:id,p_expected:expected,p_attempt:attempt});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':'ATTEMPT_STORE_UNAVAILABLE');
  if(!data||typeof data.applied!=='boolean'||!Object.hasOwn(data,'attempt'))throw Error('INVALID_STORE_RESPONSE');
  const row=data.attempt as Attempt|null;
  if(row&&(row.id!==id||row.ownerId!==actorId||row.organizationId!==null||!Array.isArray(row.commands)||!Number.isSafeInteger(row.revision)))throw Error('INVALID_STORE_RESPONSE');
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

/** Prepared comparison adapter. Use the session-bound client; never connect this
 * to a product route before F1 approval and the dispatcher SQL authorization. */
export function supabaseComparisonPair(client:Pick<SupabaseClient,'rpc'>){
 return async(actor:Actor,left:string,right:string):Promise<Attempt[]>=>{
  if(!actor.active||!actor.id)throw Error('FORBIDDEN');
  if(left===right||![left,right].every(id=>/^[a-zA-Z0-9_-]{1,100}$/.test(id)))throw Error('INVALID_COMPARISON');
  const {data,error}=await client.rpc('read_detroid_comparison_pair',{p_actor:actor.id,p_left:left,p_right:right});
  if(error)throw Error(error.code==='42501'?'FORBIDDEN':error.message?.includes('NOT_FOUND')?'NOT_FOUND':'COMPARISON_UNAVAILABLE');
  if(!Array.isArray(data)||data.length!==2||new Set(data.map(row=>row?.id)).size!==2
   ||data.some(row=>!row||![left,right].includes(row.id)||row.ownerId!==actor.id||row.organizationId!==null
    ||typeof row.scenarioId!=='string'||!Number.isSafeInteger(row.scenarioVersion)||row.scenarioVersion<1
    ||!Number.isSafeInteger(row.revision)||row.revision<0||!Array.isArray(row.commands)))throw Error('INVALID_STORE_RESPONSE');
  return data as Attempt[];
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
