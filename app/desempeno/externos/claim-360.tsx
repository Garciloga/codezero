"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { claimIncluded360Cycle, type ClaimResult } from "./actions";
import s from "../desempeno.module.css";

export function Claim360Cycle({ cycleId, claimed }: { cycleId: string; claimed: boolean }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [result, setResult] = useState<ClaimResult | null>(null);
  if (claimed) return <p className={s.ok}>{t("Este ciclo usa un ciclo 360° incluido en tu plan: no genera cobro.")}</p>;
  const money = (c: number) => new Intl.NumberFormat(locale === "en" ? "en-US" : locale === "pt" ? "pt-BR" : locale === "fr" ? "fr-FR" : "es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(c / 100);
  return (
    <form className={s.cycleForm} onSubmit={e => {
      e.preventDefault(); if (pending) return;
      start(async () => {
        setError(""); setResult(null);
        const r = await claimIncluded360Cycle(cycleId);
        if (!r.ok) { setError(t(r.error)); return; }
        setResult(r.data); if (r.data.included) router.refresh();
      });
    }}>
      <p className={s.muted}>{t("El número de personas evaluadas se calcula con las personas activas que tienen licencia de evaluaciones.")}</p>
      <div className={s.actions}><button type="submit" className={s.btn} disabled={pending}>{pending ? t("Verificando…") : t("Usar ciclo incluido en mi plan")}</button></div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {result && result.included && (
        <p className={s.ok} role="status">{result.source === "purchased_credit" ? t("Se usó un paquete 360° comprado: no genera cobro adicional.") : t("Este ciclo usa un ciclo 360° incluido en tu plan: no genera cobro.")}{result.evaluated ? ` · ${result.evaluated} ${t("personas evaluadas")}` : ""}</p>
      )}
      {result && !result.included && (
        <div className={s.callout} role="status">
          <p>{t(result.reason)}{result.evaluated ? ` · ${result.evaluated} ${t("personas evaluadas")}` : ""}</p>
          {result.quote && <p>{t("Paquete de grupo sugerido")}: <strong>{result.quote.packageName}</strong> · {money(result.quote.priceCents)} MXN {t("por ciclo, más IVA. No se cobra nada desde aquí.")}</p>}
        </div>
      )}
    </form>
  );
}
