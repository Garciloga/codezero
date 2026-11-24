"use client";
import { useState, useTransition } from "react";
import { toggleRotation, type ActionState } from "./actions";
import s from "../asistencia.module.css";

export function ToggleRotation({ organizationId, id, active }: { organizationId: string; id: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return <span className={s.row}>
    <button type="button" className={s.btnGhost} disabled={pending} onClick={() => (active ? window.confirm("¿Pausar esta rotación? Los turnos ya publicados se conservan.") : true) && start(async () => setMsg(await toggleRotation(organizationId, id, !active)))}>{active ? "Pausar" : "Reactivar"}</button>
    {msg && <span role="status" className={msg.ok ? s.ok : s.bad}>{msg.message}</span>}
  </span>;
}
