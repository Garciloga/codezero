"use client";
import LocalizedContent from "../components/localization/client";


import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {monthlyAmount,type BillingCurrency} from '../../lib/billing-currency';
import {PUBLIC_TERMS_VERSION} from '../../lib/legal-document-version';

const labels: Record<string, string> = {
  starter: "Starter · $249 MXN/mes",
  pro: "Pro · $699 MXN/mes",
  enterprise: "Enterprise · $1,299 MXN/mes",
};

export default function CheckoutPage() {
  const [plan, setPlan] = useState("starter");
  const [annual, setAnnual] = useState(false);
  const [currency,setCurrency] = useState<BillingCurrency>('mxn');

  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("plan");
    if (selected && labels[selected]) setPlan(selected);
    setAnnual(new URLSearchParams(window.location.search).get("interval") === "year");
    setCurrency(new URLSearchParams(window.location.search).get('currency') === 'usd' ? 'usd' : 'mxn');
  }, []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [paymentAuthorization, setPaymentAuthorization] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const requestId=useRef<string|null>(null);
  const [discount,setDiscount]=useState<{percentOff:number;subtotalCents:number;discountCents:number;totalCents:number;currency:string}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    requestId.current=null;setDiscount(null);
    if(!['starter','pro'].includes(plan))return ()=>controller.abort();
    const params=new URLSearchParams({plan,currency,interval:annual?'year':'month'});
    void fetch('/api/p0/discount-preview?'+params,{credentials:'same-origin',cache:'no-store',signal:controller.signal})
      .then(async res=>res.ok?res.json():null)
      .then(result=>{
        if(!controller.signal.aborted&&result?.eligible===true&&result.interval===(annual?'year':'month')&&
           Number.isSafeInteger(result.subtotalCents)&&Number.isSafeInteger(result.discountCents)&&
           Number.isSafeInteger(result.totalCents)&&result.currency===currency)
          setDiscount({percentOff:result.percentOff,subtotalCents:result.subtotalCents,discountCents:result.discountCents,totalCents:result.totalCents,currency});
      }).catch(()=>{});
    return ()=>controller.abort();
  },[plan,annual,currency]);

  async function startCheckout() {
    if (!paymentAuthorization) {
      setError("Confirma que eres mayor de 18 años o que cuentas con autorización del adulto responsable y del titular del método de pago.");
      return;
    }

    if (!termsAccepted) {
      setError("Lee y acepta los Términos, las condiciones de cancelación y la renovación automática antes de contratar.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      if(!requestId.current)requestId.current=crypto.randomUUID();
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, paymentAuthorization: true, termsAccepted: true, interval: annual ? "year" : "month", currency, checkoutRequestId:requestId.current }),
      });

      const data = await response.json();

      if (!response.ok || !data.url) {
        if (data.error === "STRIPE_NOT_CONFIGURED") {
          setError("Los pagos todavía no están activados.");
        } else if (data.error === "TERMS_ACCEPTANCE_REQUIRED") {
          setError("Debes aceptar los Términos y la renovación automática para contratar.");
        } else if (data.error === "UNAUTHENTICATED") {
          setError("Inicia sesión antes de contratar un plan.");
        } else if (data.error === "PRICE_NOT_CONFIGURED" && annual) {
          setError("El pago anual no está disponible por ahora. Puedes elegir el pago mensual.");
        } else if(data.error==='DISCOUNT_NOT_AVAILABLE'||data.error==='DISCOUNT_COUPON_MISMATCH') {
          requestId.current=null;
          setError('No fue posible validar tu descuento autorizado. No se generó ningún cobro; vuelve a intentarlo o consulta a soporte.');
        } else if(data.error==='CURRENCY_NOT_AVAILABLE') {
          setError('Los pagos en esta moneda todavía no están disponibles.');
        } else {
          setError("No fue posible iniciar el pago.");
        }
        return;
      }

      window.location.href = data.url;
    } catch {
      setError("No fue posible conectar con el sistema de pagos.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <LocalizedContent><main className="wrap">
      <div className="nav">
        <div>
          <span className="pill">CHECKOUT</span>
          <h1>Contratar Garciloga</h1>
          <p className="muted">Revisa tu selección antes de continuar al pago seguro.</p>
        </div>
        <Link className="btn secondary" href="/pricing">Volver a planes</Link>
      </div>

      <div className="card" style={{ maxWidth: 620 }}>
        <div className="muted">Plan seleccionado</div>
        {annual && plan !== "enterprise"
          ? <><div className="stat">{plan === "pro" ? "Pro" : "Starter"}</div><p><b>Pago anual.</b> Se cobra una vez al año y se renueva cada año hasta que canceles. Verás el importe exacto en Stripe antes de pagar.</p></>
          : <div className="stat">{currency==='usd'&&plan!=='enterprise'?`${plan==='pro'?'Pro':'Starter'} · $${(monthlyAmount(plan==='pro'?'pro':'starter','usd')/100).toFixed(2)} USD/mes`:labels[plan] ?? labels.starter}</div>}
        {!annual && plan !== "enterprise" && <p><b>Renovación automática mensual.</b> Se cobra cada mes hasta que canceles desde Perfil → Administrar suscripción. El importe final y los impuestos se muestran en Stripe antes de pagar.</p>}
        <p>Moneda del cobro: {currency.toUpperCase()}. La renovación conserva la moneda de tu suscripción.</p>

        {discount&&<section className="card" role="status" aria-label="Descuento autorizado">
          <h2>Descuento autorizado por Garciloga: {discount.percentOff}%</h2>
          <p>Precio {annual?'anual':'mensual'}: <strong>{(discount.subtotalCents/100).toLocaleString('es-MX',{style:'currency',currency:currency.toUpperCase()})}</strong></p>
          <p>Descuento de la primera {annual?'anualidad':'mensualidad'}: <strong>−{(discount.discountCents/100).toLocaleString('es-MX',{style:'currency',currency:currency.toUpperCase()})}</strong></p>
          <p>Estimación de primer pago: <strong>{(discount.totalCents/100).toLocaleString('es-MX',{style:'currency',currency:currency.toUpperCase()})}</strong></p>
          <p className="muted">Solo para la primera factura {annual?'anual':'mensual'} de esta cuenta. El importe final se confirma en Stripe. Las renovaciones posteriores se cobran al precio normal.</p>
        </section>}
        <p className="muted">
          La suscripción se gestionará mediante Stripe.
        </p>

        <label style={{display:"flex",gap:10,alignItems:"flex-start",margin:"18px 0",fontSize:14}}>
          <input
            type="checkbox"
            checked={paymentAuthorization}
            onChange={(e) => setPaymentAuthorization(e.target.checked)}
            style={{marginTop:3}}
          />
          <span>
            Confirmo que soy mayor de 18 años o que cuento con autorización del adulto responsable,
            y que tengo autorización para usar el método de pago.
          </span>
        </label>

        <p className="muted" style={{fontSize:13}}>
          Revisa los <Link href="/terms">Términos</Link>, el <Link href="/privacy">Aviso de privacidad</Link> y
          {" "}<Link href="/refunds">Cancelaciones y reembolsos</Link> antes de continuar.
        </p>
        <label style={{display:"flex",gap:10,alignItems:"flex-start",margin:"18px 0",fontSize:14}}>
          <input
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            style={{marginTop:3}}
          />
          <span>
            He leído y acepto los Términos (versión {PUBLIC_TERMS_VERSION}) y las condiciones
            de cancelación. Entiendo que la suscripción se renueva automáticamente
            {annual ? " cada año" : " cada mes"} hasta que la cancele.
          </span>
        </label>

        {error && <p role="alert">{error}</p>}

        <button className="btn" onClick={startCheckout} disabled={loading}>
          {loading ? "Preparando pago..." : "Continuar al pago"}
        </button>
      </div>
    </main></LocalizedContent>
  );
}

