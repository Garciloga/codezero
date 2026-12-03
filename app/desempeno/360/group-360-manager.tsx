"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { can360GroupCycleStart } from "../../../lib/commercial-360-cycle-proposal.mjs";
import { claimIncluded360, create360DraftCycle, open360Cycle, save360Roster } from "./actions";
import s from "../desempeno.module.css";

type Cycle = { id: string; name: string; startsOn: string; endsOn: string; state: string };
type Credit = { id: string; label: string; capacity: number; year: number };
const STATE_LABEL: Record<string, string> = { draft: "Borrador", open: "Abierto", closed: "Cerrado" };

export function Group360Manager(props: {
  organizationId: string; minimum: number; cycles: Cycle[]; selectedCycleId: string | null;
  people: { id: string; name: string }[]; initialRoster: string[]; credits: Credit[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [name, setName] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [roster, setRoster] = useState<Set<string>>(new Set(props.initialRoster));
  const [creditId, setCreditId] = useState("");
  const cycle = props.cycles.find(c => c.id === props.selectedCycleId) ?? null;
  const isDraft = cycle?.state === "draft";
  const cycleYear = cycle ? Number(cycle.startsOn.slice(0, 4)) : 0;
  const usableCredits = props.credits.filter(c => c.year === cycleYear);
  const savedCount = props.initialRoster.length;
  const rosterSaved = roster.size === savedCount && props.initialRoster.every(id => roster.has(id));
  const gate = can360GroupCycleStart({ evaluatedWithSeat: savedCount, availableCreditCapacities: usableCredits.map(c => c.capacity) });
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, ok: string) => {
    setError(""); setNotice("");
    start(async () => { const r = await fn(); if (!r.ok) { setError(r.error ?? "Error"); return; } setNotice(ok); router.refresh(); });
  };
  const toggle = (id: string) => setRoster(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const gateText = gate.reason === "360_GROUP_MIN_12" ? `Guarda un grupo de al menos ${props.minimum} personas para poder abrir el ciclo.`
    : gate.reason === "360_GROUP_CREDIT_REQUIRED" ? "No hay un ciclo 360° disponible de este año con capacidad para este grupo."
    : gate.reason ? "Divide el grupo en varios ciclos de hasta 100 personas." : "";

  return <>
    <section className={s.panel} aria-labelledby="new-h">
      <h2 id="new-h">Nuevo ciclo 360° en borrador</h2>
      <p className={s.muted}>Crear un borrador no usa ningún ciclo disponible.</p>
      <form className={s.cycleForm} onSubmit={e => { e.preventDefault(); run(async () => {
        const r = await create360DraftCycle({ organizationId: props.organizationId, name, startsOn, endsOn });
        if (r.ok) router.push(`/desempeno/360?empresa=${encodeURIComponent(props.organizationId)}&ciclo=${encodeURIComponent(r.data.cycleId)}`);
        return r;
      }, "Borrador creado."); }}>
        <label>Nombre del ciclo<input className={s.input} required minLength={2} maxLength={120} value={name} onChange={e => setName(e.target.value)} placeholder="360° equipo comercial 2026" /></label>
        <label>Inicio<input className={s.input} type="date" required value={startsOn} onChange={e => setStartsOn(e.target.value)} /></label>
        <label>Fin<input className={s.input} type="date" required min={startsOn || undefined} value={endsOn} onChange={e => setEndsOn(e.target.value)} /></label>
        <button className={s.btn} type="submit" disabled={pending || !name.trim() || !startsOn || !endsOn}>Crear borrador</button>
      </form>
    </section>

    {props.cycles.length > 0 && <section className={s.panel} aria-labelledby="cycles-h">
      <h2 id="cycles-h">Ciclos 360°</h2>
      <ul className={s.list}>{props.cycles.map(c => <li key={c.id}>
        <a className={s.link} href={`/desempeno/360?empresa=${encodeURIComponent(props.organizationId)}&ciclo=${encodeURIComponent(c.id)}`}
          aria-current={c.id === cycle?.id ? "true" : undefined}>{c.name}</a>{" "}
        <span className={s.muted}>· {c.startsOn} – {c.endsOn} · {STATE_LABEL[c.state] ?? c.state}</span>
      </li>)}</ul>
    </section>}

    {cycle && <section className={s.panel} aria-labelledby="roster-h">
      <h2 id="roster-h">Personas evaluadas en «{cycle.name}»</h2>
      {!isDraft
        ? <p className={s.muted}>El ciclo está {STATE_LABEL[cycle.state]?.toLowerCase()}: el grupo ya no se puede cambiar.</p>
        : <>
          <p className={s.muted}>Seleccionadas: <strong>{roster.size}</strong> · guardadas: <strong>{savedCount}</strong> · mínimo {props.minimum}, máximo 100. Solo aparecen personas con licencia activa de evaluaciones.</p>
          {props.people.length === 0 ? <p className={s.empty}>No hay personas con licencia de evaluaciones.</p>
            : <ul className={s.list}>{props.people.map(p => <li key={p.id}>
                <label><input type="checkbox" checked={roster.has(p.id)} onChange={() => toggle(p.id)} /> {p.name}</label>
              </li>)}</ul>}
          <div className={s.actions}>
            <button className={s.btnGhost} type="button" disabled={pending || roster.size > 100}
              onClick={() => run(() => save360Roster(cycle.id, [...roster]), "Grupo guardado.")}>Guardar grupo</button>
          </div>
          <h3>Abrir ciclo</h3>
          <p className={s.muted}>Usa un ciclo incluido si tu contrato lo contempla o un paquete de grupo contratado.</p>
          {gateText && <p className={s.muted}>{gateText}</p>}
          <div className={s.actions}>
            <label>Paquete contratado<select className={s.input} value={creditId} onChange={e => setCreditId(e.target.value)}>
              <option value="">Elige uno</option>
              {usableCredits.filter(c => c.capacity >= savedCount).map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select></label>
            <button className={s.btn} type="button" disabled={pending || !gate.allowed || !creditId || !rosterSaved}
              onClick={() => run(() => open360Cycle(cycle.id, creditId), "Ciclo abierto. El grupo quedó fijo.")}>Abrir ciclo 360°</button>
          </div>
          <div className={s.actions}>
            <button className={s.btnGhost} type="button" disabled={pending || savedCount < props.minimum || !rosterSaved}
              onClick={() => run(() => claimIncluded360(cycle.id), "Ciclo abierto con un ciclo 360° incluido en tu plan. El grupo quedó fijo.")}>Usar ciclo incluido en mi plan</button>
          </div>
          {!rosterSaved && <p className={s.muted}>Guarda el grupo antes de abrir el ciclo.</p>}
        </>}
    </section>}
    {error && <p role="alert" className={s.err}>{error}</p>}
    {notice && <p role="status" className={s.ok}>{notice}</p>}
  </>;
}
