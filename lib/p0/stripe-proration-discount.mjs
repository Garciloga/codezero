/** Price adjustments for owner-authorized subscription amendments.
 * Never discount old-plan credits, renewal, taxes or unrelated invoice items.
 * The raw Stripe preview is authoritative; client-supplied values are ignored.
 */
const fail=code=>{throw Error(code);};
export function calculateAmendmentCredit(invoice,{currency,percentOff,expectedSubscriptionId}){
 if(!invoice||invoice.currency!==currency||!['mxn'].includes(currency)||
    !Number.isInteger(percentOff)||percentOff<5||percentOff>80||percentOff%5||
    typeof expectedSubscriptionId!=='string'||!expectedSubscriptionId.startsWith('sub_')||
    !Number.isSafeInteger(invoice.amount_due)||invoice.amount_due<=0||
    !Array.isArray(invoice.lines?.data)||invoice.lines.has_more)fail('INVALID_PRORATION_PREVIEW');
 if(invoice.total_tax_amounts?.some(x=>x.amount>0)||invoice.automatic_tax?.enabled)fail('TAXED_PRORATION_REQUIRES_REVIEW');
 const lines=invoice.lines.data;
 if(lines.length<1||lines.some(line=>!Number.isSafeInteger(line.amount)||line.currency!==currency))fail('INVALID_PREVIEW_LINES');
 // Refuse unrelated invoice items; adding a credit to them could over-discount.
 const prorations=lines.filter(line=>line.parent?.subscription_item_details?.proration===true||line.proration===true);
 if(!prorations.length||prorations.length!==lines.length)fail('UNRELATED_INVOICE_ITEMS');
 const net=prorations.reduce((sum,line)=>sum+line.amount,0);
 if(!Number.isSafeInteger(net)||net<=0||net>invoice.amount_due)fail('NO_POSITIVE_INCREMENT');
 const credit=Math.floor((net*percentOff+50)/100);
 if(!Number.isSafeInteger(credit)||credit<1||credit>net)fail('INVALID_CREDIT');
 return Object.freeze({grossCents:net,creditCents:credit,amountDueCents:invoice.amount_due-credit,percentOff,currency});
}
export function amendmentCreditLine({reservationId,creditCents,currency,productId,purpose}){
 if(typeof reservationId!=='string'||!/^[a-f0-9-]{36}$/i.test(reservationId)||
    !Number.isSafeInteger(creditCents)||creditCents<=0||currency!=='mxn'||
    typeof productId!=='string'||!productId.startsWith('prod_')||
    !['add_seats','plan_upgrade'].includes(purpose))fail('INVALID_CREDIT_LINE');
 return Object.freeze({
   price_data:{currency,product:productId,unit_amount:-creditCents},
   quantity:1,
   metadata:{p0_adjustment_reservation_id:reservationId,p0_adjustment_purpose:purpose,p0_adjustment_credit_cents:String(creditCents)}
 });
}
