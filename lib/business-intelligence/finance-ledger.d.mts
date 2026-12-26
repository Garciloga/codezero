export type BIFinancePayment={stripe_invoice_id:string;organization_id:string;amount_cents:number;currency:string;paid_at:string};
export declare function seatInvoicePayment(invoice:unknown,order:{organization_id:string|null}|null):BIFinancePayment|null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export declare function recordSeatInvoicePayment(admin:any,invoice:unknown,subscriptionId:string,customerId:string):Promise<boolean>;
