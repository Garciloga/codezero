export const EMAIL_NOTICE_TYPES: readonly string[];
export function isEmailNoticeType(value:unknown):value is string;
export function validNotificationKey(value:unknown):value is string;
export function validNotificationUser(value:unknown):value is string;
export function normalizeEmailNoticeTypes(values:unknown):string[]|null;
export function notificationEmailSandboxEnabled(env?:Record<string,string|undefined>):boolean;
export function approvedEmailRecipient(email:unknown,env?:Record<string,string|undefined>):boolean;
export function notificationEmailTemplate(category:string,locale:string,appOrigin:string):{subject:string;text:string};
