/**
 * Bloque 5 · 5.6 · Marketplace: reglas de derechos sobre el catálogo existente (ADDON_OFFERS).
 * No crea planes, precios ni cobros. APPROVED_ADDON_PRICES es la lista aprobada por el dueño: una
 * prueba falla si el catálogo cambia sin actualizarla, así ningún cobro nuevo entra sin aprobación.
 */
import {ADDON_OFFERS} from '../modular-offers.ts';

/** Approved by the owner. [key, billing kind, price cents, introductory cents or null]. */
export const APPROVED_ADDON_PRICES:readonly (readonly [string,'monthly'|'one_time',number,number|null])[]=[
 ['technical_essential','monthly',14900,null],['technical_complete','monthly',24900,null],['technical_teams','monthly',12900,null],
 ['ai_tutor','monthly',10000,5000],['route_customer_success','monthly',14900,null],['route_operations','monthly',14900,null],
 ['route_qa','monthly',14900,null],['route_data_bi','monthly',14900,null],['route_product','monthly',14900,null],
 ['route_management','monthly',14900,null],['route_solutions_integrations','monthly',14900,null],['route_enablement','monthly',14900,null],
 ['route_growth','monthly',14900,null],['routes_three','monthly',34900,null],['routes_all','monthly',49900,null],
 ['ai_simulator','monthly',12900,null],['tool_labs','monthly',9900,null],['verified_certificate','one_time',0,null],
 ['deep_diagnostic','one_time',19900,null],['mentoring','one_time',69900,null],
];
/** Reserved for Bloque 6: off by default, never shown to company employees, no price approved yet. */
export const RESERVED_ADDONS=['job_search'] as const;

export type Viewer={kind:'individual'|'company_member'|'company_admin';plan:'free'|'starter'|'pro'};
export type Right={key:string;visible:boolean;canBuy:boolean;reason:'self_service'|'included'|'company_decides'|'company_admin_only'|'reserved'|'unknown'};

export function catalogMatchesApproval(offers:readonly {key:string;kind:string;cents:number;introductoryCents?:number}[]=ADDON_OFFERS as unknown as {key:string;kind:string;cents:number;introductoryCents?:number}[]){
 const now=offers.map(o=>[o.key,o.kind,o.cents,o.introductoryCents??null].join('|')).sort();
 const ok=APPROVED_ADDON_PRICES.map(a=>a.join('|')).sort();
 return {ok:JSON.stringify(now)===JSON.stringify(ok),unapproved:now.filter(x=>!ok.includes(x)),missing:ok.filter(x=>!now.includes(x))};
}

/**
 * Company employees never get a buy button: their company decides. Company admins see the catalog
 * but purchases stay in the company billing flow. Individuals self-serve, with Pro inclusions applied.
 */
export function addonRight(key:string,viewer:Viewer):Right{
 if((RESERVED_ADDONS as readonly string[]).includes(key))return {key,visible:false,canBuy:false,reason:'reserved'};
 const offer=ADDON_OFFERS.find(o=>o.key===key);if(!offer)return {key,visible:false,canBuy:false,reason:'unknown'};
 if(viewer.kind==='company_member')return {key,visible:true,canBuy:false,reason:'company_decides'};
 if(viewer.kind==='company_admin')return {key,visible:true,canBuy:false,reason:'company_admin_only'};
 if(offer.includedInPro&&viewer.plan==='pro')return {key,visible:true,canBuy:false,reason:'included'};
 return {key,visible:true,canBuy:true,reason:'self_service'};
}
