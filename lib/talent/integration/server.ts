import 'server-only';
import {createHmac} from 'node:crypto';
import {createAdminSupabase} from '../../admin';
import {requireTalent} from '../server/authz';
import {TalentError,isTalentFeatureEnabled,talentErrorFromDb} from '../core';
import {isUuid} from '../../workspace-sandbox';
import {invitationHash} from '../network/invitation.ts';
import {hireConfirmation,integrationEnabled,type HiringQueueItem} from './policy.ts';

async function context(org:string,permission:'candidates.write'|'placements.read'|'placements.write',flag:'talent.network'|'talent.billing') {
 if(!integrationEnabled(process.env))throw new TalentError('TALENT_DISABLED');
 const ctx=await requireTalent(org,permission,'talent.integration');
 if(!isTalentFeatureEnabled(flag,process.env,ctx.flags))throw new TalentError('TALENT_DISABLED');
 return ctx;
}
async function rpc(name:string,args:Record<string,unknown>) {
 const {data,error}=await createAdminSupabase().rpc(name,args);
 if(error)throw new TalentError(talentErrorFromDb(error.message));
 return data;
}
export async function inviteNetwork(org:string,networkId:string,vacancyId:string,requestId:string) {
 const ctx=await context(org,'candidates.write','talent.network');
 if(![networkId,vacancyId,requestId].every(isUuid))throw new TalentError('TALENT_INVALID_INPUT');
 const secret=process.env.TALENT_NETWORK_INVITATION_SECRET;
 if(!secret||secret.length<32)throw new TalentError('TALENT_PREFLIGHT');
 // Stable token for a retry, scoped to this exact actor and intent; only its hash is stored.
 const token=createHmac('sha256',secret).update(JSON.stringify([org,ctx.userId,networkId,vacancyId,requestId])).digest('base64url').slice(0,32);
 await rpc('talent12_network_invite',{p_org:org,p_actor:ctx.userId,p_network:networkId,p_vacancy:vacancyId,p_request:requestId,p_hash:invitationHash(token)});
 return token;
}
export async function hiringQueue(org:string):Promise<HiringQueueItem[]> {
 if(!integrationEnabled(process.env))return [];
 const ctx=await context(org,'placements.read','talent.billing');
 return await rpc('talent12_hiring_queue',{p_org:org,p_actor:ctx.userId}) as HiringQueueItem[];
}
export async function confirmHire(org:string,input:unknown) {
 const ctx=await context(org,'placements.write','talent.billing');
 const command=hireConfirmation(input);
 return rpc('talent12_confirm_hire',{p_org:org,p_actor:ctx.userId,p_input:command}) as Promise<{eventId:string;placementId:string;replay:boolean}>;
}
