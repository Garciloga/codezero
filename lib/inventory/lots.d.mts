export type InventoryLot={id:string;lot_code:string;expires_on:string|null;expired:boolean;physical:number;reserved:number;available:number};
export type LotPage={items:InventoryLot[];total:number;nextCursor:string|null};
type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error?:{code?:string}|null}>;
export function toBaseUnits(text:string,scale:number):number;
export function fromBaseUnits(n:number,scale:number):string;
export function parseLots(data:unknown):InventoryLot[];
export function parseLotPage(data:unknown,limit?:number):LotPage;
export function suggestLot(lots:readonly InventoryLot[],movement:string):string|null;
export function lotProblem(lot:InventoryLot|undefined|null,movement:string,qty:number|null):string|null;
export function createLotClient(rpc:Rpc,org:string):{
 read(location:string,scope:"assets"|"operations",product:string,search?:string):Promise<InventoryLot[]>;
 readPage(location:string,scope:"assets"|"operations",product:string,options?:{after?:string|null;limit?:number}):Promise<LotPage>;
 create(location:string,fields:{product_id:string;lot_code:string;expires_on?:string|null},requestId:string):Promise<{ok:true;lotId:string}|{ok:false;message:string}>;
};
