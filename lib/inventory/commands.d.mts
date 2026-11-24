export type InventoryCommandKind = "asset"|"product"|"supplier"|"contact"|"assign"|"return"|"stock"|"purchase"|"attach"|"detach";
export type InventoryFieldType = "text"|"category"|"location"|"scale"|"boolean"|"integer"|"supplier"|"email"|"asset"|"member"|"version"|"condition"|"product"|"lot"|"movement"|"quantity"|"currency";
export type InventoryField = readonly [key:string,label:string,type:InventoryFieldType,required:boolean];
export type InventoryCommand = {kind:InventoryCommandKind;fields:Record<string,string|number|boolean|null>};
export const specs: Record<InventoryCommandKind,{label:string;fields:readonly InventoryField[]}>;
export function validateCommand(kind:InventoryCommandKind,input:Record<string,string>):InventoryCommand;
