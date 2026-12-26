export type EmailFailureCode='PROVIDER_PERMANENT'|'PROVIDER_TEMPORARY'|'PROVIDER_UNCERTAIN'|'RECIPIENT_DENIED'|'INVALID_JOB'|'INVALID_TEMPLATE'|'INVALID_ORIGIN'|string;
export function notificationHttpFailureCode(status:unknown):'PROVIDER_TEMPORARY'|'PROVIDER_PERMANENT'|'PROVIDER_UNCERTAIN';
export function notificationFailureDisposition(code:EmailFailureCode,attempt:number):'pending'|'dead';
