import type {InventoryRpc,InventoryScopeId} from "./workspace.mjs";
import type {SetupKind} from "./setup-fields.mjs";
export type SetupChoice={id:string;label:string;details:Record<string,unknown>};
export function createInventorySetupTransport(rpc:InventoryRpc,organizationId:string,scope:InventoryScopeId):{
 read(kind:"branches"|"locations"|"members"|"categories",options?:{after?:string|null;limit?:number}):Promise<{items:SetupChoice[];nextCursor:string|null}>;
 save(kind:SetupKind,fields:Record<string,string|number|boolean|null>,requestId:string):Promise<{ok:true;id:string;insertedCategories:number|null}|{ok:false;message:string}>;
};
