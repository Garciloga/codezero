"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import { useState, useTransition } from "react";
import { deleteRotationRequest, toggleRotation, type ActionState } from "./actions";
import s from "../asistencia.module.css";
import { Button } from "../../ui";

export function ToggleRotation({ organizationId, id, active }: { organizationId: string; id: string; active: boolean }) {
  const {t: translated} = useLanguage();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return <LocalizedClient><span className={s.row}>
    <Button variant="secondary" onClick={() => (active ? window.confirm(translated("¿Pausar esta rotación? Los turnos ya publicados se conservan.")) : true) && start(async () => setMsg(await toggleRotation(organizationId, id, !active)))} disabled={pending}>{active ? "Pausar" : "Reactivar"}</Button>
    {msg && <span role="status" className={msg.ok ? s.ok : s.bad}>{msg.message}</span>}
  </span></LocalizedClient>;
}

export function RemoveRotationRequest({ organizationId, id }: { organizationId: string; id: string }) {
  const {t: translated} = useLanguage();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return <LocalizedClient><span className={s.row}>
    <Button variant="secondary" size="sm" disabled={pending} onClick={() => window.confirm(translated("¿Quitar esta solicitud de la rotación?")) && start(async () => setMsg(await deleteRotationRequest(organizationId, id)))}>Quitar</Button>
    {msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}
  </span></LocalizedClient>;
}
