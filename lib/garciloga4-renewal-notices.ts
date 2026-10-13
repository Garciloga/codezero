/**
 * In-app-only renewal notices, compatible with the canonical localization
 * dictionary. No emails or other outbound communications are sent.
 */
export type BillingNoticeKind="payment_retry"|"period_expired"|"renewal_upcoming"|"cancellation_scheduled";
const titles:Record<BillingNoticeKind,string>={
 payment_retry:"Tu pago necesita atención; revisa tu método de pago",
 period_expired:"Tu periodo pagado terminó; tu progreso sigue guardado",
 renewal_upcoming:"Tu próxima renovación está cerca",
 cancellation_scheduled:"Tu suscripción está programada para finalizar"
};
export function billingInAppNotice(
 account:{planName:string|null;subscriptionId:string|null;billingStatus:string|null;paidAccessUntil:string|null;cancelAtPeriodEnd:boolean},
 nowMs:number,translate:(source:string)=>string
):{id:string;kind:BillingNoticeKind;title:string;href:"/profile";at:string}|null{
 if(!Number.isFinite(nowMs)||typeof translate!=="function"||
   !["starter","pro","enterprise"].includes(account.planName??"")||
   !account.subscriptionId||!account.paidAccessUntil)return null;
 const until=Date.parse(account.paidAccessUntil);
 if(!Number.isFinite(until)||new Date(until).toISOString()!==account.paidAccessUntil)return null;
 let kind:BillingNoticeKind|null=null;
 if(nowMs>=until)kind="period_expired";
 else if(["past_due","unpaid"].includes(account.billingStatus??""))kind="payment_retry";
 else if(account.cancelAtPeriodEnd)kind="cancellation_scheduled";
 else if(account.billingStatus==="active"&&until-nowMs<=7*86400000)kind="renewal_upcoming";
 if(!kind)return null;
 return {id:"billing:"+kind+":"+account.paidAccessUntil,
   kind,title:translate(titles[kind]),href:"/profile",at:new Date(nowMs).toISOString()};
}
