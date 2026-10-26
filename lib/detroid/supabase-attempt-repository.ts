import 'server-only';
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
