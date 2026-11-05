import type {FeatureSpec} from './feature-catalog.ts';

export type CompanyFeatureState =
 'planned'|'commercial_mapping_pending'|'verification_unavailable'|
 'not_recorded'|'expired'|'seat_not_assigned'|'right_registered';

export type OrganizationEntitlementRow={
 entitlement_key:string;
 active:boolean;
 seat_limit:number;
 valid_until:string|null;
};
export type OrganizationSeatRow={entitlement_key:string;user_id:string};
export type CompanyAccessSnapshot={
 verified:boolean;
 actorId:string;
 entitlements:readonly OrganizationEntitlementRow[];
 seats:readonly OrganizationSeatRow[];
};

/**
 * Read-only reflection of recorded company entitlements.
 * It NEVER grants access, labels an unverified route "live", or replaces RLS.
 * No recorded key does not mean an older paid contract is absent: legacy
 * systems remain independent and must be reconciled before a plan matrix.
 */
export function companyFeatureState(
 feature:Pick<FeatureSpec,'stage'|'entitlementKey'>,
 snapshot:CompanyAccessSnapshot,
 now=Date.now()
):CompanyFeatureState{
 if(feature.stage==='planned')return 'planned';
 if(!feature.entitlementKey)return 'commercial_mapping_pending';
 if(!snapshot.verified)return 'verification_unavailable';
 const row=snapshot.entitlements.find(e=>e.entitlement_key===feature.entitlementKey);
 if(!row)return 'not_recorded';
 if(!row.active)return 'expired';
 if(row.valid_until!==null&&(!Number.isFinite(Date.parse(row.valid_until))||Date.parse(row.valid_until)<=now))return 'expired';
 if(row.seat_limit>0&&!snapshot.seats.some(s=>s.entitlement_key===feature.entitlementKey&&s.user_id===snapshot.actorId))
  return 'seat_not_assigned';
 return 'right_registered';
}

export const COMPANY_FEATURE_LABELS:Readonly<Record<CompanyFeatureState,string>>={
 planned:'Planificado · sin activación',
 commercial_mapping_pending:'Pendiente de conciliación comercial',
 verification_unavailable:'No se pudo verificar el derecho',
 not_recorded:'Sin registro en el nuevo catálogo',
 expired:'Derecho sin vigencia',
 seat_not_assigned:'Derecho empresarial · sin asiento asignado',
 right_registered:'Derecho empresarial registrado'
};
