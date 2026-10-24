export function renewalProjection(input:{current:number;pending:number;occupied?:number;minimum?:number;plan:string;taxBasisPoints?:number|null;currency?:'mxn'|'usd'|null}):{current:number;next:number;pending:number;minimumHeld:boolean;currentAmount:{base:number|null;tax:number|null;total:number|null};nextAmount:{base:number|null;tax:number|null;total:number|null}};
export function validDepartureDate(iso:unknown,zone:string,now?:number):boolean;
export function paidCycleSeatInvoice(invoice:unknown,item:unknown,subscription:string):boolean;
