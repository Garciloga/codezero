import {createHash,randomUUID} from 'node:crypto';
/**
 * Nara QA Master: a real stateful support-ticket backend journey.
 * Only call from the already guarded QA Preview auth smoke, using the four
 * freshly provisioned QA-only identities. Never use production or customer IDs.
 */
export async function runQASupportTicketJourney({admin,learner,outsider,actorId,runId}){
 if(!/^\d{8}-[0-9a-f]{10}$/.test(runId??'')||
    !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(actorId??''))
  return {status:'BLOCKED',cleanup:'NOT_STARTED',code:'INVALID_QA_FIXTURE'};
 const subject='Nara QA '+runId+' ticket E2E';
 const description='Ticket temporal para verificar acceso, aislamiento y limpieza Nara QA.';
 const category='tecnico',affectedModule='support',requestId=randomUUID();
 const requestFingerprint=createHash('sha256').update(JSON.stringify({
  subject,description,category,originalQuery:'',affectedModule,imageHash:null
 })).digest('hex');
 const payload={
  subject,description,category,affected_module:affectedModule,
  request_id:requestId,request_fingerprint:requestFingerprint
 };
 let status='BLOCKED',code='QA_SUPPORT_NOT_RUN',clean=false;
 const createdIds=[];
 try{
  const before=await admin.from('support_tickets').select('id')
   .eq('user_id',actorId).eq('subject',subject);
  if(before.error||!Array.isArray(before.data)||before.data.length)
   throw Error('QA_SUPPORT_PREFLIGHT_FAILED');
  const created=await admin.rpc('mutate_support_ticket',{
   p_actor:actorId,p_action:'create',p_payload:payload
  });
  if(created.error||!/^\d+$/.test(String(created.data??'')))
   throw Error('QA_SUPPORT_CREATE_FAILED');
  const id=String(created.data);
  const owner=await learner.from('support_tickets').select('id,user_id,subject')
   .eq('id',id).maybeSingle();
  if(owner.error||!owner.data||String(owner.data.id)!==id||
     owner.data.user_id!==actorId||owner.data.subject!==subject)
   throw Error('QA_SUPPORT_OWNER_READ_FAILED');
  const other=await outsider.from('support_tickets').select('id').eq('id',id).maybeSingle();
  if(other.error||other.data)
   throw Error('QA_SUPPORT_RLS_ISOLATION_FAILED');
  // Retry a timed-out HTTP submit, including two parallel deliveries of the
  // same request. Both must resolve to the original ticket without a second
  // opening message. The DB advisory lock + unique request index are real.
  const repeats=await Promise.all([admin.rpc('mutate_support_ticket',{
   p_actor:actorId,p_action:'create',p_payload:payload
  }),admin.rpc('mutate_support_ticket',{
   p_actor:actorId,p_action:'create',p_payload:payload
  })]);
  if(repeats.some(r=>r.error||String(r.data)!==id))
   throw Error('QA_SUPPORT_IDEMPOTENT_REPLAY_FAILED');
  const collision=await admin.rpc('mutate_support_ticket',{
   p_actor:actorId,p_action:'create',
   p_payload:{...payload,request_fingerprint:'0'.repeat(64)}
  });
  if(!collision.error||collision.data)
   throw Error('QA_SUPPORT_REQUEST_CONFLICT_ACCEPTED');
  const tickets=await admin.from('support_tickets').select('id')
   .eq('user_id',actorId).eq('subject',subject);
  if(tickets.error||!Array.isArray(tickets.data)||tickets.data.length!==1||
     String(tickets.data[0].id)!==id)
   throw Error('QA_SUPPORT_DUPLICATE_TICKET_PERSISTED');
  const msg=await admin.from('support_ticket_messages').select('id')
   .eq('ticket_id',id);
  if(msg.error||!Array.isArray(msg.data)||msg.data.length!==1)
   throw Error('QA_SUPPORT_MESSAGE_NOT_PERSISTED');
  // Support messages must inherit the ticket owner's RLS boundary.
  const privateMessage=await learner.from('support_ticket_messages').select('id')
   .eq('ticket_id',id).maybeSingle();
  if(privateMessage.error||!privateMessage.data)
   throw Error('QA_SUPPORT_OWNER_MESSAGE_NOT_VISIBLE');
  const outsideMessage=await outsider.from('support_ticket_messages').select('id')
   .eq('ticket_id',id).maybeSingle();
  if(outsideMessage.error||outsideMessage.data)
   throw Error('QA_SUPPORT_MESSAGE_CROSS_TENANT_LEAK');

  // Confirm that a foreign company cannot change this ticket or inject
  // messages. Readback uses the QA-only admin after the rejected operations.
  const changed=await outsider.from('support_tickets')
   .update({status:'closed'}).eq('id',id).select('id');
  if(changed.error&&changed.error.code!=='42501')
   throw Error('QA_SUPPORT_UPDATE_DENIAL_UNVERIFIED');
  if((changed.data??[]).length)
   throw Error('QA_SUPPORT_FOREIGN_UPDATE_ALLOWED');
  const injected=await outsider.from('support_ticket_messages').insert({
   ticket_id:id,sender_user_id:actorId,sender_role:'user',
   body:'Nara QA unauthorized message probe'
  }).select('id');
  if(injected.error&&injected.error.code!=='42501')
   throw Error('QA_SUPPORT_MESSAGE_INSERT_DENIAL_UNVERIFIED');
  if((injected.data??[]).length)
   throw Error('QA_SUPPORT_MESSAGE_INSERT_ALLOWED');
  const after=await admin.from('support_tickets').select('status')
   .eq('id',id).maybeSingle();
  if(after.error||!after.data||after.data.status!=='open')
   throw Error('QA_SUPPORT_TICKET_CHANGED');
  const afterMessages=await admin.from('support_ticket_messages').select('id')
   .eq('ticket_id',id);
  if(afterMessages.error||!Array.isArray(afterMessages.data)||afterMessages.data.length!==1)
   throw Error('QA_SUPPORT_MESSAGE_INTEGRITY_FAILED');
  status='PASS';code='TICKET_CREATED_READ_ISOLATED_AND_MESSAGE_PERSISTED';
 }catch(e){
  const allowed=['QA_SUPPORT_PREFLIGHT_FAILED','QA_SUPPORT_CREATE_FAILED',
   'QA_SUPPORT_OWNER_READ_FAILED','QA_SUPPORT_RLS_ISOLATION_FAILED',
   'QA_SUPPORT_MESSAGE_NOT_PERSISTED','QA_SUPPORT_OWNER_MESSAGE_NOT_VISIBLE',
   'QA_SUPPORT_MESSAGE_CROSS_TENANT_LEAK','QA_SUPPORT_UPDATE_DENIAL_UNVERIFIED',
   'QA_SUPPORT_FOREIGN_UPDATE_ALLOWED','QA_SUPPORT_MESSAGE_INSERT_DENIAL_UNVERIFIED',
   'QA_SUPPORT_MESSAGE_INSERT_ALLOWED','QA_SUPPORT_TICKET_CHANGED',
   'QA_SUPPORT_MESSAGE_INTEGRITY_FAILED',
   'QA_SUPPORT_IDEMPOTENT_REPLAY_FAILED','QA_SUPPORT_REQUEST_CONFLICT_ACCEPTED',
   'QA_SUPPORT_DUPLICATE_TICKET_PERSISTED'];
  status='FAIL';code=allowed.includes(e?.message)?e.message:'QA_SUPPORT_OPERATION_FAILED';
 }finally{
  try{
   // Reconcile by exact newly created actor and high-entropy run subject.
   // Even if the RPC response was lost, no QA ticket is abandoned.
   const found=await admin.from('support_tickets').select('id')
    .eq('user_id',actorId).eq('subject',subject);
   if(found.error||!Array.isArray(found.data)||found.data.length>10)
    throw Error('QA_SUPPORT_CLEANUP_LOOKUP_FAILED');
   for(const row of found.data){
    const id=String(row.id);
    if(!/^\d+$/.test(id))throw Error('QA_SUPPORT_CLEANUP_ID_INVALID');
    createdIds.push(id);
    const removed=await admin.from('support_tickets').delete()
     .eq('id',id).eq('user_id',actorId);
    if(removed.error)throw Error('QA_SUPPORT_CLEANUP_DELETE_FAILED');
   }
   const later=await admin.from('support_tickets').select('id')
    .eq('user_id',actorId).eq('subject',subject);
   if(later.error||!Array.isArray(later.data)||later.data.length)
    throw Error('QA_SUPPORT_TICKET_REMAINS');
   if(createdIds.length){
    const messages=await admin.from('support_ticket_messages').select('id')
     .in('ticket_id',createdIds);
    if(messages.error||!Array.isArray(messages.data)||messages.data.length)
     throw Error('QA_SUPPORT_MESSAGE_REMAINS');
   }
   clean=true;
  }catch{clean=false;}
 }
 if(!clean)return {status:'BLOCKED',cleanup:'FAIL',code:'QA_SUPPORT_TEARDOWN_UNVERIFIED'};
 return {status,cleanup:'PASS',code};
}
