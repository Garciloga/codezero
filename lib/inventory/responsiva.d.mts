export type AssetDocumentKind="delivery"|"loan"|"return"|"damage"|"retirement";
export const TITLES:Record<AssetDocumentKind,string>;
export const SIGN_KIND:Record<AssetDocumentKind,"SIGN"|"ACKNOWLEDGE">;
export const KINDS:string[];
export function responsivaBlocks(kind:string,src:unknown,options?:{issuedAt?:string;damageNote?:string}):{text:string;size?:number;bold?:boolean;gap?:number}[];
export function validateSource(src:unknown,kind:string):unknown;
