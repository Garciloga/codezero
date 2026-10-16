/** Verified Stripe refund/charge identity; bank settlement is NOT implied. */
type Refund={id:string;charge:string|null;amount:number;currency:string;status:string};
type Charge={id:string;amount:number;currency:string;status:string;paid:boolean};
export function validatedRefundChargeLink(refund:Refund,charge:Charge){
 if(!/^re_[A-Za-z0-9]+$/.test(refund.id)||!/^ch_[A-Za-z0-9]+$/.test(charge.id)||
  refund.charge!==charge.id||refund.status!=='succeeded'||charge.status!=='succeeded'||
  !charge.paid||refund.currency!=='mxn'||charge.currency!=='mxn'||
  !Number.isSafeInteger(refund.amount)||refund.amount<=0||
  !Number.isSafeInteger(charge.amount)||refund.amount>charge.amount)return null;
 return {refundId:refund.id,chargeId:charge.id,amountCents:refund.amount,bankSettled:false as const};
}
