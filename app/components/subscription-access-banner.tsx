import Link from "next/link";
import type {BillingDecision} from "../../lib/garciloga-billing-policy";
import {serverTranslator} from "../../lib/localization/server";

export default async function SubscriptionAccessBanner({decision}:{decision:BillingDecision}){
 if(!decision.blocked)return null;
 const t=await serverTranslator();
 const expiry=decision.reason==="paid_period_ended";
 return <section className="card" role="alert" aria-labelledby="subscription-access-title" style={{marginBottom:18}}>
   <span className="pill">{t("Suscripción")}</span>
   <h2 id="subscription-access-title">{expiry?t("Terminó tu periodo de acceso premium"):t("Necesitamos verificar tu acceso premium")}</h2>
   <p className="muted">{t("Tu cuenta, tus evidencias y tu progreso siguen guardados. El contenido gratuito continúa disponible. Para volver a las actividades premium, revisa tu suscripción o renueva tu plan.")}</p>
   <div className="public-actions" style={{display:"flex",gap:10,flexWrap:"wrap"}}>
     <Link className="btn accent" href="/pricing">{t("Ver planes y renovar")}</Link>
     <form method="post" action="/api/stripe/portal"><button className="btn secondary" type="submit">{t("Administrar pago")}</button></form>
   </div>
 </section>;
}
