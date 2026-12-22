"use client";
import { useState, useTransition } from "react";
import { deleteRotationRequest, toggleRotation, type ActionState } from "./actions";
import s from "../asistencia.module.css";
import { Button } from "../../ui";

export function ToggleRotation({ organizationId, id, active }: { organizationId: string; id: string; active: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return <span className={s.row}>
    <Button variant="secondary" onClick={() => (active ? window.confirm("¿Pausar esta rotación? Los turnos ya publicados se conservan.") : true) && start(async () => setMsg(await toggleRotation(organizationId, id, !active)))} disabled={pending}>{active ? "Pausar" : "Reactivar"}</Button>
    {msg && <span role="status" className={msg.ok ? s.ok : s.bad}>{msg.message}</span>}
  </span>;
}

export function RemoveRotationRequest({ organizationId, id }: { organizationId: string; id: string }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return <span className={s.row}>
    <Button variant="secondary" size="sm" disabled={pending} onClick={() => window.confirm("¿Quitar esta solicitud de la rotación?") && start(async () => setMsg(await deleteRotationRequest(organizationId, id)))}>Quitar</Button>
    {msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}
  </span>;
}
