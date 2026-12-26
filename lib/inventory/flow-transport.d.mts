import type {InventoryRpc,InventoryScopeId} from "./workspace.mjs";
export type FlowKind="transfers"|"counts";
export type FlowMode="dispatch"|"transfer_receive"|"count_open"|"count_submit"|"count_approve"|"count_cancel";
export type FlowRow={id:string;product_name:string;status:string;unit_scale:number;remaining?:number;initial_quantity?:number;source_name?:string|null;destination_name?:string|null;direction?:string;counted_physical?:number|null;snapshot_physical?:number|null;can_receive?:boolean;can_submit?:boolean;can_approve?:boolean;lot_id?:string|null};
export function createInventoryFlowTransport(rpc:InventoryRpc,org:string):{read(location:string,scope:InventoryScopeId,kind:FlowKind,options?:{after?:string|null;limit?:number}):Promise<{items:FlowRow[];nextCursor:string|null}>;submit(kind:FlowMode,fields:Record<string,string|number>,requestId:string):Promise<{ok:true;referenceId:string}|{ok:false;message:string}>};
