/**
 * Enterprise modular licensing — phase 3 policy draft.
 *
 * Pure read-only policy checks. This is not an authorization engine, a
 * verified contract resolver, a database mutation or a Stripe integration.
 * Never use proposal decisions to unlock actual server routes: the operative
 * entitlements, tenant checks and RLS remain authoritative.
 */
import {
 ENTERPRISE_MODULES,quoteEnterpriseProposal,
 type EnterpriseModuleKey,type EnterpriseQuoteRequest
} from './enterprise-modular-pricing-proposal.ts';

export type TenantMembership = {
 userId:string; organizationId:string;
 status:'active'|'invited'|'suspended'|'removed';
 role:'owner'|'admin'|'leader'|'employee';
};
export type SeatAssignment = {
 organizationId:string;userId:string; modules:readonly EnterpriseModuleKey[];
};
export type ContractSnapshot = {
 organizationId:string;
 state:'active'|'trialing'|'past_due'|'canceled'|'expired'|'unverified';
 verifiedByServer:boolean;
 contractedSeats:number;
 validUntilEpochMs:number;
};
export type LicenseAudit = {
 organizationId:string;
 activeMembers:number;
 contractedSeats:number;
 unassignedSeats:number;
 uniqueAssignedMembers:number;
 overCapacity:boolean;
 invalidAssignmentUsers:string[];
 crossTenantAssignmentUsers:string[];
 uncontractedModules:EnterpriseModuleKey[];
 canProvision:false;
};
/**
 * Checks scoped membership/assignment counts against a verified snapshot.
 * Invalid or duplicate assignments are reported, not silently counted.
 * A proposal alone is NEVER sufficient to provision a paid entitlement.
 */
export function auditEnterpriseSeatProposal(input:{
 organizationId:string;
 contract:ContractSnapshot|null;
 memberships:readonly TenantMembership[];
 assignments:readonly SeatAssignment[];
 proposedModules:readonly EnterpriseModuleKey[];
 nowEpochMs:number;
}):LicenseAudit {
 const {organizationId,contract,memberships,assignments,nowEpochMs}=input;
 if(!organizationId||!Number.isFinite(nowEpochMs))throw Error('INVALID_SCOPE');
 if(!contract||!contract.verifiedByServer||contract.organizationId!==organizationId||
    !['active','trialing'].includes(contract.state)||
    !Number.isFinite(contract.validUntilEpochMs)||contract.validUntilEpochMs<=nowEpochMs||
    !Number.isSafeInteger(contract.contractedSeats)||contract.contractedSeats<0)
   throw Error('VERIFIED_ACTIVE_CONTRACT_REQUIRED');
 const memberKeys=new Set<string>();
 const active=new Set<string>();
 for(const m of memberships){
  if(!m.userId||!m.organizationId)throw Error('INVALID_MEMBERSHIP');
  const k=m.organizationId+':'+m.userId;
  if(memberKeys.has(k))throw Error('DUPLICATE_MEMBERSHIP');
  memberKeys.add(k);
  if(m.organizationId===organizationId&&m.status==='active')active.add(m.userId);
 }
 const proposed=new Set(input.proposedModules);
 for(const key of proposed)if(!ENTERPRISE_MODULES.some(m=>m.key===key))throw Error('UNKNOWN_MODULE');
 const seen=new Set<string>();
 const invalidAssignmentUsers:string[]=[];
 const crossTenantAssignmentUsers:string[]=[];
 const uncontracted=new Set<EnterpriseModuleKey>();
 for(const a of assignments){
  if(!a.userId||!a.organizationId)throw Error('INVALID_ASSIGNMENT');
  if(a.organizationId!==organizationId){crossTenantAssignmentUsers.push(a.userId);continue;}
  if(seen.has(a.userId))throw Error('DUPLICATE_ASSIGNMENT');
  seen.add(a.userId);
  if(!active.has(a.userId))invalidAssignmentUsers.push(a.userId);
  for(const mod of a.modules){
    if(!ENTERPRISE_MODULES.some(m=>m.key===mod))throw Error('UNKNOWN_MODULE');
    if(!proposed.has(mod))uncontracted.add(mod);
  }
 }
 const activeMembers=active.size;
 const uniqueAssignedMembers=assignments.filter(a=>a.organizationId===organizationId&&active.has(a.userId)).length;
 const overCapacity=activeMembers>contract.contractedSeats||uniqueAssignedMembers>contract.contractedSeats;
 return {
  organizationId,activeMembers,contractedSeats:contract.contractedSeats,
  unassignedSeats:Math.max(0,contract.contractedSeats-activeMembers),
  uniqueAssignedMembers,overCapacity,
  invalidAssignmentUsers,crossTenantAssignmentUsers,
  uncontractedModules:[...uncontracted],canProvision:false
 };
}

export type SeatChangePreview={
 organizationId:string;
 currentSeats:number;requestedSeats:number;addedSeats:number;
 currentAnnualCents:number;targetAnnualCents:number;
 annualDeltaCents:number;
 // An actual proration MUST be calculated by a trusted Stripe Test invoice.
 prorationCents:null;
 requiresCustomerConsent:true;
 requiresOwnerCommercialApproval:true;
 executesBilling:false;
};
/** Owner-reviewed commercial PREVIEW; never alter live subscriptions. */
export function previewEnterpriseSeatIncrease(input:{
 organizationId:string;
 currentSeats:number;
 requestedSeats:number;
 quote:Omit<EnterpriseQuoteRequest,'seats'>;
}):SeatChangePreview {
 if(!input.organizationId)throw Error('INVALID_SCOPE');
 const {currentSeats,requestedSeats}=input;
 if(!Number.isSafeInteger(currentSeats)||currentSeats<5||
    !Number.isSafeInteger(requestedSeats)||requestedSeats<=currentSeats)
   throw Error('INVALID_SEAT_INCREASE');
 const before=quoteEnterpriseProposal({...input.quote,seats:currentSeats});
 const after=quoteEnterpriseProposal({...input.quote,seats:requestedSeats});
 return {
  organizationId:input.organizationId,currentSeats,requestedSeats,
  addedSeats:requestedSeats-currentSeats,
  currentAnnualCents:before.annualPrepayCents,targetAnnualCents:after.annualPrepayCents,
  annualDeltaCents:after.annualPrepayCents-before.annualPrepayCents,
  prorationCents:null,requiresCustomerConsent:true,
  requiresOwnerCommercialApproval:true,executesBilling:false
 };
}
