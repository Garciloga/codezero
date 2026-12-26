export const CUSTOM_OFFER_FLOW: 'custom-commercial-offer-v1';
export const CUSTOM_OFFER_PRODUCT: 'prod_VZwf4aZhU93GD3';
export type CustomOffer = {
 id:string;ownerId:string;companyName:string;coreModules:string[];extraModules:string[];
 monthlySeatCents:number;seats:number;state:string;expiresAt:string;
};
export type CustomOfferInterval='month'|'year';
export type CustomOfferAmount={currency:'mxn';interval:CustomOfferInterval;quantity:number;unitCents:number;subtotalCents:number;taxBehavior:'exclusive';discountPercent:0};
export type CustomOfferQuote={monthly:CustomOfferAmount;annual:CustomOfferAmount;moduleKeys:string[]};
export type CustomOfferBinding={offerId:string;ownerId:string;organizationId:string;requesterId:string;termsAccepted:boolean;deliveryVerified:boolean;noOtherActiveOrder:boolean;internalOrganization:boolean;certifiedModules:string[]};
export function customOfferAmounts(monthlySeatCents:number,seats:number,interval:CustomOfferInterval):CustomOfferAmount;
export function validateCustomOffer(offer:CustomOffer,catalogKeys:readonly string[]):CustomOfferQuote;
export function assertCustomOfferCheckoutReady(offer:CustomOffer,binding:CustomOfferBinding,catalogKeys:readonly string[],nowMs?:number):CustomOfferQuote;
export function customOfferStripeMetadata(offer:CustomOffer,binding:CustomOfferBinding,interval:CustomOfferInterval,catalogKeys:readonly string[],nowMs?:number):Record<string,string>;
export function verifyCustomOfferPaidInvoice(input:{offer:CustomOffer;order:{offerId:string;organizationId:string;requesterId:string;interval:CustomOfferInterval;state:string;checkoutSessionId:string;priceId:string;subscriptionId:string;customerId:string};subscription:unknown;invoice:unknown;catalogKeys:readonly string[];nowMs?:number}):{offerId:string;organizationId:string;invoiceId:string;subscriptionId:string;customerId:string;quantity:number;moduleKeys:string[];subtotalCents:number;totalCents:number;paidUntil:string};
export function verifyCustomOfferSandboxPaidInvoice(input:Parameters<typeof verifyCustomOfferPaidInvoice>[0],productId:string):ReturnType<typeof verifyCustomOfferPaidInvoice>;
