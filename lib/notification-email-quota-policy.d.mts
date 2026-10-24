export type QuotaDisposition={action:'send'}|{action:'skip'}|{action:'suppress';errorCode:'DAILY_LIMIT'|'ELIGIBILITY_CHANGED'}|{action:'retry'};
export function notificationQuotaDisposition(result:unknown):QuotaDisposition;
