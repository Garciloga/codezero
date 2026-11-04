"use client";
import { useActionState, useState, useTransition } from "react";
import { cancelShift, removeAssignment, toggleActive, type ActionState } from "./actions";
import s from "../asistencia.module.css";

/** Formulario con acción de servidor y mensaje accesible de resultado. */
export function ActionForm({ action, children, submit, organizationId, className }: { action: (s: ActionState, f: FormData) => Promise<ActionState>; children: React.ReactNode; submit: string; organizationId: string; className?: string }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={className ?? s.form}>
      <input type="hidden" name="organizationId" value={organizationId} />
      {children}
      <div className={s.row}><button className={s.btn} disabled={pending}>{pending ? "Guardando…" : submit}</button>
        {state && <span role="status" className={state.ok ? s.ok : s.bad}>{state.message}</span>}</div>
    </form>
  );
}

function useInline() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return { pending, msg, run: (fn: () => Promise<ActionState>) => start(async () => setMsg(await fn())) };
}
export function ToggleActive({ table, organizationId, id, active }: { table: Parameters<typeof toggleActive>[0]; organizationId: string; id: string; active: boolean }) {
  const { pending, msg, run } = useInline();
  return <span className={s.row}><button className={s.btnGhost} disabled={pending} onClick={() => run(() => toggleActive(table, organizationId, id, !active))}>{active ? "Desactivar" : "Activar"}</button>{msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}</span>;
}
export function RemoveAssignment({ organizationId, id }: { organizationId: string; id: string }) {
  const { pending, msg, run } = useInline();
  return <span className={s.row}><button className={s.btnGhost} disabled={pending} onClick={() => window.confirm("¿Quitar esta asignación?") && run(() => removeAssignment(organizationId, id))}>Quitar</button>{msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}</span>;
}
export function CancelShift({ organizationId, id }: { organizationId: string; id: string }) {
  const { pending, msg, run } = useInline();
  return <span className={s.row}><button className={s.btnGhost} disabled={pending} onClick={() => window.confirm("¿Cancelar este turno?") && run(() => cancelShift(organizationId, id))}>Cancelar</button>{msg && !msg.ok && <span role="alert" className={s.bad}>{msg.message}</span>}</span>;
}
/** Selector de nivel + destino para asignar políticas. */
export function LevelTarget({ branches, employees }: { branches: { id: string; name: string }[]; employees: { id: string; name: string }[] }) {
  const [level, setLevel] = useState("ORGANIZATION");
  const targets = level === "BRANCH" ? branches : level === "EMPLOYEE" ? employees : [];
  return <>
    <label className={s.muted}>Nivel<select name="level" className={s.input} value={level} onChange={e => setLevel(e.target.value)}>
      <option value="ORGANIZATION">Toda la empresa</option><option value="BRANCH">Sucursal</option><option value="EMPLOYEE">Empleado</option></select></label>
    {level !== "ORGANIZATION" && <label className={s.muted}>Aplica a<select name="targetId" className={s.input} required>{targets.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
  </>;
}
