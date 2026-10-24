"use client";
import LocalizedContent from "../components/localization/client";


import Link from "next/link";
import { useEffect, useState } from "react";
import {monthlyAmount,type BillingCurrency} from '../../lib/billing-currency';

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

  async function startCheckout() {
    if (!paymentAuthorization) {
      setError("Confirma que eres mayor de 18 años o que cuentas con autorización del adulto responsable y del titular del método de pago.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, paymentAuthorization: true, interval: annual ? "year" : "month", currency }),
      });

      const data = await response.json();

      if (!response.ok || !data.url) {
        if (data.error === "STRIPE_NOT_CONFIGURED") {
          setError("Los pagos todavía no están activados.");
        } else if (data.error === "UNAUTHENTICATED") {
          setError("Inicia sesión antes de contratar un plan.");
        } else if (data.error === "PRICE_NOT_CONFIGURED" && annual) {
          setError("El pago anual no está disponible por ahora. Puedes elegir el pago mensual.");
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
        <p>Moneda del cobro: {currency.toUpperCase()}. La renovación conserva la moneda de tu suscripción.</p>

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
          Al continuar aceptas los <Link href="/terms">Términos</Link> y la política de
          {" "}<Link href="/refunds">cancelaciones y reembolsos</Link>.
        </p>

        {error && <p role="alert">{error}</p>}

        <button className="btn" onClick={startCheckout} disabled={loading}>
          {loading ? "Preparando pago..." : "Continuar al pago"}
        </button>
      </div>
    </main></LocalizedContent>
  );
}

