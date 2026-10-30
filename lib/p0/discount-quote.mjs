/** P0: server-side money preview. Integer cents only; the browser never sends amounts. */
export function quoteDiscount(subtotalCents,percentOff){
 if(!Number.isSafeInteger(subtotalCents)||subtotalCents<0)throw Error('INVALID_SUBTOTAL');
 if(percentOff!=null&&(!Number.isInteger(percentOff)||percentOff<5||percentOff>80||percentOff%5!==0))throw Error('INVALID_PERCENTAGE');
 // Half-up rounding of the discount, matching Stripe percent_off coupons.
 const discountCents=percentOff==null?0:Math.floor((subtotalCents*percentOff+50)/100);
 return Object.freeze({subtotalCents,percentOff:percentOff??null,discountCents,totalCents:subtotalCents-discountCents});
}
