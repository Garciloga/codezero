/**
 * Evolution F4: strictly presentational, READ-ONLY preview of a future
 * activation workflow. The caller must authorize the actor/tenant before
 * reading; this parser never confers permission to activate people.
 */
export const readinessBlockers=[
 'HANDOFF_NOT_APPROVED','STAGING_CHANGED','CONTRACT_UNAVAILABLE',
 'CAPACITY_CHANGED','ACCOUNT_ACCEPTANCE_REQUIRED',
 'POSITION_ASSIGNMENT_PENDING','ACTIVATION_WORKER_DISABLED',
] as const;
export type ReadinessBlocker=typeof readinessBlockers[number];
export type ActivationReadiness={
 batchId:string;
 rowCount:number;
 availableSeatsSnapshot:number;
 reviewApproved:boolean;
 reviewValid:boolean;
 capacitySufficient:boolean;
 contractValid:boolean;
 readyForFutureWorkflow:boolean;
 activationEnabled:false;
 invitationsSent:0;
 accountsCreated:0;
 positionsAssigned:0;
 seatsReserved:0;
 groupThreshold:5;
 positionGroups:readonly {positionKey:string;count:number}[];
 blockers:readonly ReadinessBlocker[];
};
const allowed=new Set<string>(readinessBlockers);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uint=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0&&x<=100000;
export function parseActivationReadiness(
 data:unknown,expectedBatchId:string,
):ActivationReadiness|null {
 if(!data||typeof data!=='object'||Array.isArray(data)||!uuid.test(expectedBatchId))
  return null;
 const o=data as Record<string,unknown>;
 if(o.batchId!==expectedBatchId||
  !uint(o.rowCount)||o.rowCount<1||o.rowCount>100||
  !uint(o.availableSeatsSnapshot)||
  typeof o.reviewApproved!=='boolean'||
  typeof o.reviewValid!=='boolean'||
  typeof o.contractValid!=='boolean'||
  typeof o.capacitySufficient!=='boolean'||
  typeof o.readyForFutureWorkflow!=='boolean'||
  o.activationEnabled!==false||o.invitationsSent!==0||
  o.accountsCreated!==0||o.positionsAssigned!==0||o.seatsReserved!==0||
  o.groupThreshold!==5||!Array.isArray(o.positionGroups)||
  o.positionGroups.length>100||!Array.isArray(o.blockers)||
  o.blockers.length<3||o.blockers.length>7)return null;
 const groups:ActivationReadiness['positionGroups'][number][]=[];
 const groupKeys=new Set<string>();
 let displayedPeople=0;
 for(const g of o.positionGroups){
  if(!g||typeof g!=='object'||Array.isArray(g))return null;
  const v=g as Record<string,unknown>;
  if(typeof v.positionKey!=='string'||
    !/^[a-z0-9_]{1,80}$/.test(v.positionKey)||
    typeof v.count!=='number'||!Number.isSafeInteger(v.count)||
    v.count<5||v.count>100)return null;
  if(groupKeys.has(v.positionKey))return null;
  groupKeys.add(v.positionKey);
  displayedPeople+=v.count;
  if(displayedPeople>o.rowCount)return null;
  groups.push({positionKey:v.positionKey,count:v.count});
 }
 const blockers:ReadinessBlocker[]=[];
 for(const item of o.blockers){
  if(typeof item!=='string'||!allowed.has(item)||blockers.includes(item as ReadinessBlocker))
    return null;
  blockers.push(item as ReadinessBlocker);
 }
 for(const mandatory of [
   'ACCOUNT_ACCEPTANCE_REQUIRED','POSITION_ASSIGNMENT_PENDING',
   'ACTIVATION_WORKER_DISABLED',
 ] as const)if(!blockers.includes(mandatory))return null;
 // A false/unsafe "green" status should never override a missing approval,
 // stale staging or missing seat availability.
 const calculated=o.reviewApproved&&o.reviewValid&&
  o.contractValid&&o.capacitySufficient;
 if(o.readyForFutureWorkflow!==calculated)return null;
 if(o.availableSeatsSnapshot<o.rowCount&&o.capacitySufficient)return null;
 if(blockers.includes('HANDOFF_NOT_APPROVED')===o.reviewApproved)return null;
 if(blockers.includes('STAGING_CHANGED')===o.reviewValid)return null;
 if(blockers.includes('CONTRACT_UNAVAILABLE')===o.contractValid)return null;
 if(blockers.includes('CAPACITY_CHANGED')!==(o.contractValid&&!o.capacitySufficient))return null;
 return {
  batchId:expectedBatchId,rowCount:o.rowCount as number,
  availableSeatsSnapshot:o.availableSeatsSnapshot as number,
  reviewApproved:o.reviewApproved,reviewValid:o.reviewValid,
  contractValid:o.contractValid,capacitySufficient:o.capacitySufficient,
  readyForFutureWorkflow:o.readyForFutureWorkflow,
  activationEnabled:false,invitationsSent:0,accountsCreated:0,
  positionsAssigned:0,seatsReserved:0,groupThreshold:5,
  positionGroups:groups,blockers,
 };
}
