/** Pure error/transition rules for sandbox notification delivery. */
const permanentCodes=new Set(['PROVIDER_PERMANENT','PROVIDER_UNCERTAIN','RECIPIENT_DENIED','INVALID_JOB','INVALID_TEMPLATE','INVALID_ORIGIN']);
export function notificationHttpFailureCode(status){
 if(!Number.isInteger(status)||status<100||status>599)return 'PROVIDER_UNCERTAIN';
 if(status===408||status===425||status===429||status>=500)return 'PROVIDER_TEMPORARY';
 return 'PROVIDER_PERMANENT';
}
export function notificationFailureDisposition(code,attempt){
 if(!Number.isInteger(attempt)||attempt<1||attempt>5)return 'dead';
 if(permanentCodes.has(code)||attempt>=5)return 'dead';
 return 'pending';
}
