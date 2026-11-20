"use client";
import { useState, useTransition } from "react";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { candidateConsent } from "./actions";
import s from "../../desempeno/desempeno.module.css";

/** consentState null = expired link: only withdrawal is offered. */
export function ConsentActions({ token, consentState }: { token: string; consentState: string | null }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const [state, setState] = useState(consentState);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = (action: "grant" | "decline" | "withdraw", next: string, confirmText: string) => {
    if (pending || !window.confirm(t(confirmText))) return;
    start(async () => {
      setError(""); setMessage("");
      const r = await candidateConsent(token, action);
      if (!r.ok) { setError(t(r.error)); return; }
      setState(next);
      setMessage(next === "granted" ? t("Gracias. Registramos tu autorización.") : next === "declined" ? t("Registramos que no autorizas la verificación. El proceso se canceló.") : t("Retiraste tu consentimiento. La empresa ya no puede continuar la verificación."));
    });
  };
  return (
    <div>
      {message && <p role="status" className={s.ok}>{message}</p>}
      {error && <p role="alert" className={s.bad}>{error}</p>}
      <div className={s.actions}>
        {state === "pending" && <>
          <button type="button" className={s.btn} disabled={pending} onClick={() => run("grant", "granted", "¿Autorizas la verificación descrita?")}>{t("Autorizo")}</button>
          <button type="button" className={s.btnGhost} disabled={pending} onClick={() => run("decline", "declined", "¿Confirmas que no autorizas la verificación?")}>{t("No autorizo")}</button>
        </>}
        {(state === "granted" || state === null) &&
          <button type="button" className={s.btnGhost} disabled={pending} onClick={() => run("withdraw", "withdrawn", "¿Retirar tu consentimiento? La empresa ya no podrá continuar la verificación.")}>{t("Retirar mi consentimiento")}</button>}
        {(state === "declined" || state === "withdrawn") && !message && <p className={s.muted}>{t("Este proceso ya no está activo.")}</p>}
      </div>
    </div>
  );
}
