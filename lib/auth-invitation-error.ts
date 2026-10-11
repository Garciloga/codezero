/** Classifies Supabase Auth send errors without returning provider internals or recipient data. */
export function isEmailDeliveryRateLimited(error:{status?:number;code?:string;message?:string}|null|undefined):boolean {
 if(!error)return false;
 return error.status===429||error.code==='over_email_send_rate_limit'||/email rate limit exceeded|email send rate limit|too many emails/i.test(error.message??'');
}
