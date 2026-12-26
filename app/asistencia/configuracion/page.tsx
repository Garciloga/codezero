import LocalizedServer from "../../components/localization/server";
import {serverTranslator,localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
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
import { JourneyWorkspace, JourneyPanel, JourneyDays, EmployeeAddButton, type JourneyItem } from "./journey-workspace";
import LineIcon from "../../components/line-icon";
import { JourneyClock } from "./journey-clock";
import premium from "./journey-workspace.module.css";
import { buttonClass, Checkbox, DatePicker, Select, TextArea, TextField, TimeField } from "../../ui";

export const dynamic = "force-dynamic";
const LEVEL: Record<string, string> = { ORGANIZATION: "Empresa", BRANCH: "Sucursal", DEPARTMENT: "Departamento", UNION: "Sindicato", EMPLOYEE: "Empleado" };
const PRESET: Record<string, string> = { MX_LFT: "México · LFT", US_FLSA: "EE. UU. · FLSA", EU_WTD: "Unión Europea · WTD" };
const WEEK = [["1", "Lun"], ["2", "Mar"], ["3", "Mié"], ["4", "Jue"], ["5", "Vie"], ["6", "Sáb"], ["0", "Dom"]];

function Field({ label, children }: { label: string; children: React.ReactNode }) { return <LocalizedServer><label className={s.muted} style={{ display: "grid", gap: 4 }}>{label}{children}</label></LocalizedServer>; }
function Check({ name, label, on }: { name: string; label: string; on?: boolean }) { return <LocalizedServer><Checkbox name={name} value="on" defaultSelected={on}>{label}</Checkbox></LocalizedServer>; }

export default async function ConfiguracionPage({ searchParams }: { searchParams: Promise<{ empresa?: string; politica?: string }> }) {
  const t=await serverTranslator(),{locale}=await localeContext();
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
  const fmt = (iso: string) => new Date(iso).toLocaleString(LANGUAGE_TAGS[locale], { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const items: JourneyItem[] = [
    ...(isAdmin ? [
      { id:"ajustes", title:"Datos de empresa", group:"Organización", description:"Define la zona horaria, moneda y comienzo de la semana.", detail:settings ? "Configuración guardada" : "Revisar valores iniciales" },
      { id:"sucursales", title:"Sucursales", group:"Organización", description:"Registra las oficinas y centros donde trabaja tu equipo.", detail:`${(branches ?? []).filter(b=>b.active).length} activas` },
      { id:"empleados", title:"Empleados", group:"Organización", description:"Vincula colaboradores, asigna centros y habilita registros.", detail:`${(employees ?? []).filter(e=>e.active).length} activos` },
      { id:"proyectos", title:"Proyectos", group:"Organización", description:"Organiza el tiempo por proyecto o actividad.", detail:`${(projects ?? []).filter(p=>p.active).length} activos` },
      { id:"geocercas", title:"Ubicaciones autorizadas", group:"Verificación", description:"Define desde dónde puede fichar el equipo mediante GPS, Wi-Fi o IP.", detail:`${(fences ?? []).filter(f=>f.active).length} activas` },
      { id:"presence-shield", title:"Presence Shield", group:"Verificación", description:"Configura la verificación presencial por GPS y QR temporal por sucursal." },
      { id:"festivos", title:"Días festivos", group:"Reglas de jornada", description:"Administra calendarios de descansos obligatorios.", detail:`${calendars?.length ?? 0} calendarios` },
      { id:"politicas", title:"Horarios y reglas", group:"Reglas de jornada", description:"Personaliza jornadas, descansos, retardos y horas extra; asigna las reglas a tu equipo.", detail:`${(policies ?? []).filter(p=>p.active).length} políticas activas` },
      { id:"aprobaciones", title:"Aprobaciones y alertas", group:"Reglas de jornada", description:"Decide quién autoriza las horas extra y cuándo recibe avisos." },
    ] : []),
    { id:"turnos", title:"Programar turnos", group:"Planificación", description:"Organiza entradas, salidas, días de trabajo y turnos rotativos.", detail:`${shifts?.length ?? 0} próximos (hasta 60)` },
  ];

  return (
    <LocalizedServer><main className={`${s.page} ${premium.premiumPage}`} data-journey-premium="true">
      <section className={`${s.hero} ${premium.hero}`}>
        <div className={premium.heroText}>
        <p className={s.eyebrow}>Asistencia · <span translate="no">{ctx.organizationName}</span></p>
        <h1>Configura tu jornada</h1>
        {limitNotice && <p className={s.lead} role="status"><strong>Acción requerida:</strong> {limitNotice.message}</p>}
        <p className={s.lead}>{isAdmin ? "Configura horarios, descansos y horas extra por pasos. Los controles técnicos están separados para no complicar las reglas diarias." : "Como supervisor puedes programar turnos. El resto lo configura un administrador."}</p>
        <nav aria-label="Secciones" className={s.row} style={{ marginTop: 12 }}>
          <Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/ajustes?empresa=${encodeURIComponent(org)}#asistencia`}><LineIcon kind="settings" size={16}/> Ajustes</Link>
          <Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/equipo?empresa=${org}`}><LineIcon kind="people" size={16}/> Equipo</Link>
          {isAdmin && <Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/cumplimiento?empresa=${org}`}><LineIcon kind="administration" size={16}/> Cumplimiento laboral MX</Link>}
          </nav>
        </div>
        <JourneyClock/>
      </section>
      <JourneyWorkspace items={items} initial={editing ? "politicas" : isAdmin ? "resumen" : "turnos"} metrics={isAdmin ? [
        {id:"empleados",title:t("Empleados"),value:employees ? String(employees.filter(e=>e.active).length) : "—",detail:"Activos"},
        {id:"sucursales",title:t("Sucursales"),value:branches ? String(branches.filter(b=>b.active).length) : "—",detail:"Activas"},
        {id:"politicas",title:t("Jornadas y reglas"),value:policies ? String(policies.filter(p=>p.active).length) : "—",detail:"Políticas activas"},
        {id:"presence-shield",title:t("Presence Shield"),value:presencePolicies ? (presencePolicies.some(row=>row.enabled) ? "Activo" : "Inactivo") : "—",detail:"GPS + QR"},
        {id:"aprobaciones",title:t("Aprobaciones"),value:approvalSettings ? "Configuradas" : "Por configurar",detail:"Flujo de autorización"},
      ] : [{id:"turnos",title:t("Turnos próximos"),value:shifts ? String(shifts.length) : "—",detail:"Hasta 60 turnos"}]}>

      {isAdmin && <JourneyPanel id="presence-shield"><p><Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/presencia-multicentro?empresa=${org}`}>Configurar presencia multicentro</Link></p>
      <PresenceShieldSettings organizationId={org}
        branches={(branches??[]).filter(b=>b.active).map(b=>({
          id:b.id,name:b.name,
          hasFence:(fences??[]).some(f=>f.branch_id===b.id&&f.active&&f.kind==="CIRCLE")
        }))} initial={presencePolicies??[]}/></JourneyPanel>}
      {isAdmin && <>
        <JourneyPanel id="ajustes"><section id="ajustes" className={s.panel}><h2>Empresa</h2>
          <ActionForm action={saveSettings} organizationId={org} submit="Guardar ajustes" className={`${s.form} ${s.grid2}`}>
            <TextField label="Zona horaria" name="timezone" isRequired defaultValue={String(tz ?? "")} />
            <TextField label="Moneda" name="currency" isRequired maxLength={3} defaultValue={String(settings?.currency ?? "MXN")} />
            <Select label="La semana inicia" name="weekStartsOn" defaultValue={String(settings?.week_starts_on ?? 1)} options={[...WEEK.map(([v, l]) => ({ id: String(v), label: t(String(l)) }))]} />
            <details className={s.policyAccordion} style={{gridColumn:"1 / -1"}}><summary><strong>Ajustes adicionales</strong><small>Periodos y cobertura de puestos críticos</small></summary><div className={s.grid2} style={{padding:12}}>
            <Select label="Frecuencia de nómina" name="payrollFrequency" defaultValue={String(settings?.payroll_frequency ?? "BIWEEKLY")} options={[{ id: "WEEKLY", label: t("Semanal") }, { id: "BIWEEKLY", label: t("Catorcenal") }, { id: "SEMIMONTHLY", label: t("Quincenal") }, { id: "MONTHLY", label: t("Mensual") }]} />
            <TextField label="Minutos de espera antes de ofrecer un turno crítico" name="criticalNoShow" inputMode="numeric" defaultValue={String(settings?.critical_no_show_minutes ?? 15)} />
            </div></details>
          </ActionForm>
        </section></JourneyPanel>

        <JourneyPanel id="sucursales"><section id="sucursales" className={s.panel}><h2>Sucursales</h2>
            <ul className={s.list}>{(branches ?? []).map(b => <li key={b.id}><span><span translate="no" className={s.name}>{b.name}</span> <span className={s.muted}>{b.code} · {b.timezone}</span></span><ToggleActive table="tt_branches" organizationId={org} id={b.id} active={b.active} /></li>)}
              {!branches?.length && <li className={s.muted}>Sin sucursales.</li>}</ul>
            <ActionForm action={saveBranch} organizationId={org} submit="Agregar sucursal" preserveOnError>
              <div className={s.grid2}><TextField label="Código" name="code" isRequired maxLength={32} /><TextField label="Nombre" name="name" isRequired />
                <TextField label="Zona horaria" name="timezone" isRequired defaultValue={String(tz ?? "")} /><TextField label="Moneda" name="currency" isRequired defaultValue={String(settings?.currency ?? "MXN")} />
                <TextField label="Región (opcional)" name="region" placeholder="MX-CMX o CDMX" /><TextField label="Dirección" name="address" maxLength={300} /></div>
            </ActionForm>
          </section></JourneyPanel>
          <JourneyPanel id="proyectos"><section id="proyectos" className={s.panel}><h2>Proyectos</h2>
            <ul className={s.list}>{(projects ?? []).map(p => <li key={p.id}><span><span translate="no" className={s.name}>{p.name}</span> <span className={s.muted}>{p.code}{p.is_billable_default ? " · facturable" : ""}</span></span><ToggleActive table="tt_projects" organizationId={org} id={p.id} active={p.active} /></li>)}
              {!projects?.length && <li className={s.muted}>Sin proyectos.</li>}</ul>
            <ActionForm action={saveProject} organizationId={org} submit="Agregar proyecto">
              <div className={s.grid2}><TextField label="Código" name="code" isRequired /><TextField label="Nombre" name="name" isRequired />
                <Select label="Sucursal" name="branchId" options={[{ id: "", label: t("Todas") }, ...(branches ?? []).map((b) => ({ id: String(b.id), label: String(b.name) }))]} />
                <TextField label="Tarifa por hora (opcional)" name="rate" inputMode="decimal" /></div>
              <Check name="billable" label="Facturable por defecto" />
            </ActionForm>
          </section></JourneyPanel>

        <JourneyPanel id="empleados"><section id="empleados" className={`${s.panel} ${premium.employeePanel}`}><div className={premium.employeeHeading}><span className={premium.iconTile}><LineIcon kind="people" size={24}/></span><div><h2>Empleados ({employees?.length ?? 0})</h2><p>Vincula colaboradores, asigna centros y habilita registros.</p></div><EmployeeAddButton/></div><p><Link className={s.btnGhost} href={`/asistencia/personal-sin-correo?empresa=${org}`}>Personal sin correo: alta masiva, PIN y vinculación</Link></p>
          <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Empleado</th><th>Sucursal</th><th>Pago</th><th>Cuenta</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            {(employees ?? []).map(e => <tr key={e.id}><td><div className={premium.employeeIdentity}><span className={premium.avatar} aria-hidden="true">{e.display_name.trim().split(/\s+/).slice(0,2).map((word:string)=>word[0]).join("").toUpperCase()}</span><span><strong translate="no">{e.display_name}</strong><small translate="no">{e.employee_number}</small></span></div></td><td translate="no">{e.branch_id ? branchName.get(e.branch_id) : "—"}</td>
              <td>{e.pay_type === "SALARIED" ? "Salario" : "Por hora"}{e.hourly_rate_cents != null ? ` · $${(e.hourly_rate_cents / 100).toFixed(2)}/h` : ""}</td><td><span className={premium.accountStatus}><LineIcon kind={e.user_id ? "permissions" : "person"} size={16}/>{e.user_id ? "Vinculada" : "Solo kiosco"}</span></td><td><span className={premium.statusPill} data-active={e.active}>{e.active ? "Activo" : "Inactivo"}</span></td>
              <td><ToggleActive table="tt_employees" organizationId={org} id={e.id} active={e.active} /></td></tr>)}
            {!employees?.length && <tr><td colSpan={6} className={s.muted}>Aún no hay empleados.</td></tr>}</tbody></table></div>
          <div id="journey-employee-form" className={premium.employeeForm} tabIndex={-1}><h3>Agregar empleado</h3><ActionForm action={saveEmployee} organizationId={org} submit="Dar de alta" preserveOnError>
            <div className={s.grid2}>
              <Select label="Persona de la empresa (para que registre desde su cuenta)" name="userId" options={[{ id: "", label: t("Sin cuenta (solo kiosco)") }, ...(members ?? []).filter(m => !linked.has(m.user_id)).map((m) => ({ id: String(m.user_id), label: String(m.display_name) }))]} />
              <TextField label="Nombre a mostrar" name="displayName" isRequired maxLength={120} />
              <TextField label="Número de empleado" name="employeeNumber" isRequired maxLength={40} />
              <Select label="Sucursal" name="branchId" options={[{ id: "", label: t("Sin sucursal") }, ...(branches ?? []).filter(b => b.active).map((b) => ({ id: String(b.id), label: String(b.name) }))]} />
              <Select label="Tipo de pago" name="payType" options={[{ id: "HOURLY", label: t("Por hora") }, { id: "SALARIED", label: t("Salario") }]} />
              <TextField label="Tarifa por hora" name="hourlyRate" inputMode="decimal" />
              <Select label="Tiempo extra se va a" name="overtimeDestination" options={[{ id: "PAY", label: t("Pago") }, { id: "COMP_BANK", label: t("Banco de horas") }]} />
              <TextField label="Puestos que puede cubrir (separados por coma)" name="roles" placeholder="cajero, almacén" />
              <DatePicker label="Fecha de ingreso" name="hiredOn" />
              <TextField label="Zona horaria propia (opcional)" name="timezone" placeholder="Usa la de su sucursal" />
            </div>
          </ActionForm></div>
        </section></JourneyPanel>

        <JourneyPanel id="geocercas"><section id="geocercas" className={s.panel}><h2>Geocercas</h2>
            <ul className={s.list}>{(fences ?? []).map(g => <li key={g.id}><span><span translate="no" className={s.name}>{g.name}</span> <span className={s.muted}><span translate="no">{g.branch_id ? branchName.get(g.branch_id) : ""}</span> · {g.radius_meters} m{g.wifi_bssids?.length ? ` · ${g.wifi_bssids.length} Wi-Fi` : ""}</span></span><ToggleActive table="tt_geofences" organizationId={org} id={g.id} active={g.active} /></li>)}
              {!fences?.length && <li className={s.muted}>Sin geocercas: no se valida ubicación.</li>}</ul>
            <ActionForm action={saveGeofence} organizationId={org} submit="Agregar geocerca">
              <div className={s.grid2}><Select label="Sucursal" name="branchId" mark="required" options={[...(branches ?? []).map((b) => ({ id: String(b.id), label: String(b.name) }))]} /><TextField label="Nombre" name="name" isRequired />
                <TextField label="Latitud" name="lat" isRequired placeholder="19.4326" inputMode="decimal" /><TextField label="Longitud" name="lng" isRequired placeholder="-99.1332" inputMode="decimal" />
                <TextField label="Radio (metros)" name="radius" inputMode="numeric" defaultValue={String(150)} /></div>
              <TextField label="Wi-Fi autorizadas (BSSID, opcional)" name="bssids" placeholder="AA:BB:CC:DD:EE:FF" />
              <TextField label="Rangos de IP pública (opcional)" name="cidrs" placeholder="201.141.0.0/16" />
              <p className={s.muted}>Tip: en Google Maps, clic derecho sobre la sucursal copia latitud y longitud.</p>
            </ActionForm>
          </section></JourneyPanel>
          <JourneyPanel id="festivos"><section id="festivos" className={s.panel}><h2>Calendarios de festivos</h2>
            {(calendars ?? []).map(c => <details key={c.id} style={{ marginBottom: 10 }}><summary className={s.name}><span translate="no">{c.name}</span> · {c.region_code} ({(c.tt_holidays ?? []).length})</summary>
              <ul className={s.list}>{((c.tt_holidays ?? []) as { holiday_date: string; name: string }[]).sort((a, b) => a.holiday_date.localeCompare(b.holiday_date)).map(h => <li key={h.holiday_date}><span>{h.holiday_date}</span><span translate="no" className={s.muted}>{h.name}</span></li>)}</ul>
              <ActionForm action={addHoliday} organizationId={org} submit="Agregar festivo" className={s.row}><input type="hidden" name="calendarId" value={c.id} /><DatePicker label="Fecha" name="date" mark="required" /><TextField label="Nombre del festivo" name="name" isRequired /><Check name="mandatory" label="Descanso obligatorio" on /></ActionForm>
            </details>)}
            <ActionForm action={saveCalendar} organizationId={org} submit="Crear calendario">
              <div className={s.grid2}><TextField label="Nombre" name="name" isRequired defaultValue="México" /><TextField label="Región" name="region" isRequired defaultValue="MX" /></div>
              <Check name="loadLft" label="Cargar los descansos obligatorios de la LFT (art. 74) de este año y el siguiente" on />
            </ActionForm>
          </section></JourneyPanel>

        <JourneyPanel id="politicas"><section id="politicas" className={s.panel}>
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
          <ul className={s.list}>{(policies ?? []).map(p => <li key={p.id}><span><span translate="no" className={s.name}>{p.name}</span> <span className={s.muted}>{PRESET[p.base_preset] ?? "Personalizada"} · v{p.version}{p.active ? "" : " · inactiva"}</span></span>
            <span className={s.row}><Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/configuracion?empresa=${org}&politica=${p.id}#editor`}>Editar</Link><ToggleActive table="tt_attendance_policies" organizationId={org} id={p.id} active={p.active} /></span></li>)}
            {!policies?.length && <li className={s.muted}>Sin políticas: se aplica el preset LFT México por defecto.</li>}</ul>

          <p className={s.muted}>Las plantillas sirven como punto de partida: horarios, tolerancias, descansos, umbrales de horas extra y beneficios empresariales se pueden personalizar. No sustituyen la revisión de las obligaciones legales.</p>
          <h3 id="editor" style={{ marginTop: 18 }}>{editing ? `Editar “${editing.name}” (se guardará como versión ${editing.version + 1})` : "Nueva política"}</h3>
          <p className={s.muted}>Empieza con el nombre y el horario habitual. Las demás reglas ya tienen valores iniciales y puedes abrirlas por separado.</p>
          <ActionForm key={editing?.id ?? "new"} action={savePolicy} organizationId={org} submit={editing ? "Guardar cambios" : "Crear política"}>
            {editing && <input type="hidden" name="policyId" value={editing.id} />}
            <div className={s.grid2}>
              <TextField label="Nombre" name="name" isRequired defaultValue={String(editing?.name ?? "")} />
              <Select label="País y plantilla de referencia" name="preset" defaultValue={String(editing?.base_preset ?? "MX_LFT")} options={[...Object.entries(PRESET).map(([k, l]) => ({ id: String(k), label: t(String(l)) }))]} />
              <Select label="Calendario de festivos" name="calendarId" defaultValue={String(editing?.holiday_calendar_id ?? "")} options={[{ id: "", label: t("Ninguno") }, ...(calendars ?? []).map((c) => ({ id: String(c.id), label: String(c.name) }))]} />
              <JourneyDays label="Días laborales" name="workDays" defaultValue={String(d.workDays ?? "")} />
              <TextField label="Duración diaria de trabajo (minutos)" name="targetDailyMinutes" inputMode="numeric" defaultValue={String(d.targetDailyMinutes ?? "")} />
              <TextField label="Duración semanal de trabajo (minutos)" name="targetWeeklyMinutes" inputMode="numeric" defaultValue={String(d.targetWeeklyMinutes ?? "")} />
            </div>
            <details className={s.policyAccordion}><summary><strong>Límites por tipo de jornada</strong><small>Diurna, nocturna y mixta</small></summary><div className={s.grid2} style={{padding:12}}>
              <TextField label="Máximo diario diurno (min)" name="maxDayMins" inputMode="numeric" defaultValue={String(d.maxDayMins ?? "")} />
              <TextField label="Máximo diario nocturno (min)" name="maxNightMins" inputMode="numeric" defaultValue={String(d.maxNightMins ?? "")} />
              <TextField label="Máximo diario mixto (min)" name="maxMixedMins" inputMode="numeric" defaultValue={String(d.maxMixedMins ?? "")} />
            </div></details>
            <details className={s.policyAccordion}>
              <summary><strong>Entrada, salida y retardos</strong><small>Tolerancias, faltas y redondeos</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Entrada y retardos</legend><div className={s.grid2}>
              <TextField label="Entrada anticipada permitida (min)" name="earlyClockInLimitMins" inputMode="numeric" defaultValue={String(d.earlyClockInLimitMins ?? "")} />
              <TextField label="Salida tardía permitida (min)" name="lateClockOutLimitMins" inputMode="numeric" defaultValue={String(d.lateClockOutLimitMins ?? "")} />
              <Select label="Si entra antes" name="earlyClockInAction" defaultValue={String(d.earlyClockInAction ?? "")} options={[{ id: "ALLOW_UNPAID_UNTIL_SHIFT_START", label: t("Permitir, pagar desde la hora del turno") }, { id: "ALLOW_AND_PAY", label: t("Permitir y pagar") }, { id: "BLOCK", label: t("Bloquear") }]} />
              <TextField label="Tolerancia (min)" name="gracePeriodMins" inputMode="numeric" defaultValue={String(d.gracePeriodMins ?? "")} />
              <TextField label="Retardo mayor desde (min)" name="majorTardinessMins" inputMode="numeric" defaultValue={String(d.majorTardinessMins ?? "")} />
              <TextField label="Falta automática desde (min, 0 = no)" name="absenceAfterMins" inputMode="numeric" defaultValue={String(d.absenceAfterMins ?? "")} />
              <TextField label="Retardos que equivalen a 1 falta (0 = no)" name="tardiesPerPeriod" inputMode="numeric" defaultValue={String(d.tardiesPerPeriod ?? "")} />
              <TextField label="Tolerancia para salida anticipada (min)" name="earlyDepartureGraceMins" inputMode="numeric" defaultValue={String(d.earlyDepartureGraceMins ?? "")} />
              <Check name="deductLateMinutes" label="Descontar minutos de retardo (validar marco legal)" on={!!d.deductLateMinutes} />
              <Select label="Redondeo" name="roundingInterval" defaultValue={String(d.roundingInterval ?? "")} options={[{ id: "NONE", label: t("Sin redondeo") }, { id: "5_MIN", label: t("5 min") }, { id: "6_MIN_TENTH_HOUR", label: t("6 min (décimas)") }, { id: "10_MIN", label: t("10 min") }, { id: "15_MIN", label: t("15 min") }, { id: "30_MIN", label: t("30 min") }]} />
              <Select label="Dirección del redondeo" name="roundingDirection" defaultValue={String(d.roundingDirection ?? "")} options={[{ id: "NEAREST_SYMMETRIC", label: t("Al más cercano") }, { id: "ALWAYS_FAVOR_EMPLOYEE", label: t("A favor del empleado") }, { id: "ALWAYS_FAVOR_EMPLOYER", label: t("A favor de la empresa") }]} />
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}>
              <summary><strong>Comida y descansos</strong><small>Duración, pago y registros</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Descansos</legend><div className={s.grid2}>
              <Check name="mealEnabled" label="Comida no pagada obligatoria" on={!!d.mealEnabled} />
              <TextField label="Exigible si la jornada supera (min)" name="mealRequiredAfter" inputMode="numeric" defaultValue={String(d.mealRequiredAfter ?? "")} />
              <TextField label="Comida mínima (min)" name="mealMin" inputMode="numeric" defaultValue={String(d.mealMin ?? "")} />
              <TextField label="Comida máxima (min)" name="mealMax" inputMode="numeric" defaultValue={String(d.mealMax ?? "")} />
              <Check name="mealLockout" label="No permitir regresar antes del mínimo" on={!!d.mealLockout} />
              <Check name="mealAutoDeduct" label="Descontar la comida si no la registra" on={!!d.mealAutoDeduct} />
              <Check name="restEnabled" label="Descanso pagado" on={!!d.restEnabled} />
              <div className={s.fieldPair}><TextField label="Descanso pagado mínimo (min)" name="restMin" inputMode="numeric" defaultValue={String(d.restMin ?? "")} /><TextField label="Descanso pagado máximo (min)" name="restMax" inputMode="numeric" defaultValue={String(d.restMax ?? "")} /></div>
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}>
              <summary><strong>Horas extra y banco de tiempo</strong><small>Topes, solicitudes y revisión</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Tiempo extra, primas y banco de horas</legend>
            <p className={s.muted}>La empresa puede ofrecer reglas superiores a la plantilla. El modo personalizado permite umbrales propios, sujeto a revisión de mínimos legales según el país y la jornada.</p>
            <div className={s.grid2}>
              <Select label="Motor de horas extra" name="overtimeRegime" defaultValue={String(d.overtimeRegime ?? "")} options={[{ id: "MX_LFT", label: t("México · LFT") }, { id: "US_FLSA", label: "EE. UU. · FLSA" }, { id: "EU_WTD", label: "UE · WTD" }, { id: "CUSTOM", label: t("Regla personalizada") }]} />
              <TextField label="Extra después de (min diarios; vacío = máximo de jornada)" name="dailyOvertimeAfter" inputMode="numeric" defaultValue={String(d.dailyOvertimeAfter ?? "")} />
              <TextField label="Extra después de (min semanales; vacío = sin umbral)" name="weeklyOvertimeAfter" inputMode="numeric" defaultValue={String(d.weeklyOvertimeAfter ?? "")} />
              <TextField label="Tope semanal de extra (min; vacío = no configurar)" name="weeklyOvertimeCap" inputMode="numeric" defaultValue={String(d.weeklyOvertimeCap ?? "")} />
              <Check name="requirePreApproval" label="El tiempo extra requiere preaprobación" on={!!d.requirePreApproval} />
              <Select label="Extra sin preaprobación" name="unapprovedBehavior" defaultValue={String(d.unapprovedBehavior ?? "")} options={[{ id: "FLAG_EXCEPTION", label: t("Marcar para revisión") }, { id: "CAP_AT_SCHEDULED", label: t("No pagar más allá del horario") }, { id: "PAY_AND_WARN", label: t("Pagar y avisar") }]} />
              <TextField label="Prima dominical (%)" name="sundayPremiumPct" inputMode="numeric" defaultValue={String(d.sundayPremiumPct ?? "")} />
              <TextField label="Pago adicional en festivo (%)" name="holidayWorkedExtraPct" inputMode="numeric" defaultValue={String(d.holidayWorkedExtraPct ?? "")} />
              <Check name="nightEnabled" label="Recargo nocturno" on={!!d.nightEnabled} />
              <div className={s.fieldTrio}><TextField label="Recargo nocturno (%)" name="nightPercent" inputMode="numeric" defaultValue={String(d.nightPercent ?? "")} /><TimeField label="Franja nocturna desde" name="nightStart" defaultValue={String(d.nightStart ?? "")} /><TimeField label="Franja nocturna hasta" name="nightEnd" defaultValue={String(d.nightEnd ?? "")} /></div>
              <Check name="compEnabled" label="Banco de horas (tiempo por tiempo)" on={!!d.compEnabled} />
              <div className={s.fieldTrio}><TextField label="Factor del banco de horas" name="compFactor" inputMode="decimal" defaultValue={String(d.compFactor ?? "")} /><TextField label="Saldo máximo (min)" name="compMaxMinutes" inputMode="numeric" defaultValue={String(d.compMaxMinutes ?? "")} /><TextField label="Vigencia (días)" name="compExpiryDays" inputMode="numeric" defaultValue={String(d.compExpiryDays ?? "")} /></div>
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}>
              <summary><strong>Verificación y controles</strong><small>GPS, biometría, cierres y correcciones</small></summary>
            <fieldset className={s.panel}><legend className={s.name}>Verificación, descanso entre jornadas y cierres</legend><div className={s.grid2}>
              <Select label="GPS / geocerca" name="gps" defaultValue={String(d.gps ?? "")} options={[{ id: "SOFT_WARN_AND_FLAG", label: t("Avisar y marcar") }, { id: "REQUIRED_STRICT_BLOCK", label: t("Obligatorio (bloquea)") }, { id: "DISABLED", label: t("Desactivado") }]} />
              <Select label="Biometría facial" name="biometric" defaultValue={String(d.biometric ?? "")} options={[{ id: "DISABLED", label: t("Desactivada") }, { id: "SOFT_WARN_AND_FLAG", label: t("Avisar y marcar") }, { id: "REQUIRED_STRICT_BLOCK", label: t("Obligatoria (bloquea)") }]} />
              <TextField label="Umbral de vida biométrica (0–1)" name="livenessScoreThreshold" inputMode="decimal" defaultValue={String(d.livenessScoreThreshold ?? "")} />
              <Check name="blockMockLocations" label="Bloquear ubicaciones simuladas" on={!!d.blockMockLocations} />
              <TextField label="Descanso mínimo entre jornadas (h)" name="restHours" inputMode="decimal" defaultValue={String(d.restHours ?? "")} />
              <Select label="Si no se cumple" name="restAction" defaultValue={String(d.restAction ?? "")} options={[{ id: "WARN", label: t("Avisar") }, { id: "BLOCK", label: t("Bloquear entrada") }, { id: "DISABLED", label: t("No validar") }]} />
              <TextField label="Cerrar turno automáticamente tras (h)" name="autoClockOutAfterHours" inputMode="numeric" defaultValue={String(d.autoClockOutAfterHours ?? "")} />
              <TextField label="Correcciones por empleado al mes" name="maxMonthlyCorrectionRequests" inputMode="numeric" defaultValue={String(d.maxMonthlyCorrectionRequests ?? "")} />
            </div></fieldset>
            </details>
            <details className={s.policyAccordion}><summary><strong>Opciones técnicas</strong><small>Solo para administradores avanzados</small></summary>
              <TextArea label="Reglas avanzadas (JSON)" name="advanced" mark="optional" rows={6} className={s.mono} placeholder={'{"overtime":{"dailyTiers":[{"afterMinutes":480,"bucket":"OVERTIME_150"}]}}'} />
              <p className={s.muted}>Se combina sobre lo anterior y se valida completo antes de guardar.</p></details>
          </ActionForm>

          <h3 style={{ marginTop: 18 }}>¿A quién se aplica esta política?</h3>
          <p className={s.muted}>Selecciona una política existente y a quién se aplica. Si hay varias, prevalece la más específica: empleado, después sucursal y finalmente empresa. Los cambios se aplican desde la fecha indicada.</p>
          <ul className={s.list}>{(assignments ?? []).map(a => <li key={a.id}><span><span translate="no" className={s.name}>{(policies ?? []).find(p => p.id === a.policy_id)?.name}</span> <span className={s.muted}>· {LEVEL[a.level]}{a.branch_id ? `: ${branchName.get(a.branch_id)}` : ""}{a.employee_id ? `: ${empName.get(a.employee_id)}` : ""} · desde {a.effective_from}</span></span><RemoveAssignment organizationId={org} id={a.id} /></li>)}
            {!assignments?.length && <li className={s.muted}>Sin asignaciones.</li>}</ul>
          {!!policies?.length && <ActionForm action={assignPolicy} organizationId={org} submit="Asignar" className={s.row}>
            <Select label="Política" name="policyId" options={(policies ?? []).filter(p => p.active).map(p => ({ id: p.id, label: p.name }))} />
            <LevelTarget branches={(branches ?? []).map(b => ({ id: b.id, name: b.name }))} employees={(employees ?? []).map(e => ({ id: e.id, name: e.display_name }))} />
            <DatePicker label="Desde" name="effectiveFrom" mark="optional" />
          </ActionForm>}
        </section></JourneyPanel>
      </>}

      {isAdmin && <JourneyPanel id="aprobaciones"><OvertimeApprovalSettings organizationId={org}
        members={(members??[]).map(m=>({user_id:m.user_id,display_name:m.display_name,role:m.role}))}
        initial={approvalSettings}/></JourneyPanel>}
      <JourneyPanel id="turnos"><section id="turnos" className={s.panel}><h2>Turnos programados</h2>
        <p className={s.row}><Link className={buttonClass({ variant: "secondary", size: "sm" })} href={`/asistencia/rotaciones?empresa=${org}`}>Turnos rotativos</Link><span className={s.muted}>Programa rotaciones que avanzan cada semana o mes.</span></p>
        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Empleado</th><th>Inicio</th><th>Fin</th><th>Puesto</th><th></th></tr></thead><tbody>
          {(shifts ?? []).map(t => <tr key={t.id}><td><span translate="no">{empName.get(t.employee_id)}</span>{t.is_critical ? <span className={`${s.badge} ${s.sevHIGH}`}> crítico</span> : null}</td><td>{fmt(t.start_utc)}</td><td>{fmt(t.end_utc)}</td><td translate="no">{t.role ?? "—"}</td><td>{t.status === "SCHEDULED" ? <CancelShift organizationId={org} id={t.id} /> : <span className={s.badge}>{t.status === "OPEN_FOR_COVERAGE" ? "En cobertura" : t.status}</span>}</td></tr>)}
          {!shifts?.length && <tr><td colSpan={5} className={s.muted}>No hay turnos próximos.</td></tr>}</tbody></table></div>
        <ActionForm action={saveShift} organizationId={org} submit="Programar">
          <input type="hidden" name="timezone" value={tz} />
          <div className={s.grid2}>
            <Select label="Empleado" name="employeeId" mark="required" options={[...(employees ?? []).filter(e => e.active).map((e) => ({ id: String(e.id), label: String(e.display_name) }))]} />
            <Select label="Sucursal" name="branchId" options={[{ id: "", label: "—" }, ...(branches ?? []).map((b) => ({ id: String(b.id), label: String(b.name) }))]} />
            <DatePicker label="Desde (fecha)" name="date" mark="required" />
            <TextField label="Repetir durante (días)" name="repeatDays" inputMode="numeric" defaultValue={String(1)} />
            <div className={s.fieldPair}><TimeField label={`Entrada (${tz})`} name="start" mark="required" defaultValue="09:00" /><TimeField label={`Salida (${tz})`} name="end" mark="required" defaultValue="18:00" /></div>
            <TextField label="Comida esperada (min)" name="breakMinutes" inputMode="numeric" defaultValue={String(60)} />
            <JourneyDays label="Repetir en estos días" name="weekdays" emptyMeansAll />
            <TextField label="Puesto" name="role" maxLength={60} />
          </div>
          <Check name="critical" label="Puesto crítico (si no llega, se ofrece el turno automáticamente)" />
        </ActionForm>
      </section></JourneyPanel>
      </JourneyWorkspace>
    </main></LocalizedServer>
  );
}
