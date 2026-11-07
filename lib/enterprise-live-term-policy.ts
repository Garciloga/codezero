/** Invoice periods must match the immutable billing interval of the purchased SKU. */
export type EnterpriseLiveBillingInterval='month'|'year';
export function enterprisePaidTermValid(
 start:number|undefined,end:number|undefined,
 interval:EnterpriseLiveBillingInterval,nowSeconds:number
):boolean{
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||
    !Number.isSafeInteger(nowSeconds)||!start||!end||
    end<=start||end<=nowSeconds)return false;
 const days=(end-start)/86400;
 return interval==='month'?days>=27&&days<=32:
  interval==='year'?days>=300&&days<=400:false;
}
