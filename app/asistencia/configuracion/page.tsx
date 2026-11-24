import Link from "next/link";
import {createAdminSupabase} from "../../../lib/admin";
import {OvertimeApprovalSettings} from "./overtime-approval-settings";
import {PresenceShieldSettings} from "./presence-settings";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { upcomingMxLimitChange } from "../../../lib/time-tracking/mx-compliance";
import { resolvePolicy } from "../../../lib/time-tracking/policy";
import { formDefaults, POLICY_COLUMNS } from "../../../lib/time-tracking/policy-form";
import type { PolicyPatch } from "../../../lib/time-tracking/types";
import { addHoliday, assignPolicy, saveBranch, saveCalendar, saveEmployee, saveGeofence, savePolicy, saveProject, saveSettings, saveShift } from "./actions";
import { ActionForm, CancelShift, LevelTarget, RemoveAssignment, ToggleActive } from "./forms";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";
const LEVEL: Record<string, string> = { ORGANIZATION: "Empresa", BRANCH: "Sucursal", DEPARTMENT: "Departamento", UNION: "Sindicato", EMPLOYEE: "Empleado" };
const PRESET: Record<string, string> = { MX_LFT: "México · LFT", US_FLSA: "EE. UU. · FLSA", EU_WTD: "Unión Europea · WTD" };
const WEEK = [["1", "Lun"], ["2", "Mar"], ["3", "Mié"], ["4", "Jue"], ["5", "Vie"], ["6", "Sáb"], ["0", "Dom"]];

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className={s.muted} style={{ display: "grid", gap: 4 }}>{label}{children}</label>; }
function Check({ name, label, on }: { name: string; label: string; on?: boolean }) { return <label><input type="checkbox" name={name} defaultChecked={on} /> {label}</label>; }

