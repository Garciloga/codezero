"use client";
import { useState } from "react";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";
import { Button } from "../../ui";
import s from "../desempeno.module.css";

const ERRORS: Record<string, string> = {
  CHECKOUT_NOT_ENABLED: "La contratación en línea no está habilitada.",
  PACKAGE_NOT_CONFIGURED: "Este paquete aún no tiene precio habilitado.",
  ORDER_ALREADY_PAID: "Este paquete ya fue pagado; los créditos aparecerán en unos momentos.",
  FORBIDDEN: "Solo owner o admin puede contratar.",
  RATE_LIMITED: "Demasiados intentos; espera unos minutos.",
};

export function BuyPackageButton({ organizationId, packageKey, testMode }: { organizationId: string; packageKey: string; testMode: boolean }) {
  const { locale } = useLanguage();
  const t = (v: string) => performanceText(locale, v);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <div>
    <Button variant="secondary" loading={busy} onClick={async () => {
      setBusy(true); setError("");
      try {
        const r = await fetch("/api/perf/credits/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ organizationId, packageKey }) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.url) { window.location.assign(j.url); return; }
        setError(t(ERRORS[j.error] ?? "No se pudo iniciar la compra."));
      } catch { setError(t("No se pudo iniciar la compra.")); }
      setBusy(false);
    }}>{testMode ? t("Contratar (modo prueba)") : t("Contratar")}</Button>
    {error && <p role="alert" className={s.bad}>{error}</p>}
  </div>;
}
