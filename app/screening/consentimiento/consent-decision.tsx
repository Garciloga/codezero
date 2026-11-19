"use client";

import { useState, useTransition } from "react";
import { candidateConsentDecision } from "../actions";
import s from "../screening.module.css";

export function ConsentDecision({ token, consentState, linkExpired }: { token: string; consentState: string; linkExpired: boolean }) {
  const [state, setState] = useState(consentState);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const act = (action: "grant" | "decline" | "withdraw", next: string) => { setError("");
    start(async () => { const r = await candidateConsentDecision(token, action); if (!r.ok) { setError(r.error); return; } setState(next); }); };
  return <div>
    {state === "pending" && !linkExpired && <>
      <label><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} /> Leí la finalidad y autorizo la verificación de la información que yo aporte.</label>
      <p><button className={s.btn} type="button" disabled={pending || !confirm} onClick={() => act("grant", "granted")}>Autorizar</button>{" "}
        <button className={s.ghost} type="button" disabled={pending} onClick={() => act("decline", "declined")}>No autorizo</button></p>
    </>}
    {state === "granted" && <>
      <p className={s.ok}>Autorizaste la verificación.</p>
      <button className={s.ghost} type="button" disabled={pending} onClick={() => act("withdraw", "withdrawn")}>Retirar mi consentimiento</button>
    </>}
    {state === "declined" && <p>No autorizaste la verificación. El caso quedó cancelado.</p>}
    {state === "withdrawn" && <p>Retiraste tu consentimiento. El caso quedó cancelado y se borraron los resúmenes de evidencia.</p>}
    {error && <p role="alert" className={s.err}>{error}</p>}
  </div>;
}
