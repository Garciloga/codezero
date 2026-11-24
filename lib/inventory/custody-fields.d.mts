export type CustodyMode="assign"|"loan"|"return";
export type CustodyAsset={id:string;name:string;tag:string;status:"stored"|"assigned"|"loaned"|"retired";condition:string;version:number;custodian_id:string|null;custodian_name:string|null;can_assign:boolean;can_return:boolean};
export function buildCustodyCommand(asset:CustodyAsset,location:string,mode:CustodyMode,fields:Record<string,string>):{kind:CustodyMode;fields:Record<string,string|number>};
