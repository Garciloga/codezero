"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { revokeGuestInvitation } from "./actions";
import s from "../desempeno.module.css";

export function RevokeInvitationButton({ invitationId }: { invitationId: string }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span>
      <button type="button" className={s.btnGhost} disabled={pending} onClick={() => {
        if (pending || !window.confirm(t("¿Revocar la invitación? El enlace dejará de funcionar."))) return;
        start(async () => {
          setError("");
          const r = await revokeGuestInvitation(invitationId);
          if (!r.ok) { setError(t(r.error)); return; }
          router.refresh();
        });
      }}>{pending ? t("Revocando…") : t("Revocar")}</button>
      {error && <span role="alert" className={s.bad}> {error}</span>}
    </span>
  );
}
