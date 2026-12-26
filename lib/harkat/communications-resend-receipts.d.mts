export declare function parseHarkatResendReceipt(
 svixMessageId:string|null,rawBody:string
):{
 eventId:string;
 providerId:string;
 type:'email.sent'|'email.delivered'|'email.delivery_delayed'|'email.bounced'|'email.complained'|'email.suppressed'|'email.failed';
 occurredAt:string;
 email:string;
 jobId:string|null;
 testId?:string;
 permanentBounce:boolean;
}|null;
