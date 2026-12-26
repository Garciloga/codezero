export type NotificationReceiptStatus='delivered'|'bounced'|'complained';
export type NotificationReceipt={eventId:string;providerId:string;status:NotificationReceiptStatus};
export function parseNotificationReceipt(input:unknown):NotificationReceipt|null;
export function canAdvanceNotificationReceipt(current:string,next:string):boolean;
export function verifyNotificationReceiptSignature(args:{
 rawBody:string;timestamp:string;signature:string;secret:string;now?:number;
}):boolean;
