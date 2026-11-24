import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { mxMandatoryHolidays } from "../../../lib/time-tracking/policy-form";
import { addDays, COVERAGE_TEMPLATE, generateRotation, patternFor, shiftsPerMember, staggeredOffsets, type RotationPattern, type RotationPlan } from "../../../lib/time-tracking/rotation";
import { ActionForm } from "../configuracion/forms";
import { publishRotation, saveRotationPlan } from "./actions";
import { ToggleRotation } from "./forms";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";
const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className={s.muted} style={{ display: "grid", gap: 4 }}>{label}{children}</label>; }

export default async function RotacionesPage({ searchParams }: { searchParams: Promise<{ empresa?: string; plan?: string; mes?: string }> }) {
  const { empresa, plan: planParam, mes } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx || !ctx.isManager || !ctx.canEditTimeTracking) notFound();
  const { supabase, organizationId: org, timeZone: tz } = ctx;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

  const [{ data: plans }, { data: employees }, { data: branches }, { data: cals }] = await Promise.all([
    supabase.from("tt_rotation_plans").select("id,name,anchor_date,rotate_every,patterns,min_coverage,role,branch_id,is_critical,active,published_through").eq("organization_id", org).order("name"),
    supabase.from("tt_employees").select("id,display_name,active").eq("organization_id", org).order("display_name"),
    supabase.from("tt_branches").select("id,name").eq("organization_id", org).order("name"),
    supabase.from("tt_holiday_calendars").select("tt_holidays(holiday_date,name,is_mandatory_rest)").eq("organization_id", org),
  ]);
  const current = planParam === "nueva" ? null : (plans ?? []).find(p => p.id === planParam) ?? (plans ?? [])[0] ?? null;
  const { data: members } = current
    ? await supabase.from("tt_rotation_members").select("employee_id,start_offset,position").eq("organization_id", org).eq("plan_id", current.id).order("position")
    : { data: [] as { employee_id: string; start_offset: number; position: number }[] };
  const empName = new Map((employees ?? []).map(e => [e.id, e.display_name as string]));
  const activeEmployees = (employees ?? []).filter(e => e.active);

  const patterns: RotationPattern[] = (current?.patterns as RotationPattern[] | undefined) ?? COVERAGE_TEMPLATE;
  const memberOffset = new Map((members ?? []).map(m => [m.employee_id, m.start_offset]));
  const defaultOffsets = staggeredOffsets(activeEmployees.length, patterns.length);
  const plan: RotationPlan | null = current ? {
    anchorDate: current.anchor_date, rotateEvery: current.rotate_every, patterns, minCoverage: current.min_coverage,
    members: (members ?? []).map(m => ({ employeeId: m.employee_id, name: empName.get(m.employee_id) ?? "—", offset: m.start_offset })),
  } : null;

  // Vista previa de un mes.
  const month = /^\d{4}-\d{2}$/.test(mes ?? "") ? mes! : (current && current.anchor_date > today ? current.anchor_date : today).slice(0, 7);
  const first = `${month}-01`, [my, mm] = month.split("-").map(Number);
  const last = addDays(mm === 12 ? `${my + 1}-01-01` : `${my}-${String(mm + 1).padStart(2, "0")}-01`, -1);
  const closed = new Map<string, string>();
  const orgHolidays = (cals ?? []).flatMap(c => (c.tt_holidays ?? []) as { holiday_date: string; name: string; is_mandatory_rest: boolean }[]);
  if (orgHolidays.length) for (const h of orgHolidays) { if (h.is_mandatory_rest) closed.set(h.holiday_date, h.name); }
  else for (const h of mxMandatoryHolidays(my)) closed.set(h.date, h.name);
  const preview = plan ? generateRotation(plan, first, last, closed) : { shifts: [], days: [] };
  const totals = plan ? shiftsPerMember(plan, preview.shifts) : [];
  const short = preview.days.filter(d => d.belowMinimum);
  const prevMonth = addDays(first, -1).slice(0, 7), nextMonth = addDays(last, 1).slice(0, 7);
  const lead = new Date(`${first}T12:00:00Z`).getUTCDay();
  const q = (extra: Record<string, string>) => `?${new URLSearchParams({ empresa: org, ...(current ? { plan: current.id } : {}), ...extra })}`;
  const publishFrom = current && current.anchor_date > today ? current.anchor_date : today;

  return (
    <main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · {ctx.organizationName}</p>
        <h1>Turnos rotativos</h1>
        <p className={s.lead}>Define patrones (por ejemplo Lun–Vie, Mar–Sáb y Dom–Jue) y quién arranca en cada uno. Cada semana o cada mes todos avanzan al siguiente patrón, así los fines de semana se reparten parejo. Los días de descanso obligatorio no generan turno.</p>
        <nav aria-label="Secciones" className={s.row} style={{ marginTop: 12 }}>
          <Link className={s.btnGhost} href={`/asistencia/configuracion?empresa=${org}#turnos`}>← Turnos programados</Link>
          <Link className={s.btnGhost} href={`/asistencia/equipo?empresa=${org}`}>Equipo</Link>
        </nav>
      </section>

      <section className={s.panel} aria-labelledby="rot-list">
        <h2 id="rot-list">Rotaciones de la empresa</h2>
        <div className={s.row}>
          {(plans ?? []).map(p => <Link key={p.id} className={current?.id === p.id ? s.btn : s.btnGhost} href={`?empresa=${org}&plan=${p.id}`} aria-current={current?.id === p.id ? "page" : undefined}>{p.name}{p.active ? "" : " · pausada"}</Link>)}
          <Link className={planParam === "nueva" || !current ? s.btn : s.btnGhost} href={`?empresa=${org}&plan=nueva`}>+ Nueva rotación</Link>
        </div>
        {!plans?.length && <p className={s.muted}>Aún no hay rotaciones. Empieza con la plantilla de cobertura de abajo y ajústala.</p>}
      </section>

      <section className={s.panel} aria-labelledby="rot-form">
        <h2 id="rot-form">{current ? `Editar «${current.name}»` : "Nueva rotación"}</h2>
        {current && <p className={s.row}><ToggleRotation organizationId={org} id={current.id} active={current.active} />{current.published_through && <span className={s.muted}>Publicada hasta el {current.published_through}.</span>}</p>}
        <ActionForm action={saveRotationPlan} organizationId={org} submit={current ? "Guardar cambios" : "Crear rotación"}>
          {current && <input type="hidden" name="planId" value={current.id} />}
          <div className={s.grid2}>
            <Field label="Nombre"><input name="name" className={s.input} required maxLength={80} defaultValue={current?.name ?? "Cobertura MX"} /></Field>
            <Field label="Arranca el"><input name="anchorDate" type="date" className={s.input} required defaultValue={current?.anchor_date ?? today} /></Field>
            <Field label="Avanzan de patrón cada"><select name="rotateEvery" className={s.input} defaultValue={current?.rotate_every ?? "MONTH"}><option value="MONTH">Mes</option><option value="WEEK">Semana</option></select></Field>
            <Field label="Mínimo de personas en turno por día"><input name="minCoverage" type="number" min={0} max={50} className={s.input} defaultValue={current?.min_coverage ?? 1} /></Field>
            <Field label="Sucursal"><select name="branchId" className={s.input} defaultValue={current?.branch_id ?? ""}><option value="">—</option>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Puesto"><input name="role" className={s.input} maxLength={60} defaultValue={current?.role ?? ""} /></Field>
          </div>
          <label><input type="checkbox" name="critical" defaultChecked={current?.is_critical ?? false} /> Puesto crítico (si alguien no llega, se ofrece su turno automáticamente)</label>

          <fieldset className={s.form}><legend>Patrones (deja el código vacío para no usar una fila)</legend>
            {Array.from({ length: 7 }, (_, i) => { const p = patterns[i]; return (
              <div key={i} className={s.row} role="group" aria-label={`Patrón ${i + 1}`}>
                <input name={`p${i}code`} aria-label="Código" placeholder="Código" className={s.input} style={{ width: 80 }} maxLength={4} defaultValue={p?.code ?? ""} />
                <input name={`p${i}label`} aria-label="Nombre del patrón" placeholder="Nombre" className={s.input} style={{ width: 130 }} maxLength={40} defaultValue={p?.label ?? ""} />
                {[1, 2, 3, 4, 5, 6, 0].map(d => <label key={d}><input type="checkbox" name={`p${i}days`} value={d} defaultChecked={p?.weekdays.includes(d)} /> {DOW[d]}</label>)}
                <input name={`p${i}start`} type="time" aria-label="Entrada" className={s.input} defaultValue={p?.start ?? "09:00"} />
                <input name={`p${i}end`} type="time" aria-label="Salida" className={s.input} defaultValue={p?.end ?? "18:00"} />
                <input name={`p${i}break`} type="number" min={0} max={240} aria-label="Comida (min)" title="Comida (min)" className={s.input} style={{ width: 80 }} defaultValue={p?.breakMinutes ?? 60} />
              </div>); })}
          </fieldset>

          <fieldset className={s.form}><legend>Quién rota y en qué patrón arranca</legend>
            {!activeEmployees.length && <p className={s.muted}>Primero da de alta a los empleados en Configuración › Empleados.</p>}
            <div className={s.tableWrap}><table className={s.table}><thead><tr><th>En la rotación</th><th>Arranca en</th></tr></thead><tbody>
              {activeEmployees.map((e, i) => <tr key={e.id}>
                <td><label><input type="checkbox" name="member" value={e.id} defaultChecked={current ? memberOffset.has(e.id) : false} /> {e.display_name}</label></td>
                <td><select name={`offset_${e.id}`} className={s.input} aria-label={`Patrón inicial de ${e.display_name}`} defaultValue={String(memberOffset.get(e.id) ?? defaultOffsets[i] ?? 0)}>{patterns.map((p, k) => <option key={p.code} value={k}>{p.code} · {p.label}</option>)}</select></td>
              </tr>)}
            </tbody></table></div>
          </fieldset>
        </ActionForm>
      </section>

      {plan && current && <>
        <section className={s.panel} aria-labelledby="rot-prev">
          <h2 id="rot-prev">Vista previa · {MONTHS[mm - 1]} {my}</h2>
          <nav className={s.row} aria-label="Mes"><Link className={s.btnGhost} href={q({ mes: prevMonth })}>‹ Mes anterior</Link><Link className={s.btnGhost} href={q({ mes: nextMonth })}>Mes siguiente ›</Link></nav>
          {short.length > 0
            ? <p role="alert" className={s.bad}>Por debajo del mínimo de {plan.minCoverage}: {short.map(d => d.date.slice(8)).join(", ")} de {MONTHS[mm - 1]}.</p>
            : preview.days.length > 0 && <p className={s.ok}>Todos los días operativos cumplen el mínimo de {plan.minCoverage}.</p>}
          <div role="grid" aria-label="Calendario de cobertura" style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 4, marginTop: 12 }}>
            {DOW.map(d => <span key={d} className={s.muted} role="columnheader" style={{ textAlign: "center" }}>{d}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
            {Array.from({ length: Number(last.slice(8)) }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, "0")}`, day = preview.days.find(x => x.date === date);
              const label = !day ? "fuera de la rotación" : day.closed ? `cerrado · ${day.holiday}` : `${day.onDuty.length} en turno: ${day.onDuty.map(id => empName.get(id)).join(", ") || "nadie"}`;
              return <div key={date} role="gridcell" title={label} aria-label={`${i + 1}: ${label}`} style={{ border: `1px solid ${day?.belowMinimum ? "var(--bad)" : "var(--line)"}`, borderRadius: 8, padding: 4, minHeight: 56, opacity: day ? 1 : .4, background: day?.closed ? "var(--soft)" : undefined }}>
                <strong>{i + 1}</strong>
                <div className={s.muted} style={{ fontSize: ".72rem", lineHeight: 1.25 }}>{day?.closed ? "Cerrado" : day ? day.onDuty.map(id => (empName.get(id) ?? "—").split(" ")[0]).join(" · ") : ""}</div>
              </div>; })}
          </div>
          <div className={s.tableWrap} style={{ marginTop: 16 }}><table className={s.table}><thead><tr><th>Persona</th><th>Patrón este mes</th><th>Turnos</th></tr></thead><tbody>
            {totals.map(t => { const m = plan.members.find(x => x.employeeId === t.employeeId)!; const p = patternFor(plan, m, first >= plan.anchorDate ? first : plan.anchorDate);
              return <tr key={t.employeeId}><td>{t.name}</td><td>{p.code} · {p.label} · {p.start}–{p.end}</td><td>{t.shifts}</td></tr>; })}
          </tbody></table></div>
        </section>

        <section className={s.panel} aria-labelledby="rot-pub">
          <h2 id="rot-pub">Publicar turnos</h2>
          <p className={s.muted}>Crea los turnos en la jornada de cada persona (máximo 92 días por vez). Si vuelves a publicar un rango, se reemplazan solo los turnos aún programados de esta rotación. Coberturas e intercambios se piden desde los turnos abiertos y la revisión de cambios de turno.</p>
          {current.active ? <ActionForm action={publishRotation} organizationId={org} submit="Publicar turnos">
            <input type="hidden" name="planId" value={current.id} /><input type="hidden" name="timezone" value={tz} />
            <div className={s.grid2}>
              <Field label="Desde"><input name="from" type="date" className={s.input} required min={today} defaultValue={publishFrom} /></Field>
              <Field label="Hasta"><input name="to" type="date" className={s.input} required min={today} defaultValue={addDays(publishFrom, 27)} /></Field>
            </div>
          </ActionForm> : <p className={s.muted}>La rotación está pausada; reactívala para publicar.</p>}
        </section>
      </>}
    </main>
  );
}
