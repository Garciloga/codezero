"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "../asistencia.module.css";

export type PolicyRow = { scope: string; department_id: string | null; employee_id: string | null; mode: string; authorized_branch_ids: string[]; updated_at?: string };
type Opt = { id: string; name: string };
const SCOPE: Record<string, string> = { ORGANIZATION: "Toda la empresa", DEPARTMENT: "Departamento", EMPLOYEE: "Persona" };
const MODE: Record<string, string> = { REQUIRED: "Presencia GPS + QR obligatoria", NOT_REQUIRED: "Sin comprobación de presencia" };
const ERR: Record<string, string> = {
  BRANCHES_REQUIRED: "Elige al menos un centro autorizado.",
  BRANCH_PRESENCE_NOT_CONFIGURED: "Algún centro elegido no tiene Presence Shield activo. Actívalo primero en Configuración.",
  INVALID_BRANCH: "Algún centro no existe o está inactivo.",
  INVALID_TARGET: "Elige el departamento o la persona.",
  TOO_MANY_BRANCHES: "Máximo 50 centros por política.",
  NOT_FOUND: "No hay política que quitar en ese nivel.",
  FORBIDDEN: "Solo el responsable o un administrador puede cambiar políticas.",
};

export function MultisitePolicyEditor({ organizationId, branches, departments, employees, policies, history }: {
  organizationId: string; branches: (Opt & { presenceEnabled: boolean })[]; departments: Opt[]; employees: Opt[];
  policies: PolicyRow[]; history: (PolicyRow & { id: number; action: string; previous_mode: string | null; previous_branch_ids: string[] | null; changed_at: string })[];
}) {
  const router = useRouter();
  const [scope, setScope] = useState("ORGANIZATION");
  const [target, setTarget] = useState("");
  const [mode, setMode] = useState("REQUIRED");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const branchName = new Map(branches.map(b => [b.id, b.name]));
  const deptName = new Map(departments.map(d => [d.id, d.name]));
  const empName = new Map(employees.map(e => [e.id, e.name]));
  const who = (p: { scope: string; department_id: string | null; employee_id: string | null }) =>
    p.scope === "ORGANIZATION" ? "Toda la empresa" : p.scope === "DEPARTMENT" ? `Departamento ${deptName.get(p.department_id ?? "") ?? "—"}` : `Persona ${empName.get(p.employee_id ?? "") ?? "(inactiva)"}`;
  const sites = (ids: string[] | null) => (ids ?? []).map(id => branchName.get(id) ?? "centro inactivo").join(", ") || "—";

  async function send(action: "set" | "clear") {
    if (scope !== "ORGANIZATION" && !target) { setMsg({ ok: false, text: ERR.INVALID_TARGET }); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/v1/presence/policies", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId, action, scope, targetId: scope === "ORGANIZATION" ? null : target, mode, branchIds: mode === "REQUIRED" ? [...picked] : [] }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg({ ok: false, text: ERR[d.error] ?? "No se pudo guardar. Intenta de nuevo." }); return; }
      setMsg({ ok: true, text: action === "set" ? "Política guardada. Aplica desde la siguiente entrada." : "Política quitada; ese nivel vuelve a heredar." });
      router.refresh();
    } catch { setMsg({ ok: false, text: "Sin conexión. Intenta de nuevo." }); }
    finally { setBusy(false); }
  }
  const load = (p: PolicyRow) => { setScope(p.scope); setTarget(p.department_id ?? p.employee_id ?? ""); setMode(p.mode); setPicked(new Set(p.authorized_branch_ids)); };

  return <>
    {msg && <p role="status" className={msg.ok ? s.ok : s.bad}>{msg.text}</p>}
    <section className={s.panel} aria-labelledby="politicas-vigentes">
      <h2 id="politicas-vigentes">Políticas vigentes</h2>
      {policies.length === 0 ? <p className={s.empty}>Sin políticas: cada persona usa la sucursal base de su ficha.</p> :
        <ul className={s.list}>{policies.map(p => <li key={`${p.scope}:${p.department_id ?? p.employee_id ?? ""}`}>
          <span><strong>{who(p)}</strong> · {MODE[p.mode]}{p.mode === "REQUIRED" ? ` · centros: ${sites(p.authorized_branch_ids)}` : ""}</span>
          <button className={s.btnGhost} type="button" onClick={() => load(p)}>Editar</button>
        </li>)}</ul>}
    </section>

    <section className={s.panel} aria-labelledby="definir-politica">
      <h2 id="definir-politica">Definir política</h2>
      <div className={s.form}>
        <label>Nivel <select value={scope} onChange={e => { setScope(e.target.value); setTarget(""); }}>{Object.entries(SCOPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {scope === "DEPARTMENT" && <label>Departamento <select value={target} onChange={e => setTarget(e.target.value)}><option value="">Elige…</option>{departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        {scope === "EMPLOYEE" && <label>Persona <select value={target} onChange={e => setTarget(e.target.value)}><option value="">Elige…</option>{employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>}
        <fieldset><legend>Comprobación</legend>
          {Object.entries(MODE).map(([k, v]) => <label key={k}><input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} /> {v}</label>)}
        </fieldset>
        {mode === "REQUIRED" && <fieldset><legend>Centros autorizados</legend>
          {branches.length === 0 && <p className={s.muted}>No hay sucursales activas.</p>}
          {branches.map(b => <label key={b.id} style={{ display: "block" }}>
            <input type="checkbox" checked={picked.has(b.id)} disabled={!b.presenceEnabled}
              onChange={() => setPicked(prev => { const n = new Set(prev); if (n.has(b.id)) n.delete(b.id); else n.add(b.id); return n; })} />{" "}
            {b.name}{b.presenceEnabled ? "" : " · sin Presence Shield activo"}
          </label>)}
        </fieldset>}
        <div className={s.row}>
          <button className={s.btn} type="button" disabled={busy} onClick={() => void send("set")}>Guardar política</button>
          <button className={s.btnGhost} type="button" disabled={busy} onClick={() => void send("clear")}>Quitar política de este nivel</button>
        </div>
      </div>
    </section>

    <section className={s.panel} aria-labelledby="historial-politicas">
      <h2 id="historial-politicas">Historial de cambios</h2>
      <p className={s.muted}>Los cambios quedan registrados con su valor anterior y no se pueden editar ni borrar.</p>
      {history.length === 0 ? <p className={s.empty}>Sin cambios registrados.</p> :
        <ul className={s.list}>{history.map(h => <li key={h.id}>
          <span>{who(h)} · {h.action === "SET" ? `${MODE[h.mode] ?? h.mode}${h.mode === "REQUIRED" ? ` (${sites(h.authorized_branch_ids)})` : ""}` : "Política quitada"}{h.previous_mode ? ` · antes: ${MODE[h.previous_mode] ?? h.previous_mode}${h.previous_mode === "REQUIRED" ? ` (${sites(h.previous_branch_ids)})` : ""}` : ""}</span>
          <span className={s.muted}>{new Date(h.changed_at).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" })}</span>
        </li>)}</ul>}
    </section>
  </>;
}
