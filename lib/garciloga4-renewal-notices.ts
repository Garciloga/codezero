/**
 * In-app only: one stable reminder per paid period and state.
 * No outbound email/SMS, personal data or customer IDs in event keys.
 */
export type BillingNoticeLocale="es"|"en"|"pt"|"fr";
export type BillingNoticeKind="payment_retry"|"period_expired"|"renewal_upcoming"|"cancellation_scheduled";
const titles:Record<BillingNoticeKind,Record<BillingNoticeLocale,string>>={
 payment_retry:{
  es:"Tu pago necesita atención; revisa tu método de pago",
  en:"Your payment needs attention; review your payment method",
  pt:"Seu pagamento precisa de atenção; revise a forma de pagamento",
  fr:"Votre paiement nécessite une vérification du moyen de paiement"
 },
 period_expired:{
  es:"Tu periodo pagado terminó; tu progreso sigue guardado",
  en:"Your paid period ended; your progress is saved",
  pt:"Seu período pago terminou; seu progresso está salvo",
  fr:"Votre période payée est terminée ; votre progression est conservée"
 },
 renewal_upcoming:{
  es:"Tu próxima renovación está cerca",
  en:"Your next renewal is coming up",
  pt:"Sua próxima renovação está chegando",
  fr:"Votre prochain renouvellement approche"
 },
 cancellation_scheduled:{
  es:"Tu suscripción está programada para finalizar",
  en:"Your subscription is scheduled to end",
  pt:"Sua assinatura está programada para terminar",
  fr:"La fin de votre abonnement est programmée"
 }
};
export function billingInAppNotice(
 account:{planName:string|null;subscriptionId:string|null;billingStatus:string|null;paidAccessUntil:string|null;cancelAtPeriodEnd:boolean},
 nowMs:number,locale:BillingNoticeLocale
):{id:string;kind:BillingNoticeKind;title:string;href:"/profile";at:string}|null{
 if(!Number.isFinite(nowMs)||!["es","en","pt","fr"].includes(locale)||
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
   kind,title:titles[kind][locale],href:"/profile",at:new Date(nowMs).toISOString()};
}
