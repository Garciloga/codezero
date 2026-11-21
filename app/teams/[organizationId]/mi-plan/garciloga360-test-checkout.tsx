"use client";
import LocalizedContent from "../../../components/localization/client";
import { useId, useState, useTransition } from "react";
import { PROPOSED_PLANS, type ProposedPlanKey } from "../../../../lib/plan-layout-catalog";
import type { Billing } from "../../../../lib/plan-quote";
import { startGarciloga360TestCheckout } from "./garciloga360-actions";

const ERRORS: Record<string, string> = {
  SEATS_BELOW_MINIMUM: "El mínimo es de 5 seats de pago.",
  ALREADY_ACTIVE: "Tu empresa ya tiene ese plan activo en modo prueba.",
  USE_PLAN_CHANGE_FLOW: "Ya existe una suscripción de prueba: cambia de plan o de seats desde su gestión, no con una compra nueva.",
  TEST_PRICE_MISSING_OR_AMBIGUOUS: "Faltan los precios de prueba en Stripe. Pide a soporte que los configure.",
  FORBIDDEN: "Solo el propietario o un administrador puede iniciar la compra.",
};

/** Compra en Stripe TEST MODE: no cobra dinero real ni activa módulos. */
export default function Garciloga360TestCheckout({ organizationId, initialSeats }: { organizationId: string; initialSeats: number }) {
  const ids = useId();
  const plans = PROPOSED_PLANS.filter(p => p.audience === "company" && p.monthlyCents > 0);
  const [plan, setPlan] = useState<ProposedPlanKey>(plans[0].key);
  const [billing, setBilling] = useState<Billing>("annual");
  const [seats, setSeats] = useState(Math.max(5, initialSeats));
  const [error, setError] = useState("");
  const [requestKey] = useState(() => crypto.randomUUID());
  const [pending, start] = useTransition();
  return (
    <LocalizedContent><section className="card" aria-labelledby={ids + "t"}>
      <h2 id={ids + "t"}>Probar la compra (modo prueba)</h2>
      <p className="muted">Usa Stripe en modo prueba: no se cobra dinero real y no se activan módulos.</p>
      <form onSubmit={e => { e.preventDefault(); setError(""); start(async () => {
        const r = await startGarciloga360TestCheckout({ organizationId, plan, billing, seats, requestKey });
        if (r.ok) window.location.assign(r.url); else setError(ERRORS[r.error] ?? "No se pudo iniciar la compra de prueba.");
      }); }}>
        <label>Plan <select value={plan} onChange={e => setPlan(e.target.value as ProposedPlanKey)}>{plans.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}</select></label>{" "}
        <label>Facturación <select value={billing} onChange={e => setBilling(e.target.value as Billing)}><option value="annual">Anual</option><option value="monthly">Mensual flexible</option></select></label>{" "}
        <label>Seats <input type="number" min={5} max={100000} value={seats} onChange={e => setSeats(Math.max(1, Number(e.target.value) || 1))} /></label>{" "}
        <button className="btn" type="submit" disabled={pending}>{pending ? "Abriendo Stripe…" : "Ir a pagar en modo prueba"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </section></LocalizedContent>
  );
}
