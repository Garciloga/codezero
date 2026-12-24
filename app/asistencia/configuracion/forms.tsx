"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { cancelShift, removeAssignment, toggleActive, type ActionState } from "./actions";
import s from "../asistencia.module.css";
import { Button, Select } from "../../ui";

/** Formulario con acción de servidor y mensaje accesible de resultado. */
export function ActionForm({ action, children, submit, organizationId, className, preserveOnError = false }: { action: (s: ActionState, f: FormData) => Promise<ActionState>; children: React.ReactNode; submit: string; organizationId: string; className?: string; preserveOnError?: boolean }) {
  const [state, run, pending] = useActionState(action, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [, startTransition] = useTransition();
  useEffect(() => { if (preserveOnError && state?.ok) formRef.current?.reset(); }, [state, preserveOnError]);
  return (
    <LocalizedClient><form ref={formRef} action={run} onSubmit={preserveOnError ? event => {
      event.preventDefault();
      if (pending) return;
      const data = new FormData(event.currentTarget);
      startTransition(() => run(data));
    } : undefined} className={className ?? s.form}>
      <input type="hidden" name="organizationId" value={organizationId} />
      {children}
      <div className={s.row}><Button type="submit" loading={pending} loadingText="Guardando…">{submit}</Button>
        {state && <span role="status" className={state.ok ? s.ok : s.bad}>{state.message}</span>}</div>
    </form></LocalizedClient>
  );
}

function useInline() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return { pending, msg, run: (fn: () => Promise<ActionState>) => start(async () => setMsg(await fn())) };
}
export function ToggleActive({ table, organizationId, id, active }: { table: Parameters<typeof toggleActive>[0]; organizationId: string; id: string; active: boolean }) {
  const { pending, msg, run } = useInline();
  return <LocalizedClient><span className={s.row}><Button variant="secondary" size="sm" disabled={pending} onClick={() => run(() => toggleActive(table, organizationId, id, !active))}>{active ? "Desactivar" : "Activar"}</Button>{msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}</span></LocalizedClient>;
}
export function RemoveAssignment({ organizationId, id }: { organizationId: string; id: string }) {
  const {t: translated} = useLanguage();
  const { pending, msg, run } = useInline();
  return <LocalizedClient><span className={s.row}><Button variant="secondary" size="sm" disabled={pending} onClick={() => window.confirm(translated("¿Quitar esta asignación?")) && run(() => removeAssignment(organizationId, id))}>Quitar</Button>{msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}</span></LocalizedClient>;
}
export function CancelShift({ organizationId, id }: { organizationId: string; id: string }) {
  const {t: translated} = useLanguage();
  const { pending, msg, run } = useInline();
  return <LocalizedClient><span className={s.row}><Button variant="secondary" size="sm" disabled={pending} onClick={() => window.confirm(translated("¿Cancelar este turno?")) && run(() => cancelShift(organizationId, id))}>Cancelar</Button>{msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}</span></LocalizedClient>;
}
/** Selector de nivel + destino para asignar políticas. */
export function LevelTarget({ branches, employees }: { branches: { id: string; name: string }[]; employees: { id: string; name: string }[] }) {
  const [level, setLevel] = useState("ORGANIZATION");
  const targets = level === "BRANCH" ? branches : level === "EMPLOYEE" ? employees : [];
  return <LocalizedClient><>
    <Select label="Nivel" name="level" value={level} onChange={setLevel} options={[{ id: "ORGANIZATION", label: "Toda la empresa" }, { id: "BRANCH", label: "Sucursal" }, { id: "EMPLOYEE", label: "Empleado" }]} />
    {level !== "ORGANIZATION" && <Select key={level} label="Aplica a" name="targetId" mark="required" defaultValue={targets[0]?.id} options={targets.map(t => ({ id: t.id, label: t.name }))} />}
  </></LocalizedClient>;
}
