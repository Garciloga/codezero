export type InventoryAccessory={id:string;tag:string;name:string;serial?:string|null};
export type InventoryMyAsset={id:string;tag:string;name:string;manufacturer?:string|null;model?:string|null;serial?:string|null;status:"assigned"|"loaned";condition:"new"|"good"|"fair"|"damaged"|"lost"|"maintenance";due_at?:string|null;accessories:InventoryAccessory[]};
type Page<T>={items:T[];nextCursor:string|null};
type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
export function createAssetReader(rpc:Rpc,organizationId:string):{
 mine(options?:{after?:string|null;limit?:number}):Promise<Page<InventoryMyAsset>>;
 detail(asset:string):Promise<Record<string,unknown>&{id:string;accessories:unknown[];history:unknown[]}>;
 offboarding(employee:string,options?:{after?:string|null;limit?:number}):Promise<Page<Record<string,unknown>&{id:string;tag:string;name:string;return_status:string}>>;
};
