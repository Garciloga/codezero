import 'server-only';
import {createAdminSupabase} from '../../admin';
import type {SalesCandidate} from './connector-records';
import {validCandidate} from './connector-records';

export type IngestReceipt={account_id:string;created:boolean;archived:boolean;matched_by:string;
 action:'CREATED'|'REUSED'|'KEPT_ARCHIVED'};
export class IngestConflict extends Error{
 constructor(public readonly code:'IDENTITY_REVIEW_REQUIRED'|'INVALID_CANDIDATE'|'INGEST_UNAVAILABLE'){
  super(code);
 }
}
/** One trusted, atomic RPC for owner-admin imports and background provider sync.
 * Does not send emails or activate commercial stages.
 */
export async function ingestSalesCandidate(actorId:string,candidate:SalesCandidate):Promise<IngestReceipt>{
 if(!validCandidate(candidate))throw new IngestConflict('INVALID_CANDIDATE');
 const db=createAdminSupabase();
 const {data,error}=await db.rpc('crm_register_prospect',{
  p_actor:actorId,p_name:candidate.company,p_source:'outbound',
  p_contact_name:candidate.contact_name,p_contact_email:candidate.email,
  p_contact_phone:candidate.phone,p_seats:null,p_cents:null,
  p_next_step:null,p_next_at:null,
  p_identity_source:candidate.provider,p_external_ref:candidate.external_ref
 });
 if(error){
  if(error.message?.includes('CRM_IDENTITY_CONFLICT_REVIEW_REQUIRED'))
   throw new IngestConflict('IDENTITY_REVIEW_REQUIRED');
  throw new IngestConflict('INGEST_UNAVAILABLE');
 }
 if(!data||typeof data.account_id!=='string'||typeof data.created!=='boolean'||
    typeof data.archived!=='boolean')throw new IngestConflict('INGEST_UNAVAILABLE');
 return {account_id:data.account_id,created:data.created,archived:data.archived,
  matched_by:typeof data.matched_by==='string'?data.matched_by:'unknown',
  action:data.archived?'KEPT_ARCHIVED':data.created?'CREATED':'REUSED'};
}
