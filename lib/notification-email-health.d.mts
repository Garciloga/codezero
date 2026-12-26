export type NotificationEmailHealthJob={
 status:string;attempts:number;scheduled_for?:string|null;next_attempt_at?:string|null;locked_at?:string|null
};
export type NotificationEmailHealthStatus='unknown'|'delivered'|'bounced'|'complained'|'simulated'|'suppressed'|'dead'|'cancelled'|'awaiting-receipt'|'lease-expired'|'processing'|'scheduled'|'waiting-retry'|'overdue'|'ready';
export function diagnoseNotificationEmailJob(job:NotificationEmailHealthJob|null|undefined,now?:number):NotificationEmailHealthStatus;
export function summarizeNotificationEmailHealth(jobs:readonly NotificationEmailHealthJob[]|null|undefined,now?:number):{overdue:number;leaseExpired:number;unknown:number};
