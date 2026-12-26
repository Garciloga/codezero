/** Pure normalization of a quota reservation result from PostgreSQL. */
export function notificationQuotaDisposition(result){
 switch(result){
  case 'reserved':return {action:'send'};
  case 'stale_claim':return {action:'skip'};
  case 'quota_exhausted':return {action:'suppress',errorCode:'DAILY_LIMIT'};
  case 'ineligible':return {action:'suppress',errorCode:'ELIGIBILITY_CHANGED'};
  default:return {action:'retry'};
 }
}
