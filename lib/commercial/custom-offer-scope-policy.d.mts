import type {CustomOffer} from './custom-offer-policy.mjs';
export type ScopeCertificate={offerId:string;certifiedBy:string;moduleKeys:string[];version:string;certifiedAt:string;revokedAt:string|null};
export type ScopeMapping={offerId:string;moduleKey:string;certificationVersion:string;kind:string;catalogKey:string|null;entitlementKeys:string[]};
export type ScopeCatalog={key:string;active:boolean;product:string;kind:string;seatBased:boolean;entitlementKeys:string[]};
export type ResolvedScope={offerId:string;version:string;structuralModules:string[];items:{moduleKey:string;catalogKey:string;seatBased:boolean;entitlementKeys:string[]}[];entitlementKeys:string[]};
export function resolveCertifiedCustomScope(input:{offer:CustomOffer;certificate:ScopeCertificate;mappings:ScopeMapping[];catalog:ScopeCatalog[];nowMs?:number}):ResolvedScope;
export function auditCustomScopeExistingRights(scope:ResolvedScope,existingRights:{entitlementKey:string;active:boolean;validUntil:string}[],nowMs?:number):{permitted:boolean;unexpectedEntitlementKeys:string[]};
