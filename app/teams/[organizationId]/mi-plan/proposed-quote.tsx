"use client";
import LocalizedContent from "../../../components/localization/client";
import { useId, useMemo, useState } from "react";
import { PROPOSED_PLANS, type ModuleKey } from "../../../../lib/plan-layout-catalog";
import { recommendPlan, type Billing } from "../../../../lib/plan-quote";
import styles from "./mi-plan.module.css";

/**
 * Simulador de planes Garciloga 360° propuestos. Solo cálculo local:
 * no llama a la API, no crea sesiones de pago y no cambia el contrato vigente.
 */
const NEEDS: { key: ModuleKey; label: string }[] = [
  { key: "clockin", label: "Asistencia (Clock In)" },
  { key: "timeoff", label: "Time Off" },
  { key: "evaluations", label: "Evaluaciones" },
  { key: "prisma", label: "Prisma" },
  { key: "academy", label: "Academia" },
  { key: "analytics", label: "Analytics" },
  { key: "talent", label: "Talent" },
];
const mxn = (c: number) => (c / 100).toLocaleString("es-MX", { style: "currency", currency: "MXN" });

export default function ProposedQuote({ initialSeats }: { initialSeats: number }) {
  const ids = useId();
  const [seats, setSeats] = useState(Math.max(5, initialSeats));
  const [billing, setBilling] = useState<Billing>("annual");
  const [needs, setNeeds] = useState<ModuleKey[]>(["clockin", "timeoff"]);
  const best = useMemo(() => recommendPlan(needs, seats, billing), [needs, seats, billing]);
  const plan = best ? PROPOSED_PLANS.find(p => p.key === best.plan)! : null;
  const q = best?.quote ?? null;
  const toggle = (k: ModuleKey) => setNeeds(n => (n.includes(k) ? n.filter(x => x !== k) : [...n, k]));

  return (
    <LocalizedContent><section className="card" aria-labelledby={ids + "t"}>
      <h2 id={ids + "t"}>Simulador de plan recomendado</h2>
      <p className="muted">Simulación con precios aprobados, aún no disponibles para cobro. No modifica tu contrato.</p>
      <div className={styles.summary}>
        <label>
          Seats
          <input type="number" min={1} max={100000} inputMode="numeric" value={seats}
            onChange={e => setSeats(Math.max(1, Math.min(100000, Number(e.target.value) || 1)))} />
        </label>
        <fieldset>
          <legend>Facturación</legend>
          <label><input type="radio" name={ids + "b"} checked={billing === "annual"} onChange={() => setBilling("annual")} /> Anual</label>{" "}
          <label><input type="radio" name={ids + "b"} checked={billing === "monthly"} onChange={() => setBilling("monthly")} /> Mensual flexible</label>
        </fieldset>
      </div>
      <fieldset>
        <legend>¿Qué necesita tu empresa?</legend>
        {NEEDS.map(n => (
          <label key={n.key} style={{ display: "inline-flex", gap: 6, marginInlineEnd: 16 }}>
            <input type="checkbox" checked={needs.includes(n.key)} onChange={() => toggle(n.key)} /> {n.label}
          </label>
        ))}
      </fieldset>
      <div aria-live="polite">
        {plan && q ? (
          <dl>
            <dt>Plan recomendado</dt><dd><strong>{plan.name}</strong></dd>
            <dt>Seats cotizados</dt><dd>{q.billableSeats}</dd>
            <dt>Precio por seat al mes</dt><dd>{mxn(q.unitMonthlyCents)}</dd>
            <dt>Subtotal {billing === "annual" ? "anual" : "mensual"}</dt><dd>{mxn(q.subtotalCents)}</dd>
            <dt>IVA (16 %)</dt><dd>{mxn(q.taxCents)}</dd>
            <dt>Total</dt><dd><strong>{mxn(q.totalCents)}</strong></dd>
            {q.annualSavingsCents > 0 && <><dt>Ahorro anual frente a mensual</dt><dd>{mxn(q.annualSavingsCents)}</dd></>}
          </dl>
        ) : (
          <p role="status">Ningún plan nuevo cubre esa combinación para {seats} seats.</p>
        )}
        {q && <ul>{q.terms.map(t => <li key={t}>{t}</li>)}</ul>}
      </div>
    </section></LocalizedContent>
  );
}
