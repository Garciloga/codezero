"use client";
import LocalizedContent from "../components/localization/client";


import Link from "next/link";
import { useEffect, useState } from "react";

const labels: Record<string, string> = {
  starter: "Starter · $249 MXN/mes",
  pro: "Pro · $699 MXN/mes",
  enterprise: "Enterprise · $1,299 MXN/mes",
};

type UsdQuotes = Record<"starter" | "pro", Record<"month" | "year", number | null>>;
export default function CheckoutClient({usdQuotes}: {usdQuotes: UsdQuotes}) {
  const [plan, setPlan] = useState("starter");
  const [annual, setAnnual] = useState(false);
  const [currency, setCurrency] = useState<"mxn" | "usd">("mxn");

  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("plan");
    if (selected && labels[selected]) setPlan(selected);
    setAnnual(new URLSearchParams(window.location.search).get("interval") === "year");
  }, []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [paymentAuthorization, setPaymentAuthorization] = useState(false);
  const currentInterval = annual ? "year" : "month";
  const usdCents = (plan === "starter" || plan === "pro") ? usdQuotes[plan][currentInterval] : null;
  const usdAvailable = usdCents !== null && usdCents >= 50;
  useEffect(() => {
    if (!usdAvailable && currency === "usd") {
      setCurrency("mxn");
      setPaymentAuthorization(false);
    }
  }, [currency, usdAvailable]);

  async function startCheckout() {
    if (!paymentAuthorization) {
      setError("Confirma que eres mayor de 18 años o que cuentas con autorización del adulto responsable y del titular del método de pago.");
      return;
    }

    if (currency === "usd" && !usdAvailable) {
      setError("El precio en dólares no está disponible para este plan y periodo.");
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
        } else if (data.error === "USD_CHECKOUT_UNAVAILABLE" || (data.error === "PRICE_NOT_CONFIGURED" && currency === "usd")) {
          setError("Los pagos en USD todavía no están habilitados para este plan.");
        } else if (data.error === "PRICE_NOT_CONFIGURED" && annual) {
          setError("El pago anual no está disponible por ahora. Puedes elegir el pago mensual.");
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
        {currency === "usd" && usdAvailable
          ? <><div className="stat">{new Intl.NumberFormat("en-US", {style:"currency",currency:"USD"}).format(usdCents!/100)} USD</div><p><b>{annual?"Pago anual":"Pago mensual"} en dólares.</b> Precio base del plan antes de impuestos aplicables; revisa el total y la moneda de cobro antes de pagar.</p></>
          : annual && plan !== "enterprise"
            ? <><div className="stat">{plan === "pro" ? "Pro" : "Starter"}</div><p><b>Pago anual.</b> Se cobra una vez al año y se renueva cada año hasta que canceles. Verás el importe exacto en Stripe antes de pagar.</p></>
            : <div className="stat">{labels[plan] ?? labels.starter}</div>}
        {usdAvailable && <label style={{display:"grid",gap:6,margin:"18px 0"}}>
          Moneda del cobro
          <select value={currency} onChange={e=>{setCurrency(e.target.value as "mxn" | "usd");setPaymentAuthorization(false);}} aria-label="Moneda del cobro">
            <option value="mxn">Pesos mexicanos (MXN)</option>
            <option value="usd">Dólares estadounidenses (USD)</option>
          </select>
        </label>}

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

