import type {Command} from './commands.ts';
import type {ClientScope} from './domain.ts';
import type {MoveApplicationInput} from '../core/types.ts';
export interface CommandPort {
 rpc(name:string,args:Record<string,unknown>):Promise<unknown>;
 apply(scope:ClientScope,vacancyId:string,candidateId:string):Promise<unknown>;
 move(scope:ClientScope,input:MoveApplicationInput):Promise<unknown>;
}
/** Same dispatcher for session Supabase transport and disposable SQL verification. */
export async function executeCommand(org:string,c:Command,port:CommandPort):Promise<unknown>{
 if(c.action==='link_client')return {clientId:await port.rpc('talent02_client_v1',{p_org:org,p_account:c.accountId,p_contact:c.contactId})};
 if(c.action==='vacancy')return port.rpc('talent02_vacancy_v1',{p_org:org,p_client:c.clientId,p_id:c.vacancyId,p_expected:c.expectedVersion,p_request:c.requestId,p_action:c.operation,p_payload:c.payload});
 if(c.action==='followup')return {activityId:await port.rpc('talent02_followup_v1',{p_org:org,p_account:c.accountId,p_request:c.requestId,p_body:c.body,p_next:c.next,p_at:c.at})};
 const scope={organizationId:org,clientId:c.clientId};
 if(c.action==='apply')return port.apply(scope,c.vacancyId,c.candidateId);
 return port.move(scope,{applicationId:c.applicationId,expectedVersion:c.expectedVersion,requestId:c.requestId,toStage:c.toStage});
}
