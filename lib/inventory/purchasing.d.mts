type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
type Result={ok:true;data?:unknown}|{ok:false;message:string};
export type PurchaseProduct={value:string;label:string;tracksLots:boolean;unitScale:number};
export type PurchaseLineDraft={product_id:string;quantity:string;unit_cost:string};
export type PurchaseOrderFields={supplier_id:string;location_id:string;currency:string;expected_on?:string;lines:{product_id:string;quantity:number;unit_cost_minor?:number}[]};
export type PurchaseTerms={pack_units:number;minimum_units:number;lead_days:number;supplier_sku:string|null};
export type PurchaseOrderLine={id:string;product_id:string;product_name:string;sku:string;unit:string;unit_scale:number;tracks_lots:boolean;ordered:number;received:number;unit_cost_minor:number|null;terms:PurchaseTerms|null};
export type PurchaseOrder={id:string;status:string;currency:string;expected_on:string|null;created_at:string;approved_at:string|null;location_id:string;scope:"assets"|"operations";supplier:{id:string;name:string;lead_days:number|null;payment_terms:string|null};requested_by:string;approved_by:string|null;lines:PurchaseOrderLine[];receipts:{id:string;line_id:string;quantity:number;lot_id:string|null;delivery_reference:string;received_at:string;received_by:string}[];can_edit:boolean;can_submit:boolean;can_approve:boolean;can_cancel:boolean;can_receive:boolean};
export function moneyToMinor(text:string):number|null;
export function buildOrder(input:{supplier_id:string;location_id:string;currency:string;expected_on?:string;lines:PurchaseLineDraft[]},products:readonly PurchaseProduct[]):PurchaseOrderFields;
export function roundToTerms(qty:number,terms:PurchaseTerms|null|undefined):number;
export function parseOrder(data:unknown):PurchaseOrder;
export function createPurchasing(rpc:Rpc,org:string):{
 create(fields:PurchaseOrderFields,requestId:string):Promise<{ok:true;orderId:string}|{ok:false;message:string}>;
 setLine(fields:Record<string,unknown>,requestId:string):Promise<Result>;
 stage(kind:"purchase_submit"|"purchase_approve"|"purchase_cancel"|"purchase_receive",fields:Record<string,unknown>,requestId:string):Promise<Result>;
 setTerms(fields:Record<string,unknown>,requestId:string):Promise<Result>;
 read(order:string):Promise<PurchaseOrder>;
};
