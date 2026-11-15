export declare function applySiteScan(db:any,scan:{
  scanned:number;indexed:number;
  failures:{url:string;reason:string}[];skipped:{url:string;reason:string}[];
  pages:{url:string;title:string;text:string;hash:string}[];
},now?:string):Promise<{
  visited:number;indexed:number;failures:{url:string;reason:string}[];
  skipped:{url:string;reason:string}[];retired:number;unchanged:number;added:number;updated:number;
  source:string;externalModelUsed:false;privatePagesIndexed:false;
}>;