export default async function ConfiguracionPage({ searchParams }: { searchParams: Promise<{ empresa?: string; politica?: string }> }) {
  const { empresa, politica } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx || !ctx.isManager || !ctx.canEditTimeTracking) notFound();
  const limitNotice = upcomingMxLimitChange(new Intl.DateTimeFormat("en-CA",{timeZone:ctx.timeZone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
  const { supabase, organizationId: org, isAdmin } = ctx;
  const {data:approvalSettings}=isAdmin
    ?await createAdminSupabase().from("tt_approval_settings")
      .select("overtime_stages,leave_stages,weekly_overtime_limit_minutes,warning_percent")
      .eq("organization_id",org).maybeSingle()
    :{data:null};
  const {data:presencePolicies}=isAdmin
    ?await createAdminSupabase().from("tt_presence_settings")
     .select("branch_id,enabled,radius_meters,alerts_enabled").eq("organization_id",org)
    :{data:[] as {branch_id:string;enabled:boolean;radius_meters:number;alerts_enabled:boolean}[]};
  const [{ data: settings }, { data: branches }, { data: projects }, { data: employees }, { data: members }, { data: fences }, { data: calendars }, { data: policies }, { data: assignments }, { data: shifts }] = await Promise.all([
    supabase.from("tt_organization_settings").select("*").eq("organization_id", org).maybeSingle(),
    supabase.from("tt_branches").select("id,code,name,timezone,currency,active").eq("organization_id", org).order("name"),
    supabase.from("tt_projects").select("id,code,name,is_billable_default,active").eq("organization_id", org).order("name"),
    supabase.from("tt_employees").select("id,employee_number,display_name,user_id,branch_id,pay_type,hourly_rate_cents,active").eq("organization_id", org).order("display_name"),
    isAdmin ? supabase.from("organization_memberships").select("user_id,display_name,role").eq("organization_id", org).eq("active", true).order("display_name") : Promise.resolve({ data: [] as { user_id: string; display_name: string; role: string }[] }),
    supabase.from("tt_geofences").select("id,name,branch_id,kind,center_lat,center_lng,radius_meters,wifi_bssids,active").eq("organization_id", org).order("name"),
    supabase.from("tt_holiday_calendars").select("id,name,region_code,tt_holidays(holiday_date,name)").eq("organization_id", org).order("name"),
    supabase.from("tt_attendance_policies").select("*").eq("organization_id", org).order("name"),
    supabase.from("tt_policy_assignments").select("id,policy_id,level,branch_id,employee_id,effective_from,priority").eq("organization_id", org).order("level"),
    supabase.from("tt_shifts_scheduled").select("id,employee_id,start_utc,end_utc,role,is_critical,status").eq("organization_id", org).gte("end_utc", new Date().toISOString()).neq("status", "CANCELLED").order("start_utc").limit(60),
  ]);
  const tz = settings?.default_timezone ?? "America/Mexico_City";
  const branchName = new Map((branches ?? []).map(b => [b.id, b.name]));
  const empName = new Map((employees ?? []).map(e => [e.id, e.display_name]));
  const linked = new Set((employees ?? []).map(e => e.user_id).filter(Boolean));
  const editing = (policies ?? []).find(p => p.id === politica) ?? null;
  const patchOf = (p: Record<string, unknown>): PolicyPatch => Object.fromEntries(Object.entries(POLICY_COLUMNS).map(([g, c]) => [g, p[c]]).filter(([, v]) => v && Object.keys(v as object).length));
  const d = formDefaults(resolvePolicy(editing ? [{ level: "ORGANIZATION", base: editing.base_preset ?? "MX_LFT", patch: patchOf(editing) }] : [], (editing?.base_preset as "MX_LFT") ?? "MX_LFT").policy);
  const fmt = (iso: string) => new Date(iso).toLocaleString("es-MX", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const nav = isAdmin ? [["ajustes", "Empresa"], ["sucursales", "Sucursales"], ["proyectos", "Proyectos"], ["empleados", "Empleados"], ["geocercas", "Geocercas"], ["presence-shield", "Presence Shield"], ["festivos", "Festivos"], ["politicas", "Políticas"], ["aprobaciones", "Aprobaciones y alertas"], ["turnos", "Turnos"]] : [["turnos", "Turnos"]];

  return (
    <main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · {ctx.organizationName}</p>
        <h1>Configura tu jornada</h1>
        {limitNotice && <p className={s.lead} role="status"><strong>Acción requerida:</strong> {limitNotice.message}</p>}
        <p className={s.lead}>{isAdmin ? "Configura horarios, descansos y horas extra por pasos. Los controles técnicos están separados para no complicar las reglas diarias." : "Como supervisor puedes programar turnos. El resto lo configura un administrador."}</p>
        <nav aria-label="Secciones" className={s.row} style={{ marginTop: 12 }}>
          <Link className={s.btnGhost} href={`/ajustes?empresa=${encodeURIComponent(org)}#asistencia`}>← Ajustes</Link>
          <Link className={s.btnGhost} href={`/asistencia/equipo?empresa=${org}`}>Equipo</Link>
          {isAdmin && <Link className={s.btnGhost} href={`/asistencia/cumplimiento?empresa=${org}`}>Cumplimiento laboral MX</Link>}
          </nav>
      </section>
      <nav aria-label="Secciones de configuración" className={s.sectionTabs}>{nav.map(([id, l]) => <a key={id} href={`#${id}`}>{l}</a>)}</nav>

      {isAdmin && <PresenceShieldSettings organizationId={org}
        branches={(branches??[]).filter(b=>b.active).map(b=>({
          id:b.id,name:b.name,
          hasFence:(fences??[]).some(f=>f.branch_id===b.id&&f.active&&f.kind==="CIRCLE")
        }))} initial={presencePolicies??[]}/>}
      {isAdmin && <>
        <section id="ajustes" className={s.panel}><h2>Empresa</h2>
          <ActionForm action={saveSettings} organizationId={org} submit="Guardar ajustes" className={`${s.form} ${s.grid2}`}>
            <Field label="Zona horaria (IANA)"><input name="timezone" className={s.input} defaultValue={tz} required /></Field>
            <Field label="Moneda"><input name="currency" className={s.input} defaultValue={settings?.currency ?? "MXN"} maxLength={3} required /></Field>
            <Field label="La semana inicia"><select name="weekStartsOn" className={s.input} defaultValue={String(settings?.week_starts_on ?? 1)}>{WEEK.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Frecuencia de nómina"><select name="payrollFrequency" className={s.input} defaultValue={settings?.payroll_frequency ?? "BIWEEKLY"}><option value="WEEKLY">Semanal</option><option value="BIWEEKLY">Catorcenal</option><option value="SEMIMONTHLY">Quincenal</option><option value="MONTHLY">Mensual</option></select></Field>
            <Field label="Minutos sin entrada para abrir cobertura (puestos críticos)"><input name="criticalNoShow" type="number" min={1} max={240} className={s.input} defaultValue={settings?.critical_no_show_minutes ?? 15} /></Field>
          </ActionForm>
        </section>

        <div className={s.grid2}>
          <section id="sucursales" className={s.panel}><h2>Sucursales</h2>
            <ul className={s.list}>{(branches ?? []).map(b => <li key={b.id}><span><span className={s.name}>{b.name}</span> <span className={s.muted}>{b.code} · {b.timezone}</span></span><ToggleActive table="tt_branches" organizationId={org} id={b.id} active={b.active} /></li>)}
              {!branches?.length && <li className={s.muted}>Sin sucursales.</li>}</ul>
            <ActionForm action={saveBranch} organizationId={org} submit="Agregar sucursal">
              <div className={s.grid2}><Field label="Código"><input name="code" className={s.input} required maxLength={32} /></Field><Field label="Nombre"><input name="name" className={s.input} required /></Field>
                <Field label="Zona horaria"><input name="timezone" className={s.input} defaultValue={tz} required /></Field><Field label="Moneda"><input name="currency" className={s.input} defaultValue={settings?.currency ?? "MXN"} required /></Field>
                <Field label="Región (p. ej. MX-CMX)"><input name="region" className={s.input} /></Field><Field label="Dirección"><input name="address" className={s.input} maxLength={300} /></Field></div>
            </ActionForm>
          </section>
          <section id="proyectos" className={s.panel}><h2>Proyectos</h2>
            <ul className={s.list}>{(projects ?? []).map(p => <li key={p.id}><span><span className={s.name}>{p.name}</span> <span className={s.muted}>{p.code}{p.is_billable_default ? " · facturable" : ""}</span></span><ToggleActive table="tt_projects" organizationId={org} id={p.id} active={p.active} /></li>)}
              {!projects?.length && <li className={s.muted}>Sin proyectos.</li>}</ul>
            <ActionForm action={saveProject} organizationId={org} submit="Agregar proyecto">
              <div className={s.grid2}><Field label="Código"><input name="code" className={s.input} required /></Field><Field label="Nombre"><input name="name" className={s.input} required /></Field>
                <Field label="Sucursal"><select name="branchId" className={s.input}><option value="">Todas</option>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
                <Field label="Tarifa por hora (opcional)"><input name="rate" type="number" min={0} step="0.01" className={s.input} /></Field></div>
              <Check name="billable" label="Facturable por defecto" />
            </ActionForm>
          </section>
        </div>

        <section id="empleados" className={s.panel}><h2>Empleados ({employees?.length ?? 0})</h2>
          <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Empleado</th><th>Sucursal</th><th>Pago</th><th>Cuenta</th><th></th></tr></thead><tbody>
            {(employees ?? []).map(e => <tr key={e.id}><td>{e.display_name}<br /><span className={s.muted}>{e.employee_number}</span></td><td>{e.branch_id ? branchName.get(e.branch_id) : "—"}</td>
              <td>{e.pay_type === "SALARIED" ? "Salario" : "Por hora"}{e.hourly_rate_cents != null ? ` · $${(e.hourly_rate_cents / 100).toFixed(2)}/h` : ""}</td><td>{e.user_id ? "Vinculada" : "Solo kiosco"}</td>
              <td><ToggleActive table="tt_employees" organizationId={org} id={e.id} active={e.active} /></td></tr>)}
            {!employees?.length && <tr><td colSpan={5} className={s.muted}>Aún no hay empleados.</td></tr>}</tbody></table></div>
          <ActionForm action={saveEmployee} organizationId={org} submit="Dar de alta">
            <div className={s.grid2}>
              <Field label="Persona de la empresa (para que registre desde su cuenta)"><select name="userId" className={s.input}><option value="">Sin cuenta (solo kiosco)</option>{(members ?? []).filter(m => !linked.has(m.user_id)).map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></Field>
              <Field label="Nombre a mostrar"><input name="displayName" className={s.input} required maxLength={120} /></Field>
              <Field label="Número de empleado"><input name="employeeNumber" className={s.input} required maxLength={40} /></Field>
              <Field label="Sucursal"><select name="branchId" className={s.input}><option value="">Sin sucursal</option>{(branches ?? []).filter(b => b.active).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
              <Field label="Tipo de pago"><select name="payType" className={s.input}><option value="HOURLY">Por hora</option><option value="SALARIED">Salario</option></select></Field>
              <Field label="Tarifa por hora"><input name="hourlyRate" type="number" min={0} step="0.01" className={s.input} /></Field>
              <Field label="Tiempo extra se va a"><select name="overtimeDestination" className={s.input}><option value="PAY">Pago</option><option value="COMP_BANK">Banco de horas</option></select></Field>
              <Field label="Puestos que puede cubrir (separados por coma)"><input name="roles" className={s.input} placeholder="cajero, almacén" /></Field>
              <Field label="Fecha de ingreso"><input name="hiredOn" type="date" className={s.input} /></Field>
              <Field label="Zona horaria propia (opcional)"><input name="timezone" className={s.input} placeholder="Usa la de su sucursal" /></Field>
            </div>
          </ActionForm>
        </section>

        <div className={s.grid2}>
          <section id="geocercas" className={s.panel}><h2>Geocercas</h2>
            <ul className={s.list}>{(fences ?? []).map(g => <li key={g.id}><span><span className={s.name}>{g.name}</span> <span className={s.muted}>{g.branch_id ? branchName.get(g.branch_id) : ""} · {g.radius_meters} m{g.wifi_bssids?.length ? ` · ${g.wifi_bssids.length} Wi-Fi` : ""}</span></span><ToggleActive table="tt_geofences" organizationId={org} id={g.id} active={g.active} /></li>)}
              {!fences?.length && <li className={s.muted}>Sin geocercas: no se valida ubicación.</li>}</ul>
            <ActionForm action={saveGeofence} organizationId={org} submit="Agregar geocerca">
              <div className={s.grid2}><Field label="Sucursal"><select name="branchId" className={s.input} required>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field><Field label="Nombre"><input name="name" className={s.input} required /></Field>
                <Field label="Latitud"><input name="lat" className={s.input} inputMode="decimal" required placeholder="19.4326" /></Field><Field label="Longitud"><input name="lng" className={s.input} inputMode="decimal" required placeholder="-99.1332" /></Field>
                <Field label="Radio (metros)"><input name="radius" type="number" min={10} max={50000} defaultValue={150} className={s.input} /></Field></div>
              <Field label="Wi-Fi autorizadas (BSSID, opcional)"><input name="bssids" className={s.input} placeholder="AA:BB:CC:DD:EE:FF" /></Field>
              <Field label="Rangos de IP pública (opcional)"><input name="cidrs" className={s.input} placeholder="201.141.0.0/16" /></Field>
              <p className={s.muted}>Tip: en Google Maps, clic derecho sobre la sucursal copia latitud y longitud.</p>
            </ActionForm>
          </section>
          <section id="festivos" className={s.panel}><h2>Calendarios de festivos</h2>
            {(calendars ?? []).map(c => <details key={c.id} style={{ marginBottom: 10 }}><summary className={s.name}>{c.name} · {c.region_code} ({(c.tt_holidays ?? []).length})</summary>
              <ul className={s.list}>{((c.tt_holidays ?? []) as { holiday_date: string; name: string }[]).sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)).map(h => <li key={h.holiday_date}><span>{h.holiday_date}</span><span className={s.muted}>{h.name}</span></li>)}</ul>
              <ActionForm action={addHoliday} organizationId={org} submit="Agregar festivo" className={s.row}><input type="hidden" name="calendarId" value={c.id} /><input type="date" name="date" className={s.input} required /><input name="name" className={s.input} placeholder="Nombre" required /><Check name="mandatory" label="Descanso obligatorio" on /></ActionForm>
            </details>)}
            <ActionForm action={saveCalendar} organizationId={org} submit="Crear calendario">
              <div className={s.grid2}><Field label="Nombre"><input name="name" className={s.input} defaultValue="México" required /></Field><Field label="Región"><input name="region" className={s.input} defaultValue="MX" required /></Field></div>
              <Check name="loadLft" label="Cargar los descansos obligatorios de la LFT (art. 74) de este año y el siguiente" on />
            </ActionForm>
          </section>
        </div>

        <section id="politicas" className={s.panel}>
          <div className={s.policySimpleHeading}>
            <div><p className={s.eyebrow}>REGLAS DE TIME TRACKING</p><h2>Políticas de asistencia</h2>
              <p className={s.muted}>Una política define cómo se registra la jornada: entrada, descansos, horas extra y verificaciones.</p></div>
            <span className={s.badge}>{(policies ?? []).filter(p => p.active).length} activas</span>
          </div>
          <div className={s.policyHowTo} aria-label="Pasos para configurar una política">
            <div><b>1</b><span><strong>Elige una plantilla</strong><small>Parte de una normativa de referencia.</small></span></div>
            <div><b>2</b><span><strong>Ajusta las reglas</strong><small>Abre solo el grupo que necesites.</small></span></div>
            <div><b>3</b><span><strong>Asigna la política</strong><small>Elige empresa, sucursal o empleado.</small></span></div>
          </div>
          <ul className={s.list}>{(policies ?? []).map(p => <li key={p.id}><span><span className={s.name}>{p.name}</span> <span className={s.muted}>{PRESET[p.base_preset] ?? "Personalizada"} · v{p.version}{p.active ? "" : " · inactiva"}</span></span>
            <span className={s.row}><Link className={s.btnGhost} href={`/asistencia/configuracion?empresa=${org}&politica=${p.id}#editor`}>Editar</Link><ToggleActive table="tt_attendance_policies" organizationId={org} id={p.id} active={p.active} /></span></li>)}
            {!policies?.length && <li className={s.muted}>Sin políticas: se aplica el preset LFT México por defecto.</li>}</ul>

          <p className={s.muted}>Las plantillas sirven como punto de partida: horarios, tolerancias, descansos, umbrales de horas extra y beneficios empresariales se pueden personalizar. No sustituyen la revisión de las obligaciones legales.</p>
          <h3 id="editor" style={{ marginTop: 18 }}>{editing ? `Editar “${editing.name}” (se guardará como versión ${editing.version + 1})` : "Nueva política"}</h3>
          <p className={s.muted}>Empieza con el nombre y el horario habitual. Las demás reglas ya tienen valores iniciales y puedes abrirlas por separado.</p>
          <ActionForm key={editing?.id ?? "new"} action={savePolicy} organizationId={org} submit={editing ? "Guardar cambios" : "Crear política"}>
            {editing && <input type="hidden" name="policyId" value={editing.id} />}
            <div className={s.grid2}>
              <Field label="Nombre"><input name="name" className={s.input} required defaultValue={editing?.name ?? ""} /></Field>
              <Field label="País y plantilla de referencia"><select name="preset" className={s.input} defaultValue={editing?.base_preset ?? "MX_LFT"}>{Object.entries(PRESET).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
              <Field label="Calendario de festivos"><select name="calendarId" className={s.input} defaultValue={editing?.holiday_calendar_id ?? ""}><option value="">Ninguno</option>{(calendars ?? []).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
              <Field label="Días laborales (1=lun … 0=dom, separados por coma)"><input name="workDays" className={s.input} defaultValue={d.workDays} pattern="[0-6](,[0-6])*" /></Field>
              <Field label="Minutos de jornada por día"><input name="targetDailyMinutes" type="number" min={0} max={1440} className={s.input} defaultValue={d.targetDailyMinutes} /></Field>
              <Field label="Meta semanal de trabajo (min)"><input name="targetWeeklyMinutes" type="number" min={0} max={10080} className={s.input} defaultValue={d.targetWeeklyMinutes} /></Field>
              <Field label="Máximo diario diurno (min)"><input name="maxDayMins" type="number" min={60} max={1440} className={s.input} defaultValue={d.maxDayMins} /></Field>
              <Field label="Máximo diario nocturno (min)"><input name="maxNightMins" type="number" min={60} max={1440} className={s.input} defaultValue={d.maxNightMins} /></Field>
              <Field label="Máximo diario mixto (min)"><input name="maxMixedMins" type="number" min={60} max={1440} className={s.input} defaultValue={d.maxMixedMins} /></Field>
            </div>
            <details className={s.policyAccordion} open>
              <summary><strong>Entrada, salida y retardos</strong><small>Tolerancias, faltas y redondeos</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Entrada y retardos</legend><div className={s.grid2}>
              <Field label="Entrada anticipada permitida (min)"><input name="earlyClockInLimitMins" type="number" min={0} max={720} className={s.input} defaultValue={d.earlyClockInLimitMins} /></Field>
              <Field label="Salida tardía permitida (min)"><input name="lateClockOutLimitMins" type="number" min={0} max={720} className={s.input} defaultValue={d.lateClockOutLimitMins} /></Field>
              <Field label="Si entra antes"><select name="earlyClockInAction" className={s.input} defaultValue={d.earlyClockInAction}><option value="ALLOW_UNPAID_UNTIL_SHIFT_START">Permitir, pagar desde la hora del turno</option><option value="ALLOW_AND_PAY">Permitir y pagar</option><option value="BLOCK">Bloquear</option></select></Field>
              <Field label="Tolerancia (min)"><input name="gracePeriodMins" type="number" min={0} max={120} className={s.input} defaultValue={d.gracePeriodMins} /></Field>
              <Field label="Retardo mayor desde (min)"><input name="majorTardinessMins" type="number" min={0} max={720} className={s.input} defaultValue={d.majorTardinessMins} /></Field>
              <Field label="Falta automática desde (min, 0 = no)"><input name="absenceAfterMins" type="number" min={0} max={1440} className={s.input} defaultValue={d.absenceAfterMins} /></Field>
              <Field label="Retardos que equivalen a 1 falta (0 = no)"><input name="tardiesPerPeriod" type="number" min={0} max={100} className={s.input} defaultValue={d.tardiesPerPeriod} /></Field>
              <Field label="Tolerancia para salida anticipada (min)"><input name="earlyDepartureGraceMins" type="number" min={0} max={240} className={s.input} defaultValue={d.earlyDepartureGraceMins} /></Field>
              <Check name="deductLateMinutes" label="Descontar minutos de retardo (validar marco legal)" on={!!d.deductLateMinutes} />
              <Field label="Redondeo"><select name="roundingInterval" className={s.input} defaultValue={d.roundingInterval}><option value="NONE">Sin redondeo</option><option value="5_MIN">5 min</option><option value="6_MIN_TENTH_HOUR">6 min (décimas)</option><option value="10_MIN">10 min</option><option value="15_MIN">15 min</option><option value="30_MIN">30 min</option></select></Field>
              <Field label="Dirección del redondeo"><select name="roundingDirection" className={s.input} defaultValue={d.roundingDirection}><option value="NEAREST_SYMMETRIC">Al más cercano</option><option value="ALWAYS_FAVOR_EMPLOYEE">A favor del empleado</option><option value="ALWAYS_FAVOR_EMPLOYER">A favor de la empresa</option></select></Field>
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}>
              <summary><strong>Comida y descansos</strong><small>Duración, pago y registros</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Descansos</legend><div className={s.grid2}>
              <Check name="mealEnabled" label="Comida no pagada obligatoria" on={!!d.mealEnabled} />
              <Field label="Exigible si la jornada supera (min)"><input name="mealRequiredAfter" type="number" min={0} max={1440} className={s.input} defaultValue={d.mealRequiredAfter} /></Field>
              <Field label="Comida mínima (min)"><input name="mealMin" type="number" min={0} max={480} className={s.input} defaultValue={d.mealMin} /></Field>
              <Field label="Comida máxima (min)"><input name="mealMax" type="number" min={1} max={600} className={s.input} defaultValue={d.mealMax} /></Field>
              <Check name="mealLockout" label="No permitir regresar antes del mínimo" on={!!d.mealLockout} />
              <Check name="mealAutoDeduct" label="Descontar la comida si no la registra" on={!!d.mealAutoDeduct} />
              <Check name="restEnabled" label="Descanso pagado" on={!!d.restEnabled} />
              <Field label="Descanso pagado mín./máx. (min)"><span className={s.row}><input name="restMin" type="number" min={0} max={120} className={s.input} defaultValue={d.restMin} style={{ width: 90 }} /><input name="restMax" type="number" min={1} max={120} className={s.input} defaultValue={d.restMax} style={{ width: 90 }} /></span></Field>
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}>
              <summary><strong>Horas extra y banco de tiempo</strong><small>Topes, solicitudes y revisión</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Tiempo extra, primas y banco de horas</legend>
            <p className={s.muted}>La empresa puede ofrecer reglas superiores a la plantilla. El modo personalizado permite umbrales propios, sujeto a revisión de mínimos legales según el país y la jornada.</p>
            <div className={s.grid2}>
              <Field label="Motor de horas extra"><select name="overtimeRegime" className={s.input} defaultValue={d.overtimeRegime}>
                <option value="MX_LFT">México · LFT</option>
                <option value="US_FLSA">EE. UU. · FLSA</option>
                <option value="EU_WTD">UE · WTD</option>
                <option value="CUSTOM">Regla personalizada</option>
              </select></Field>
              <Field label="Extra después de (min diarios; vacío = máximo de jornada)"><input name="dailyOvertimeAfter" type="number" min={0} max={1440} className={s.input} defaultValue={d.dailyOvertimeAfter} /></Field>
              <Field label="Extra después de (min semanales; vacío = sin umbral)"><input name="weeklyOvertimeAfter" type="number" min={0} max={10080} className={s.input} defaultValue={d.weeklyOvertimeAfter} /></Field>
              <Field label="Tope semanal de extra (min; vacío = no configurar)"><input name="weeklyOvertimeCap" type="number" min={0} max={10080} className={s.input} defaultValue={d.weeklyOvertimeCap} /></Field>
              <Check name="requirePreApproval" label="El tiempo extra requiere preaprobación" on={!!d.requirePreApproval} />
              <Field label="Extra sin preaprobación"><select name="unapprovedBehavior" className={s.input} defaultValue={d.unapprovedBehavior}><option value="FLAG_EXCEPTION">Marcar para revisión</option><option value="CAP_AT_SCHEDULED">No pagar más allá del horario</option><option value="PAY_AND_WARN">Pagar y avisar</option></select></Field>
              <Field label="Prima dominical (%)"><input name="sundayPremiumPct" type="number" min={0} max={500} className={s.input} defaultValue={d.sundayPremiumPct} /></Field>
              <Field label="Pago adicional en festivo (%)"><input name="holidayWorkedExtraPct" type="number" min={0} max={500} className={s.input} defaultValue={d.holidayWorkedExtraPct} /></Field>
              <Check name="nightEnabled" label="Recargo nocturno" on={!!d.nightEnabled} />
              <Field label="Recargo nocturno (%) y franja"><span className={s.row}><input name="nightPercent" type="number" min={0} max={500} className={s.input} defaultValue={d.nightPercent} style={{ width: 80 }} /><input name="nightStart" type="time" className={s.input} defaultValue={d.nightStart} /><input name="nightEnd" type="time" className={s.input} defaultValue={d.nightEnd} /></span></Field>
              <Check name="compEnabled" label="Banco de horas (tiempo por tiempo)" on={!!d.compEnabled} />
              <Field label="Factor · saldo máx. (min) · vigencia (días)"><span className={s.row}><input name="compFactor" type="number" step="0.1" min={0} max={5} className={s.input} defaultValue={d.compFactor} style={{ width: 80 }} /><input name="compMaxMinutes" type="number" min={0} className={s.input} defaultValue={d.compMaxMinutes} style={{ width: 100 }} /><input name="compExpiryDays" type="number" min={0} className={s.input} defaultValue={d.compExpiryDays} style={{ width: 90 }} /></span></Field>
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}>
              <summary><strong>Verificación y controles</strong><small>GPS, biometría, cierres y correcciones</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Verificación, descanso entre jornadas y cierres</legend><div className={s.grid2}>
              <Field label="GPS / geocerca"><select name="gps" className={s.input} defaultValue={d.gps}><option value="SOFT_WARN_AND_FLAG">Avisar y marcar</option><option value="REQUIRED_STRICT_BLOCK">Obligatorio (bloquea)</option><option value="DISABLED">Desactivado</option></select></Field>
              <Field label="Biometría facial"><select name="biometric" className={s.input} defaultValue={d.biometric}><option value="DISABLED">Desactivada</option><option value="SOFT_WARN_AND_FLAG">Avisar y marcar</option><option value="REQUIRED_STRICT_BLOCK">Obligatoria (bloquea)</option></select></Field>
              <Field label="Umbral de vida biométrica (0–1)"><input name="livenessScoreThreshold" type="number" step="0.01" min={0} max={1} className={s.input} defaultValue={d.livenessScoreThreshold} /></Field>
              <Check name="blockMockLocations" label="Bloquear ubicaciones simuladas" on={!!d.blockMockLocations} />
              <Field label="Descanso mínimo entre jornadas (h)"><input name="restHours" type="number" step="0.5" min={0} max={48} className={s.input} defaultValue={d.restHours} /></Field>
              <Field label="Si no se cumple"><select name="restAction" className={s.input} defaultValue={d.restAction}><option value="WARN">Avisar</option><option value="BLOCK">Bloquear entrada</option><option value="DISABLED">No validar</option></select></Field>
              <Field label="Cerrar turno automáticamente tras (h)"><input name="autoClockOutAfterHours" type="number" min={1} max={48} className={s.input} defaultValue={d.autoClockOutAfterHours} /></Field>
              <Field label="Correcciones por empleado al mes"><input name="maxMonthlyCorrectionRequests" type="number" min={0} max={100} className={s.input} defaultValue={d.maxMonthlyCorrectionRequests} /></Field>
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}><summary><strong>Opciones técnicas</strong><small>Solo para administradores avanzados</small></summary>
              <textarea name="advanced" className={s.input} rows={6} style={{ width: "100%", fontFamily: "monospace" }} placeholder={'{"overtime":{"dailyTiers":[{"afterMinutes":480,"bucket":"OVERTIME_150"}]}}'} />
              <p className={s.muted}>Se combina sobre lo anterior y se valida completo antes de guardar.</p></details>
          </ActionForm>

          <h3 style={{ marginTop: 18 }}>¿A quién se aplica esta política?</h3>
          <p className={s.muted}>Selecciona una política existente y a quién se aplica. Si hay varias, prevalece la más específica: empleado, después sucursal y finalmente empresa. Los cambios se aplican desde la fecha indicada.</p>
          <ul className={s.list}>{(assignments ?? []).map(a => <li key={a.id}><span><span className={s.name}>{(policies ?? []).find(p => p.id === a.policy_id)?.name}</span> <span className={s.muted}>· {LEVEL[a.level]}{a.branch_id ? `: ${branchName.get(a.branch_id)}` : ""}{a.employee_id ? `: ${empName.get(a.employee_id)}` : ""} · desde {a.effective_from}</span></span><RemoveAssignment organizationId={org} id={a.id} /></li>)}
            {!assignments?.length && <li className={s.muted}>Sin asignaciones.</li>}</ul>
          {!!policies?.length && <ActionForm action={assignPolicy} organizationId={org} submit="Asignar" className={s.row}>
            <select name="policyId" className={s.input} aria-label="Política">{(policies ?? []).filter(p => p.active).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            <LevelTarget branches={(branches ?? []).map(b => ({ id: b.id, name: b.name }))} employees={(employees ?? []).map(e => ({ id: e.id, name: e.display_name }))} />
            <input type="date" name="effectiveFrom" className={s.input} aria-label="Desde" />
          </ActionForm>}
        </section>
      </>}

      {isAdmin && <OvertimeApprovalSettings organizationId={org}
        members={(members??[]).map(m=>({user_id:m.user_id,display_name:m.display_name,role:m.role}))}
        initial={approvalSettings}/>}
      <section id="turnos" className={s.panel}><h2>Turnos programados</h2>
        <p className={s.row}><Link className={s.btnGhost} href={`/asistencia/rotaciones?empresa=${org}`}>Turnos rotativos</Link><span className={s.muted}>Programa rotaciones que avanzan cada semana o mes.</span></p>
        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Empleado</th><th>Inicio</th><th>Fin</th><th>Puesto</th><th></th></tr></thead><tbody>
          {(shifts ?? []).map(t => <tr key={t.id}><td>{empName.get(t.employee_id)}{t.is_critical ? <span className={`${s.badge} ${s.sevHIGH}`}> crítico</span> : null}</td><td>{fmt(t.start_utc)}</td><td>{fmt(t.end_utc)}</td><td>{t.role ?? "—"}</td><td>{t.status === "SCHEDULED" ? <CancelShift organizationId={org} id={t.id} /> : <span className={s.badge}>{t.status === "OPEN_FOR_COVERAGE" ? "En cobertura" : t.status}</span>}</td></tr>)}
          {!shifts?.length && <tr><td colSpan={5} className={s.muted}>No hay turnos próximos.</td></tr>}</tbody></table></div>
        <ActionForm action={saveShift} organizationId={org} submit="Programar">
          <input type="hidden" name="timezone" value={tz} />
          <div className={s.grid2}>
            <Field label="Empleado"><select name="employeeId" className={s.input} required>{(employees ?? []).filter(e => e.active).map(e => <option key={e.id} value={e.id}>{e.display_name}</option>)}</select></Field>
            <Field label="Sucursal"><select name="branchId" className={s.input}><option value="">—</option>{(branches ?? []).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
            <Field label="Desde (fecha)"><input name="date" type="date" className={s.input} required /></Field>
            <Field label="Repetir durante (días)"><input name="repeatDays" type="number" min={1} max={31} defaultValue={1} className={s.input} /></Field>
            <Field label={`Horario (${tz})`}><span className={s.row}><input name="start" type="time" className={s.input} required defaultValue="09:00" /><input name="end" type="time" className={s.input} required defaultValue="18:00" /></span></Field>
            <Field label="Comida esperada (min)"><input name="breakMinutes" type="number" min={0} max={240} defaultValue={60} className={s.input} /></Field>
            <Field label="Solo estos días (vacío = todos)"><input name="weekdays" className={s.input} placeholder="1,2,3,4,5" pattern="[0-6](,[0-6])*" /></Field>
            <Field label="Puesto"><input name="role" className={s.input} maxLength={60} /></Field>
          </div>
          <Check name="critical" label="Puesto crítico (si no llega, se ofrece el turno automáticamente)" />
        </ActionForm>
      </section>
    </main>
  );
}
