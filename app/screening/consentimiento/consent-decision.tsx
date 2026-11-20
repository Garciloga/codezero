"use client";

import { useState, useTransition } from "react";
import { candidateConsentDecision } from "../actions";
import type { ConsentDecisionCopy } from "../../../lib/external-pages-i18n";
import s from "../screening.module.css";

export function ConsentDecision({ token, consentState, linkExpired, copy }: { token: string; consentState: string; linkExpired: boolean; copy: ConsentDecisionCopy }) {
  const [state, setState] = useState(consentState);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const act = (action: "grant" | "decline" | "withdraw", next: string) => { setError(false);
    start(async () => { const r = await candidateConsentDecision(token, action); if (!r.ok) { setError(true); return; } setState(next); }); };
  return <div>
    {state === "pending" && !linkExpired && <>
      <label><input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} /> {copy.confirm}</label>
      <p><button className={s.btn} type="button" disabled={pending || !confirm} onClick={() => act("grant", "granted")}>{copy.grant}</button>{" "}
        <button className={s.ghost} type="button" disabled={pending} onClick={() => act("decline", "declined")}>{copy.decline}</button></p>
    </>}
    {state === "granted" && <>
      <p className={s.ok}>{copy.granted}</p>
      <button className={s.ghost} type="button" disabled={pending} onClick={() => act("withdraw", "withdrawn")}>{copy.withdraw}</button>
    </>}
    {state === "declined" && <p>{copy.declined}</p>}
    {state === "withdrawn" && <p>{copy.withdrawn}</p>}
    {error && <p role="alert" className={s.err}>{copy.error}</p>}
  </div>;
}
