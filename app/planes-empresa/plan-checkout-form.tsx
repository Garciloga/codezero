"use client";
import { useRef, useState, useTransition } from "react";
import { useLanguage } from "../components/localization/provider";
import { peopleText } from "../../lib/people-intelligence/i18n";
import { startPlanTestCheckout } from "./actions";
import s from "../desempeno/desempeno.module.css";
import { TextField } from "../ui";

export function PlanCheckoutForm({ organizationId, plan, minSeats, current }: { organizationId: string; plan: string; minSeats: number; current: boolean }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  // One request key per form instance: a double click reuses the same idempotent order/session.
  const requestKey = useRef<string>(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : "");
  return (
    <form className={s.cycleForm} onSubmit={e => {
      e.preventDefault(); if (pending) return;
      const seats = Number(new FormData(e.currentTarget).get("seats"));
      start(async () => {
        setError("");
        const r = await startPlanTestCheckout({ organizationId, plan, seats, requestKey: requestKey.current });
        if (!r.ok) { setError(t(r.error)); return; }
        window.location.assign(r.url);
      });
    }}>
      <TextField label={t("Licencias")} className={s.label} name="seats" defaultValue={String(minSeats ?? "")} isRequired inputMode="numeric" />
      <div className={s.actions}><button type="submit" className={current ? s.btnGhost : s.btn} disabled={pending}>{pending ? t("Abriendo Stripe…") : current ? t("Ampliar licencias (prueba)") : t("Contratar en modo prueba")}</button></div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </form>
  );
}
