import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { mxMandatoryHolidays } from "../../../lib/time-tracking/policy-form";
import { addDays, COVERAGE_TEMPLATE, generateRotation, patternFor, shiftsPerMember, staggeredOffsets, type RotationPattern, type RotationPlan } from "../../../lib/time-tracking/rotation";
import { ActionForm } from "../configuracion/forms";
import { publishRotation, saveRotationPlan } from "./actions";
import { ToggleRotation } from "./forms";
import s from "../asistencia.module.css";
import r from "./rotations.module.css";
import { buttonClass, Checkbox, DatePicker, Select, TextField, TimeField } from "../../ui";

export const dynamic = "force-dynamic";
const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];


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

  const renderPattern = (i: number) => {
    const p = patterns[i];
    return <div key={i} className={r.pattern} role="group" aria-label={`Patrón ${i + 1}`}>
      <div className={r.patternHeader}><span className={r.number} aria-hidden="true">{i + 1}</span><div><strong>{p?.label || `Patrón ${i + 1}`}</strong><small>{p ? "Patrón configurado" : "Patrón adicional · opcional"}</small></div></div>
      <div className={r.identity}>
        <TextField name={`p${i}code`} label="Código" placeholder="A" compact maxLength={4} defaultValue={p?.code ?? ""} />
        <TextField name={`p${i}label`} label="Nombre del patrón" placeholder="Lun–Vie" compact maxLength={40} defaultValue={p?.label ?? ""} />
      </div>
      <div className={r.week} role="group" aria-label={`Días del patrón ${i + 1}`}>
        <span className={r.weekLabel}>Días de trabajo</span>
        <div className={r.weekGrid}>{[1,2,3,4,5,6,0].map(d => <Checkbox className={r.day} key={d} name={`p${i}days`} value={String(d)} defaultSelected={p?.weekdays.includes(d)}>{DOW[d]}</Checkbox>)}</div>
        <small className={r.dayHint}>Selecciona los días en los que se trabajará.</small>
      </div>
      <div className={r.schedule}>
        <TimeField name={`p${i}start`} label="Entrada" defaultValue={p?.start ?? "09:00"} />
        <TimeField name={`p${i}end`} label="Salida" defaultValue={p?.end ?? "18:00"} />
        <TextField name={`p${i}break`} label="Comida (min)" inputMode="numeric" compact defaultValue={String(p?.breakMinutes ?? 60)} />
      </div>
    </div>;
  };

  return (
    <main className={`${s.page} ${r.page}`}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · {ctx.organizationName}</p>
        <h1>Turnos rotativos</h1>
        <p className={s.lead}>Define patrones (por ejemplo Lun–Vie, Mar–Sáb y Dom–Jue) y quién arranca en cada uno. Cada semana o cada mes todos avanzan al siguiente patrón, así los fines de semana se reparten parejo. Los días de descanso obligatorio no generan turno.</p>
        <nav aria-label="Secciones" className={s.row} style={{ marginTop: 12 }}>
          <Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/configuracion?empresa=${org}#turnos`}>← Turnos programados</Link>
          <Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/equipo?empresa=${org}`}>Equipo</Link>
        </nav>
      </section>

      <section className={s.panel} aria-labelledby="rot-list">
        <h2 id="rot-list">Rotaciones de la empresa</h2>
        <div className={s.row}>
          {(plans ?? []).map(p => <Link key={p.id} className={buttonClass({ variant: current?.id === p.id ? "primary" : "secondary", size: "sm" })} href={`?empresa=${org}&plan=${p.id}`} aria-current={current?.id === p.id ? "page" : undefined}>{p.name}{p.active ? "" : " · pausada"}</Link>)}
          <Link className={buttonClass({ variant: planParam === "nueva" || !current ? "primary" : "secondary", size: "sm" })} href={`?empresa=${org}&plan=nueva`}>+ Nueva rotación</Link>
        </div>
        {!plans?.length && <p className={s.muted}>Aún no hay rotaciones. Empieza con la plantilla de cobertura de abajo y ajústala.</p>}
      </section>

      <section className={s.panel} aria-labelledby="rot-form">
        <h2 id="rot-form">{current ? `Editar «${current.name}»` : "Nueva rotación"}</h2>
        {current && <p className={s.row}><ToggleRotation organizationId={org} id={current.id} active={current.active} />{current.published_through && <span className={s.muted}>Publicada hasta el {current.published_through}.</span>}</p>}
        <div className={r.steps} aria-label="Pasos para configurar una rotación">
          <div className={r.step}><b>1</b><span><strong>Datos generales</strong><small>Frecuencia y cobertura</small></span></div>
          <div className={r.step}><b>2</b><span><strong>Patrones de trabajo</strong><small>Días y horarios</small></span></div>
          <div className={r.step}><b>3</b><span><strong>Personas</strong><small>Asignación inicial</small></span></div>
        </div>
        <ActionForm key={current?.id ?? "new"} action={saveRotationPlan} organizationId={org} submit={current ? "Guardar cambios" : "Crear rotación"}>
          {current && <input type="hidden" name="planId" value={current.id} />}
          <div className={s.grid2}>
            <TextField label="Nombre" name="name" isRequired maxLength={80} defaultValue={current?.name ?? "Cobertura MX"} />
            <DatePicker label="Arranca el" name="anchorDate" mark="required" defaultValue={current?.anchor_date ?? today} />
            <Select label="Avanzan de patrón cada" name="rotateEvery" defaultValue={current?.rotate_every ?? "MONTH"} options={[{ id: "MONTH", label: "Mes" }, { id: "WEEK", label: "Semana" }]} />
            <TextField label="Mínimo de personas en turno por día" name="minCoverage" inputMode="numeric" hint="De 0 a 50." defaultValue={String(current?.min_coverage ?? 1)} />
            <Select label="Sucursal" name="branchId" mark="optional" defaultValue={current?.branch_id ?? ""} options={[{ id: "", label: "Sin sucursal" }, ...(branches ?? []).map(b => ({ id: b.id, label: b.name }))]} />
            <TextField label="Puesto" name="role" mark="optional" maxLength={60} defaultValue={current?.role ?? ""} />
          </div>
          <Checkbox name="critical" value="on" defaultSelected={current?.is_critical ?? false}>Puesto crítico (si alguien no llega, se ofrece su turno automáticamente)</Checkbox>

          <fieldset className={r.group}><legend>2 · Patrones de trabajo</legend>
            <p className={r.intro}>Cada patrón combina días, horario y descanso. Deja el código vacío si no deseas usar un patrón.</p>
            {Array.from({length: Math.min(7, Math.max(1, patterns.length))}, (_, i) => renderPattern(i))}
            {patterns.length < 7 && <details className={r.optional}><summary>Configurar patrones adicionales (hasta 7)</summary>
              {Array.from({length: 7 - Math.max(1,patterns.length)}, (_, i) => renderPattern(i + Math.max(1,patterns.length)))}
            </details>}
          </fieldset>

          <fieldset className={r.group}><legend>3 · Personas y patrón inicial</legend>
            <p className={r.intro}>Selecciona quién participa y desde qué patrón inicia cada persona.</p>
            {!activeEmployees.length && <p className={s.muted}>Primero da de alta a los empleados en Configuración › Empleados.</p>}
            <div className={s.tableWrap}><table className={s.table}><thead><tr><th>En la rotación</th><th>Arranca en</th></tr></thead><tbody>
              {activeEmployees.map((e, i) => <tr key={e.id}>
                <td><Checkbox name="member" value={e.id} defaultSelected={current ? memberOffset.has(e.id) : false}>{e.display_name}</Checkbox></td>
                <td><Select name={`offset_${e.id}`} label={`Patrón inicial de ${e.display_name}`} labelHidden defaultValue={String(memberOffset.get(e.id) ?? defaultOffsets[i] ?? 0)} options={patterns.map((p, k) => ({ id: String(k), label: `${p.code} · ${p.label}` }))} /></td>
              </tr>)}
            </tbody></table></div>
          </fieldset>
        </ActionForm>
      </section>

      {plan && current && <>
        <section className={s.panel} aria-labelledby="rot-prev">
          <h2 id="rot-prev">Vista previa · {MONTHS[mm - 1]} {my}</h2>
          <nav className={s.row} aria-label="Mes"><Link className={buttonClass({ variant: "secondary", size: "sm" })} href={q({ mes: prevMonth })}>‹ Mes anterior</Link><Link className={buttonClass({ variant: "secondary", size: "sm" })} href={q({ mes: nextMonth })}>Mes siguiente ›</Link></nav>
          {short.length > 0
            ? <p role="alert" className={s.bad}>Por debajo del mínimo de {plan.minCoverage}: {short.map(d => d.date.slice(8)).join(", ")} de {MONTHS[mm - 1]}.</p>
            : preview.days.length > 0 && <p className={s.ok}>Todos los días operativos cumplen el mínimo de {plan.minCoverage}.</p>}
          <div role="grid" aria-label="Calendario de cobertura" className={r.calendar}>
            {DOW.map(d => <span key={d} className={s.muted} role="columnheader" style={{ textAlign: "center" }}>{d}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
            {Array.from({ length: Number(last.slice(8)) }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, "0")}`, day = preview.days.find(x => x.date === date);
              const label = !day ? "fuera de la rotación" : day.closed ? `cerrado · ${day.holiday}` : `${day.onDuty.length} en turno: ${day.onDuty.map(id => empName.get(id)).join(", ") || "nadie"}`;
              return <div key={date} role="gridcell" title={label} aria-label={`${i + 1}: ${label}`} className={r.calendarDay} data-closed={day?.closed || undefined} data-short={day?.belowMinimum || undefined} data-outside={!day || undefined}>
                <strong>{i + 1}</strong>
                <div className={r.calendarNames}>{day?.closed ? "Cerrado" : day ? day.onDuty.map(id => (empName.get(id) ?? "—").split(" ")[0]).join(" · ") : ""}</div>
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
              <DatePicker label="Desde" name="from" mark="required" defaultValue={publishFrom} />
              <DatePicker label="Hasta" name="to" mark="required" defaultValue={addDays(publishFrom, 27)} />
            </div>
          </ActionForm> : <p className={s.muted}>La rotación está pausada; reactívala para publicar.</p>}
        </section>
      </>}
    </main>
  );
}
