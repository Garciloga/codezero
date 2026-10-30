export type DiscountQuote=Readonly<{subtotalCents:number;percentOff:number|null;discountCents:number;totalCents:number}>;
export function quoteDiscount(subtotalCents:number,percentOff:number|null|undefined):DiscountQuote;
