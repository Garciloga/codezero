"use client";

import LocalizedClient from "../../components/localization/client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { validateCustomLeavePolicy } from "../../../lib/leave/policy-customization";
import {ABSENCE_PRESETS,ABSENCE_PRESET_GROUPS,type AbsencePreset} from "../../../lib/leave/absence-presets";
import s from "./leave.module.css";
import g from "./guided-management.module.css";
import { Button, Checkbox, Select, TextArea, TextField } from "../../ui";

type Tier = { min_years: number; max_years: number; annual_entitlement: number };
type PolicyConfig = {
  absence_type?: {key:string;origin:"PRESET"|"CUSTOM";name:string};
  unit_settings?: Record<string, any>;
  accrual_and_tenure?: Record<string, any>;
  carryover_and_expiration?: Record<string, any>;
  request_constraints?: Record<string, any>;
  team_coverage_and_approvals?: Record<string, any>;
  payroll_and_compliance?: Record<string, any>;
  allowance_cycle?: Record<string, any>;
};
type LeavePolicy = {
  id: string; name: string; category: string; jurisdiction_code: string;
  is_paid: boolean; policy_config?: PolicyConfig;
};
const OPTIONS = [
  { value: "VACATION_STATUTORY", label: "Vacaciones legales y superiores" },
  { value: "PERSONAL_PTO", label: "Días personales / PTO adicional" },
  { value: "SICK_LEAVE_COMPANY", label: "Enfermedad: beneficio de la empresa" },
  { value: "SICK_LEAVE_SOCIAL_SECURITY", label: "Incapacidad de seguridad social" },
  { value: "MATERNITY_PATERNITY", label: "Maternidad / paternidad" },
  { value: "BEREAVEMENT", label: "Duelo / fallecimiento de familiar" },
  { value: "UNPAID_LEAVE", label: "Permiso sin goce" },
  { value: "JURY_DUTY_CIVIC", label: "Deber cívico" },
] as const;
const JURISDICTIONS = [
  { value: "MX_LFT", label: "México · LFT" },
  { value: "US_FLSA", label: "Estados Unidos · federal" },
  { value: "US_CA", label: "Estados Unidos · California" },
  { value: "EU_WTD", label: "Unión Europea · directiva base" },
  { value: "OTHER", label: "Otra jurisdicción (revisión legal)" },
];
const FREQUENCIES = [
  { value: "ANNUAL_ANNIVERSARY", label: "Anual, en aniversario de contratación" },
  { value: "ANNUAL_CALENDAR_JAN1", label: "Anual, cada 1 de enero" },
  { value: "MONTHLY", label: "Mensual (prorratea derecho anual)" },
  { value: "SEMI_MONTHLY", label: "Quincenal (prorratea derecho anual)" },
  { value: "BIWEEKLY", label: "Cada 14 días (prorratea derecho anual)" },
  { value: "NONE_UNLIMITED", label: "Sin saldo acumulable / sin límite anual" },
] as const;
const MX_TIERS: Tier[] = [
  { min_years: 1, max_years: 1, annual_entitlement: 12 },
  { min_years: 2, max_years: 2, annual_entitlement: 14 },
  { min_years: 3, max_years: 3, annual_entitlement: 16 },
  { min_years: 4, max_years: 4, annual_entitlement: 18 },
  { min_years: 5, max_years: 5, annual_entitlement: 20 },
  { min_years: 6, max_years: 10, annual_entitlement: 22 },
  { min_years: 11, max_years: 15, annual_entitlement: 24 },
  { min_years: 16, max_years: 20, annual_entitlement: 26 },
  { min_years: 21, max_years: 25, annual_entitlement: 28 },
  { min_years: 26, max_years: 30, annual_entitlement: 30 },
];
const CUSTOM_TIERS: Tier[] = [{ min_years: 0, max_years: 100, annual_entitlement: 15 }];
const counted = new Set(["VACATION_STATUTORY", "PERSONAL_PTO", "SICK_LEAVE_COMPANY"]);
const num = (v: string) => Number(v);
const validInteger = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
const on = (v: unknown, fallback: boolean) => typeof v === "boolean" ? v : fallback;

async function request<T>(url: string, opts?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...opts });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String(data.error ?? "No se pudo guardar la política"));
  return data as T;
}

/** Company admins only; the server and database recheck authorization and tenant scope. */
export function LeavePolicyConfigurator({ organizationId, guidedView, onOpenEditor }: { organizationId: string; guidedView?:"catalog"|"editor"; onOpenEditor?:()=>void }) {
  const [presetSearch,setPresetSearch]=useState("");
  const [policies, setPolicies] = useState<LeavePolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [addingPresets, setAddingPresets] = useState(false);
  const [selectedPresets, setSelectedPresets] = useState<string[]>([]);
  const [feedback, setFeedback] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [templateConfig, setTemplateConfig] = useState<PolicyConfig | null>(null);
  const [name, setName] = useState("Vacaciones ampliadas · México");
  const [category, setCategory] = useState("VACATION_STATUTORY");
  const [presetId, setPresetId] = useState("");
  const [jurisdiction, setJurisdiction] = useState("MX_LFT");
  const [paid, setPaid] = useState(true);
  const [unit, setUnit] = useState<"DAYS" | "HOURS">("DAYS");
  const [hoursPerDay, setHoursPerDay] = useState("8");
  const [frequency, setFrequency] = useState("ANNUAL_ANNIVERSARY");
  const [cycleBasis,setCycleBasis]=useState<"CALENDAR"|"CONTRACT">("CONTRACT");
  const [cycleStartMonth,setCycleStartMonth]=useState("1");
  const [cycleDuration,setCycleDuration]=useState("12");
  const [fixedCycleUnits,setFixedCycleUnits]=useState("");
  const [prorationMethod,setProrationMethod]=useState<"DAYS"|"MONTHS">("DAYS");
  const [tiers, setTiers] = useState<Tier[]>(MX_TIERS.map(t => ({ ...t })));
  const [waiting, setWaiting] = useState("0");
  const [prorate, setProrate] = useState(true);
  const [accrueWaiting, setAccrueWaiting] = useState(true);
  const [halfDay, setHalfDay] = useState(true);
  const [hourly, setHourly] = useState(false);
  const [calendarDays, setCalendarDays] = useState(false);
  const [holidays, setHolidays] = useState(true);
  const [restDays, setRestDays] = useState(true);
  const [carryover, setCarryover] = useState(true);
  const [maxCarryover, setMaxCarryover] = useState("30");
  const [neverExpire, setNeverExpire] = useState(false);
  const [expiryMonths, setExpiryMonths] = useState("18");
  const [negative, setNegative] = useState(false);
  const [maxNegative, setMaxNegative] = useState("0");
  const [notice, setNotice] = useState("7");
  const [longNotice, setLongNotice] = useState("15");
  const [longThreshold, setLongThreshold] = useState("5");
  const [minDays, setMinDays] = useState("1");
  const [maxDays, setMaxDays] = useState("30");
  const [attachment, setAttachment] = useState(false);
  const [blackouts, setBlackouts] = useState("");
  const [maxTeamPct, setMaxTeamPct] = useState("20");
  const [maxSameRole, setMaxSameRole] = useState("2");
  const [delegate, setDelegate] = useState(false);
  const [approval, setApproval] = useState("DIRECT_MANAGER,HR_ADMIN_IF_LONG_LEAVE");
  const [escalate, setEscalate] = useState("48");
  const [blockClockIn, setBlockClockIn] = useState(true);

  const legal = category === "VACATION_STATUTORY" && ["MX", "MX_LFT"].includes(jurisdiction);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await request<{ policies: LeavePolicy[] }>(
        "/api/v1/leave/policies?organizationId=" + encodeURIComponent(organizationId) + "&catalog=all"
      );
      setPolicies(result.policies ?? []);
    } catch (e) { setFeedback((e as Error).message); } finally { setLoading(false); }
  }, [organizationId]);
  useEffect(() => { void load(); }, [load]);

  const selectCategory = (value: string) => {
    setSourceId(""); setTemplateConfig(null); setCategory(value); setPresetId("");
    const statutory = value === "VACATION_STATUTORY";
    setName(OPTIONS.find(x => x.value === value)?.label ?? "Política personalizada");
    setPaid(value !== "UNPAID_LEAVE");
    setFrequency(counted.has(value) ? "ANNUAL_ANNIVERSARY" : "NONE_UNLIMITED");
    setTiers((statutory ? MX_TIERS : CUSTOM_TIERS).map(t => ({ ...t })));
    setCarryover(statutory); setExpiryMonths(statutory ? "18" : "0");
    setWaiting("0");
    setCycleBasis(statutory?"CONTRACT":"CALENDAR");
    setCycleStartMonth("1");setCycleDuration("12");setFixedCycleUnits("");
    setProrationMethod("DAYS");
  };

  const applyAbsencePreset = (preset:AbsencePreset) => {
    selectCategory(preset.category);
    setPresetId(preset.id);
    setName(preset.label);
    setPaid(preset.paidByDefault);
    setAttachment(preset.requireAttachment);
    setHourly(preset.allowHourly);
    setHalfDay(preset.allowHourly || preset.category === "VACATION_STATUTORY");
    setFrequency(preset.frequency);
    const caVested=jurisdiction==="US_CA" && preset.paidByDefault &&
      ["VACATION_STATUTORY","PERSONAL_PTO"].includes(preset.category);
    setNeverExpire(caVested);
    setExpiryMonths(caVested?"0":"18");
    setNotice(["enfermedad","incapacidad","cita_medica","duelo","cuidado_familiar"].includes(preset.id)?"0":"7");
    setLongNotice("15");
    setApproval("DIRECT_MANAGER,HR_ADMIN_IF_LONG_LEAVE");
    setFeedback("Plantilla cargada. Ajusta las reglas y guarda para crear el tipo en una política asignable; todavía no se concede ningún día.");
  };


  /** Each selected type is an independent policy, never an employee grant. */
  const addSelectedPresets = async () => {
    const choices = ABSENCE_PRESETS.filter(p => selectedPresets.includes(p.id) &&
      !policies.some(existing => existing.policy_config?.absence_type?.key === p.id));
    if (!choices.length) { setFeedback("Selecciona tipos que todavía no estén configurados."); return; }
    setAddingPresets(true);
    setFeedback("");
    let added = 0;
    let error = "";
    try {
      for (const preset of choices) {
        const statutory = preset.category === "VACATION_STATUTORY";
        const caVested = jurisdiction === "US_CA" && preset.paidByDefault &&
          ["VACATION_STATUTORY", "PERSONAL_PTO"].includes(preset.category);
        const immediate = ["enfermedad", "incapacidad", "cita_medica", "duelo", "cuidado_familiar"].includes(preset.id);
        const policyConfig = {
          editor_version: 2,
          absence_type: { key: preset.id, origin: "PRESET", name: preset.label },
          allowance_cycle: { basis: statutory ? "CONTRACT" : "CALENDAR",
            startMonth: 1, durationMonths: 12, prorationMethod: "DAYS" },
          unit_settings: { tracking_unit: "DAYS", standard_hours_per_day: 8,
            allow_half_days: statutory || preset.allowHourly, allow_hourly_requests: preset.allowHourly,
            count_calendar_days_instead_of_workdays: false,
            exclude_public_holidays: true, exclude_weekly_rest_days: true },
          accrual_and_tenure: { frequency: preset.frequency,
            tenure_tiers: preset.frequency === "NONE_UNLIMITED" ? [] :
              (jurisdiction === "MX_LFT" ? MX_TIERS : CUSTOM_TIERS).map(t => ({ ...t })),
            prorate_first_year: true, waiting_period_days_from_hire: 0,
            accrue_during_waiting_period: true },
          carryover_and_expiration: { allow_carryover: statutory,
            max_carryover_units: statutory ? 30 : 0, never_expire_accrued_balance: caVested || !statutory,
            expire_statutory_after_months: caVested || !statutory ? 0 : 18,
            allow_negative_balance: false, max_negative_units: 0 },
          request_constraints: { min_advance_notice_days: immediate ? 0 : 7,
            min_advance_notice_for_long_leave_days: 15, long_leave_threshold_days: 5,
            min_consecutive_days_per_request: 1, max_consecutive_days_per_request: 30,
            require_attachment: preset.requireAttachment, blackout_periods: [] },
          team_coverage_and_approvals: { max_concurrent_absent_pct_in_dept: 20,
            max_concurrent_absent_same_role: 2, require_delegate_assignment_for_managers: false,
            approval_chain: ["DIRECT_MANAGER", "HR_ADMIN_IF_LONG_LEAVE"], auto_escalate_after_hours: 48 },
          payroll_and_compliance: { block_clock_in_during_leave: true },
        };
        const issues = validateCustomLeavePolicy({ category: preset.category,
          jurisdictionCode: jurisdiction, isPaid: preset.paidByDefault, policyConfig });
        if (issues.length) { error = preset.label + ": revisa la plantilla y la jurisdicción (" + issues[0] + ")."; break; }
        try {
          await request("/api/v1/leave/policies", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ organizationId, name: preset.label, category: preset.category,
              jurisdictionCode: jurisdiction, isPaid: preset.paidByDefault, policyConfig }),
          });
          added++;
        } catch (e) { error = preset.label + ": " + (e as Error).message; break; }
      }
      if (added) {
        await load();
        window.dispatchEvent(new Event("leave:policies-updated"));
        const createdIds = choices.slice(0, added).map(p => p.id);
        setSelectedPresets(current => current.filter(id => !createdIds.includes(id)));
      }
      setFeedback(added + (added === 1 ? " tipo agregado" : " tipos agregados") +
        " a tus políticas. No se asignaron empleados ni se concedieron saldos." +
        (error ? " Pendiente: " + error : ""));
    } catch (e) {
      setFeedback("Se agregaron " + added + " tipos. No se pudo actualizar el catálogo: " + (e as Error).message);
    } finally { setAddingPresets(false); }
  };

  const useTemplate = () => {
    const p = policies.find(p => p.id === sourceId);
    if (!p) return;
    if (!OPTIONS.some(option => option.value === p.category)) {
      setFeedback("Esta categoría requiere su flujo especializado; no se puede duplicar desde este editor.");
      return;
    }
    const cfg = p.policy_config ?? {}, u = cfg.unit_settings ?? {}, a = cfg.accrual_and_tenure ?? {};
    setTemplateConfig(cfg); setPresetId("");
    const cycle=cfg.allowance_cycle??{};
    setCycleBasis(cycle.basis==="CALENDAR"?"CALENDAR":"CONTRACT");
    setCycleStartMonth(String(cycle.startMonth??1));
    setCycleDuration(String(cycle.durationMonths??12));
    setFixedCycleUnits(cycle.fixedUnits===undefined?"":String(cycle.fixedUnits));
    setProrationMethod(cycle.prorationMethod==="MONTHS"?"MONTHS":"DAYS");
    const c = cfg.carryover_and_expiration ?? {}, r = cfg.request_constraints ?? {};
    const t = cfg.team_coverage_and_approvals ?? {}, compliance = cfg.payroll_and_compliance ?? {};
    setName(p.name + " · nueva versión"); setCategory(p.category); setJurisdiction(p.jurisdiction_code);
    setPaid(p.is_paid); setUnit(u.tracking_unit === "HOURS" ? "HOURS" : "DAYS");
    setHoursPerDay(String(u.standard_hours_per_day ?? 8)); setHalfDay(on(u.allow_half_days, true));
    setHourly(on(u.allow_hourly_requests, false)); setCalendarDays(on(u.count_calendar_days_instead_of_workdays, false));
    setHolidays(on(u.exclude_public_holidays, true)); setRestDays(on(u.exclude_weekly_rest_days, true));
    setFrequency(String(a.frequency ?? "NONE_UNLIMITED"));
    setTiers(Array.isArray(a.tenure_tiers) && a.tenure_tiers.length ? a.tenure_tiers.map((x: Tier) => ({ ...x })) :
      (p.category === "VACATION_STATUTORY" ? MX_TIERS : CUSTOM_TIERS).map(x => ({ ...x })));
    setWaiting(String(a.waiting_period_days_from_hire ?? 0)); setProrate(on(a.prorate_first_year, true));
    setAccrueWaiting(on(a.accrue_during_waiting_period, true)); setCarryover(on(c.allow_carryover, true));
    setMaxCarryover(String(c.max_carryover_units ?? 30)); setNeverExpire(on(c.never_expire_accrued_balance, false));
    setExpiryMonths(String(c.expire_statutory_after_months ?? 18)); setNegative(on(c.allow_negative_balance, false));
    setMaxNegative(String(c.max_negative_units ?? 0)); setNotice(String(r.min_advance_notice_days ?? 0));
    setLongNotice(String(r.min_advance_notice_for_long_leave_days ?? 0)); setLongThreshold(String(r.long_leave_threshold_days ?? 5));
    setMinDays(String(r.min_consecutive_days_per_request ?? 1)); setMaxDays(String(r.max_consecutive_days_per_request ?? 30));
    setAttachment(on(r.require_attachment, false));
    setBlackouts((Array.isArray(r.blackout_periods) ? r.blackout_periods : []).map(
      (x: { start_date: string; end_date: string; reason?: string }) =>
        [x.start_date, x.end_date, x.reason ?? ""].join(",")
    ).join("\n"));
    setMaxTeamPct(String(t.max_concurrent_absent_pct_in_dept ?? 20));
    setMaxSameRole(String(t.max_concurrent_absent_same_role ?? 2));
    setDelegate(on(t.require_delegate_assignment_for_managers, false));
    setApproval(Array.isArray(t.approval_chain) ? t.approval_chain.join(",") : "DIRECT_MANAGER,HR_ADMIN_IF_LONG_LEAVE");
    setEscalate(String(t.auto_escalate_after_hours ?? 48));
    setBlockClockIn(on(compliance.block_clock_in_during_leave, true));
    setFeedback("Se cargó la configuración anterior para crear otra versión. La política original y sus movimientos quedan intactos.");
  };

  const setTier = (i: number, key: keyof Tier, value: string) =>
    setTiers(old => old.map((row, j) => i === j ? { ...row, [key]: Number(value) } : row));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (name.trim().length < 3 || name.trim().length > 150) { setFeedback("El nombre debe tener de 3 a 150 caracteres."); return; }
    let blackoutPeriods: { start_date: string; end_date: string; reason: string }[] = [];
    try {
      blackoutPeriods = blackouts.trim() ? blackouts.trim().split("\n").map(line => {
        const [start_date, end_date, ...reason] = line.split(",").map(s => s.trim());
        if (!/^\d{4}-\d{2}-\d{2}$/.test(start_date) || !/^\d{4}-\d{2}-\d{2}$/.test(end_date) ||
            start_date > end_date) throw new Error("Rangos de fechas bloqueadas inválidos");
        return { start_date, end_date, reason: reason.join(",") };
      }) : [];
    } catch (err) { setFeedback((err as Error).message); return; }
    const approvalChain = approval.split(",").map(s => s.trim()).filter(Boolean);
    const policyConfig = {
      ...(templateConfig ?? {}),
      editor_version: 2,
      absence_type:{key:presetId || "custom",origin:presetId?"PRESET":"CUSTOM",name:name.trim()},
      allowance_cycle:{
        basis:legal?"CONTRACT":cycleBasis,
        startMonth:num(cycleStartMonth),
        durationMonths:legal?12:num(cycleDuration),
        prorationMethod,
        ...(fixedCycleUnits.trim()!==""?{fixedUnits:num(fixedCycleUnits)}:{})
      },
      unit_settings: {
        ...(templateConfig?.unit_settings ?? {}),
        tracking_unit: unit, allow_half_days: halfDay, allow_hourly_requests: hourly,
        standard_hours_per_day: num(hoursPerDay),
        count_calendar_days_instead_of_workdays: calendarDays,
        exclude_public_holidays: holidays, exclude_weekly_rest_days: restDays,
      },
      accrual_and_tenure: {
        ...(templateConfig?.accrual_and_tenure ?? {}),
        frequency, tenure_tiers: frequency === "NONE_UNLIMITED" ? [] : tiers,
        prorate_first_year: prorate, waiting_period_days_from_hire: num(waiting),
        accrue_during_waiting_period: accrueWaiting,
      },
      carryover_and_expiration: {
        ...(templateConfig?.carryover_and_expiration ?? {}),
        allow_carryover: carryover, max_carryover_units: carryover ? num(maxCarryover) : 0,
        expire_statutory_after_months: neverExpire ? 0 : num(expiryMonths),
        never_expire_accrued_balance: neverExpire, allow_negative_balance: negative,
        max_negative_units: negative ? num(maxNegative) : 0,
      },
      request_constraints: {
        ...(templateConfig?.request_constraints ?? {}),
        min_advance_notice_days: num(notice), min_advance_notice_for_long_leave_days: num(longNotice),
        long_leave_threshold_days: num(longThreshold), min_consecutive_days_per_request: num(minDays),
        max_consecutive_days_per_request: num(maxDays), require_attachment: attachment,
        blackout_periods: blackoutPeriods,
      },
      team_coverage_and_approvals: {
        ...(templateConfig?.team_coverage_and_approvals ?? {}),
        max_concurrent_absent_pct_in_dept: num(maxTeamPct),
        max_concurrent_absent_same_role: num(maxSameRole), require_delegate_assignment_for_managers: delegate,
        approval_chain: approvalChain, auto_escalate_after_hours: num(escalate),
      },
      payroll_and_compliance: { ...(templateConfig?.payroll_and_compliance ?? {}), block_clock_in_during_leave: blockClockIn },
    };
    const issues = validateCustomLeavePolicy({
      category, jurisdictionCode: jurisdiction, isPaid: paid, policyConfig,
    });
    if (issues.length) { setFeedback("Revisa las reglas antes de guardarlas: " + issues.slice(0, 3).join(" · ")); return; }
    if (!validInteger(num(waiting), 0, 3650)) { setFeedback("Antigüedad mínima inválida."); return; }
    setSaving(true); setFeedback("");
    try {
      await request("/api/v1/leave/policies", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId, name: name.trim(), category,
          jurisdictionCode: jurisdiction, isPaid: paid, policyConfig }),
      });
      setFeedback("Política creada. Los derechos y saldos solo se aplicarán al asignarla y contabilizarlos en el libro mayor.");
      await load();
      window.dispatchEvent(new Event("leave:policies-updated"));
    } catch (err) { setFeedback((err as Error).message); } finally { setSaving(false); }
  };

  return <LocalizedClient><section className={s.panel} aria-labelledby="policy-config-heading">
    <div className={s.sectionHeading}>
      <div>
        <p className={s.eyebrow}>01 · REGLAS PERSONALIZADAS POR EMPRESA</p>
        <h2 id="policy-config-heading">{guidedView==="catalog"?"Tus tipos de ausencia": "Constructor de políticas Time Off"}</h2>
        <p className={s.muted}>La normativa es una referencia mínima. Tu organización puede crear más días, permisos y reglas propias sin afectar a otras empresas.</p>
      </div>
      <span className={s.tag}>{policies.length} políticas</span>
    </div>
    {guidedView&&feedback&&<p className={s.notice} role="status">{feedback}</p>}
    <div hidden={guidedView==="editor"} className={g.catalogView}>
    {guidedView&&<div className={g.catalogHeading}><div><h3>Políticas de tu empresa</h3><p>Los tipos que ya tienes configurados. Para cambiar reglas, crea una nueva versión.</p></div><Button variant="secondary" onClick={onOpenEditor}>Crear política</Button></div>}
    <div className={g.catalogFirst}>
    <section className={s.absencePresetSection} aria-labelledby="absence-types-heading">
      <div className={s.sectionHeading}>
        <div>
          <p className={s.eyebrow}>CATÁLOGO DE AUSENCIAS · PLANTILLAS INICIALES</p>
          <h3 id="absence-types-heading">Tipos de ausencia disponibles</h3>
          <p className={s.muted}>Marca los tipos que tu empresa necesita y pulsa «Agregar a políticas». También puedes personalizar cada uno antes de guardarlo.</p>
        </div>
        <span className={s.tag}>{ABSENCE_PRESETS.length} predeterminados</span>
      </div>
      <Select className={s.presetJurisdiction} label="País o marco de referencia para los tipos que agregues" value={jurisdiction} onChange={setJurisdiction}
        options={JURISDICTIONS.map(x => ({ id: x.value, label: x.label }))} />
      {guidedView&&<label className={g.search}>Buscar tipo de ausencia<input value={presetSearch} onChange={ev=>setPresetSearch(ev.target.value)} placeholder="Vacaciones, permiso, enfermedad…"/></label>}
      {ABSENCE_PRESET_GROUPS.filter(group=>ABSENCE_PRESETS.some(p=>p.group===group&&(!guidedView||`${p.label} ${p.description}`.toLocaleLowerCase("es-MX").includes(presetSearch.trim().toLocaleLowerCase("es-MX"))))).map(group=><div className={s.absencePresetGroup} key={group}>
        <h4>{group}</h4>
        <div className={s.absencePresetGrid}>
          {ABSENCE_PRESETS.filter(p=>p.group===group&&(!guidedView||`${p.label} ${p.description}`.toLocaleLowerCase("es-MX").includes(presetSearch.trim().toLocaleLowerCase("es-MX")))).map(p=>{
            const configured=policies.some(policy=>policy.policy_config?.absence_type?.key===p.id);
            const selected = selectedPresets.includes(p.id);
            return <article key={p.id} className={s.absencePresetCard} data-selected={selected}>
              <Checkbox className={s.absencePresetPick} isSelected={selected} isDisabled={configured || addingPresets || saving}
                onChange={checked=>setSelectedPresets(current => checked
                  ? [...current, p.id] : current.filter(id => id !== p.id))}>
                <span className={s.absencePresetCardTop}><strong>{p.label}</strong>
                  <span className={s.absencePresetPill}>{configured?"Ya en políticas":"Disponible"}</span></span>
              </Checkbox>
              <span className={s.absencePresetDescription}>{p.description}</span>
              <Button variant="secondary" className={s.absencePresetAction} onClick={()=>{applyAbsencePreset(p);if(onOpenEditor)onOpenEditor();else document.getElementById("policy-editor")?.scrollIntoView({block:"start"});}} disabled={saving || addingPresets}>
                {presetId===p.id?"Editando este tipo":"Personalizar sus reglas"} →
              </Button>
            </article>;
          })}
        </div>
      </div>)}
      <div className={s.presetSelectionBar} role="group" aria-label="Agregar tipos a políticas">
        <div><strong>{selectedPresets.length} {selectedPresets.length===1?"tipo seleccionado":"tipos seleccionados"}</strong>
          <span>Se guardan como políticas separadas; podrás asignarlas después.</span></div>
        <Button onClick={()=>void addSelectedPresets()} disabled={!selectedPresets.length || saving || addingPresets || loading}>{addingPresets?"Agregando tipos…":"Agregar seleccionadas a políticas"}</Button>
      </div>
      <Button variant="secondary" onClick={()=>{selectCategory("PERSONAL_PTO");setName("Permiso personalizado");
          setFrequency("NONE_UNLIMITED");setPaid(false);setAttachment(false);
          setNotice("0");setFeedback("Tipo personalizado listo para configurar; no genera saldo ni aprobación automática.");onOpenEditor?.();}} disabled={saving || addingPresets}>
        + Crear un tipo completamente personalizado
      </Button>
      <p className={s.muted}>Los ejemplos no representan derechos obligatorios universales. Solo RR. HH. puede crear y asignar las políticas; todas las solicitudes siguen el flujo de aprobación y el libro mayor existentes.</p>
    </section>
    <div className={s.policyCatalog+" "+g.existingPolicies} aria-live="polite">
      {loading ? <p className={s.muted}>Consultando políticas…</p> :
        policies.length === 0 ? <p className={s.catalogEmpty}>Aún no hay políticas.</p> :
        policies.map(p => <article className={s.catalogItem} key={p.id}>
          <strong>{p.name}</strong>
          <span>{p.jurisdiction_code} · {OPTIONS.find(o => o.value === p.category)?.label ?? p.category} · {p.is_paid ? "Con goce" : "Sin goce"}</span>
        </article>)}
    </div>
    </div></div>
    <div hidden={guidedView==="catalog"} className={g.editorView}>
    {policies.length > 0 && <div className={s.two}>
      <Select label="Crear nueva versión desde una política" value={sourceId} onChange={e => setSourceId(e)} options={[{ id: "", label: "Seleccionar plantilla existente" }, ...policies.map((p) => ({ id: String(p.id), label: String(p.name) }))]} />
      <div className={s.formHelp}>
        <Button onClick={useTemplate} disabled={!sourceId || saving}>Copiar para personalizar</Button>
        <p>Se crea una política nueva. La anterior conserva el historial; asigna la nueva cuando esté lista. Las transferencias de saldo requieren conciliación.</p>
      </div>
    </div>}
    <div className={s.policyEditorIntro} id="policy-editor">
      <p className={s.eyebrow}>02 · PERSONALIZAR UNA POLÍTICA</p>
      <h3>Configura solo lo que necesitas</h3>
      <p>Los ajustes principales están a la vista. Abre las secciones opcionales para cambiar saldos, plazos o aprobaciones. Al guardar no se otorgan días automáticamente.</p>
    </div>
    <form className={s.form} onSubmit={e => void submit(e)}>
      {guidedView&&<div className={g.basicTitle}><strong>1. Datos básicos</strong><small>Identifica el beneficio y cómo se contabiliza.</small></div>}
      <div className={s.two}>
        <Select label="Tipo de política" value={category} onChange={e => selectCategory(e)} options={[...OPTIONS.map((x) => ({ id: String(x.value), label: String(x.label) }))]} />
        <TextField label="Nombre visible" maxLength={150} minLength={3} value={name} onChange={e => setName(e)} isRequired />
        <Select label="Marco de referencia" value={jurisdiction} onChange={next => {
            setJurisdiction(next);
            if (next === "US_CA" && paid && ["VACATION_STATUTORY", "PERSONAL_PTO"].includes(category)) {
              setNeverExpire(true); setExpiryMonths("0");
            }
          }} options={JURISDICTIONS.map(x => ({ id: x.value, label: x.label }))} />
        <Select label="Medida del saldo" value={unit} options={[{ id: "DAYS", label: "Días" }, { id: "HOURS", label: "Horas" }]} onChange={value => {
            const next = value as "DAYS" | "HOURS";
            if (next !== unit) {
              const factor = Number(hoursPerDay) > 0 ? Number(hoursPerDay) : 8;
              setTiers(old => old.map(t => ({
                ...t, annual_entitlement: Math.round((next === "HOURS"
                  ? t.annual_entitlement * factor : t.annual_entitlement / factor) * 100) / 100,
              })));
            }
            setUnit(next);
          }} />
      </div>
      {legal && <p className={s.infoNote}>México: los días mínimos por antigüedad deben respetarse; puedes aumentarlos en cualquier tramo. La revisión legal sigue siendo responsabilidad de cada empresa.</p>}
      <div className={s.checkGrid}>
        <Checkbox isSelected={paid} onChange={e => setPaid(e)} isDisabled={category === "UNPAID_LEAVE"}>Clasificación con goce (sin activar nómina)</Checkbox>
        <Checkbox isSelected={halfDay} onChange={e => setHalfDay(e)}>Medios días</Checkbox>
        <Checkbox isSelected={hourly} onChange={e => setHourly(e)}>Permisos por horas</Checkbox>
        <Checkbox isSelected={calendarDays} onChange={e => setCalendarDays(e)}>Contar días calendario, no sólo turnos</Checkbox>
        <Checkbox isSelected={holidays} onChange={e => setHolidays(e)}>Excluir festivos</Checkbox>
        <Checkbox isSelected={restDays} onChange={e => setRestDays(e)}>Excluir días de descanso</Checkbox>
      </div>
      {guidedView&&<div className={g.basicTitle}><strong>2. Reglas del beneficio</strong><small>Abre solo las secciones que necesites revisar. Los valores actuales se conservan al cambiar de paso.</small></div>}
      <details className={s.policyDetails}>
        <summary><strong>Derechos y acumulación</strong><span>Jornada, antigüedad y días por año</span></summary>
      <div className={s.two}>
        <TextField label="Horas de jornada estándar" value={hoursPerDay} onChange={e => setHoursPerDay(e)} inputMode="decimal" />
        <Select label="Cómo se acumula el beneficio" value={frequency} onChange={setFrequency} options={FREQUENCIES.map(x => ({ id: x.value, label: x.label }))} />
        <TextField label="Espera desde contratación (días)" value={waiting} onChange={e => setWaiting(e)} inputMode="numeric" />
      </div>
      <div className={s.checkGrid}>
        <Checkbox isSelected={prorate} onChange={e => setProrate(e)}>Prorratear primer año</Checkbox>
        <Checkbox isSelected={accrueWaiting} onChange={e => setAccrueWaiting(e)}>Acumular durante período de espera</Checkbox>
      </div>

      {frequency !== "NONE_UNLIMITED" && <fieldset className={s.panel}>
        <legend>Derechos anuales por antigüedad (personalizables)</legend>
        <p className={s.muted}>Puedes ofrecer 15, 20, 30 o más días según los años trabajados. Los valores de cada tramo son anuales, incluso si la acumulación se realiza mensualmente.</p>
        {tiers.map((t, i) => <div className={s.two} key={i}>
          <TextField label="Desde año" value={String(t.min_years)} onChange={e => setTier(i, "min_years", e)} inputMode="numeric" />
          <TextField label="Hasta año" value={String(t.max_years ?? "")} onChange={e => setTier(i, "max_years", e)} inputMode="numeric" />
          <TextField label={`Derecho anual (${unit === "DAYS" ? "días" : "horas"})`} inputMode="decimal" value={String(t.annual_entitlement)} onChange={value => setTier(i, "annual_entitlement", value)} />
          <div className={s.formHelp}><Button variant="ghost" size="sm" disabled={legal && tiers.length <= MX_TIERS.length} onClick={() => setTiers(old => old.filter((_, j) => j !== i))}>Quitar tramo</Button></div>
        </div>)}
        <Button onClick={() => setTiers(old => [...old, { min_years: (old.at(-1)?.max_years ?? -1) + 1,
            max_years: Math.min(100, (old.at(-1)?.max_years ?? -1) + 1), annual_entitlement: old.at(-1)?.annual_entitlement ?? 15 }])} disabled={tiers.length >= 100}>
          Agregar tramo
        </Button>
      </fieldset>}
      </details>
      <details className={s.policyDetails}>
        <summary><strong>Ciclos y prorrateos</strong><span>Cuándo comienza el período de referencia</span></summary>
      <fieldset className={s.panel}>
        <legend>Ciclos y prorrateos del historial</legend>
        <p className={s.muted}>Agrupa el historial por año calendario o fecha de contrato. Estas opciones por sí solas no acreditan días: los derechos reales permanecen en el libro mayor auditable.</p>
        {legal&&<p className={s.infoNote}>Vacaciones legales mexicanas: el ciclo de referencia permanece por aniversario de ingreso, con 12 meses de duración.</p>}
        <div className={s.two}>
          <Select label="Origen del ciclo" value={legal?"CONTRACT":cycleBasis} onChange={e=>setCycleBasis(e as "CALENDAR"|"CONTRACT")} isDisabled={legal} options={[{ id: "CALENDAR", label: "Año calendario / mes fijo" }, { id: "CONTRACT", label: "Fecha inicial del contrato" }]} />
          <Select label="Duración del ciclo (meses)" value={legal?"12":cycleDuration} isDisabled={legal} onChange={setCycleDuration}
            options={[1,2,3,4,6,12].map(v => ({ id: String(v), label: `${v} mes${v===1?"":"es"}` }))} />
          <Select label="Mes inicial para ciclo calendario" value={cycleStartMonth} isDisabled={legal||cycleBasis==="CONTRACT"} onChange={setCycleStartMonth}
            options={Array.from({length:12},(_,k)=>k+1).map(m => ({ id: String(m), label: new Date(Date.UTC(2026,m-1,1)).toLocaleDateString("es-MX",{month:"long",timeZone:"UTC"}) }))} />
          <TextField label="Derecho fijo para simulación de prorrateo (opcional)" placeholder="Solo para vista preliminar" value={fixedCycleUnits} onChange={e=>setFixedCycleUnits(e)} inputMode="decimal" />
          <Select label="Método para prorratear" value={prorationMethod} onChange={e=>setProrationMethod(e as "DAYS"|"MONTHS")} options={[{ id: "DAYS", label: "Días calendario efectivos" }, { id: "MONTHS", label: "Meses trabajados (proporcional)" }]} />
        </div>
      </fieldset>
      </details>
      <details className={s.policyDetails}>
        <summary><strong>Transferencia y vencimientos</strong><span>Cómo se conserva el saldo acumulado</span></summary>
      <fieldset className={s.panel}>
        <legend>Acumulación, saldos y vencimiento</legend>
        {legal && <p className={s.infoNote}>Las vacaciones legales mexicanas no se eliminan automáticamente por vencimiento; esa acción requiere revisión de RR. HH. y del marco laboral aplicable.</p>}
        <div className={s.checkGrid}>
          <Checkbox isSelected={carryover} onChange={e => setCarryover(e)}>Permitir transferencia al siguiente período</Checkbox>
          <Checkbox isSelected={neverExpire} onChange={e => { setNeverExpire(e); if (e) setExpiryMonths("0"); }}>No caducar derechos</Checkbox>
          <Checkbox isSelected={negative} onChange={e => setNegative(e)} isDisabled>Permitir saldo negativo (no disponible hasta certificación contable)</Checkbox>
        </div>
        <div className={s.two}>
          {carryover && <TextField label={`Límite de transferencia para RR. HH. (${unit === "DAYS" ? "días" : "horas"})`} inputMode="numeric" value={String(maxCarryover)} onChange={setMaxCarryover} />}
          {!neverExpire && <TextField label="Vencimiento después de (meses; 0 = sin caducidad)" value={expiryMonths} onChange={e => setExpiryMonths(e)} inputMode="numeric" />}
          {negative && <TextField label="Saldo negativo máximo" value={maxNegative} onChange={e => setMaxNegative(e)} inputMode="numeric" />}
        </div>
      </fieldset>
      </details>
      <details className={s.policyDetails}>
        <summary><strong>Solicitudes y comprobantes</strong><span>Avisos, límites y documentos requeridos</span></summary>
      <fieldset className={s.panel}>
        <legend>Solicitudes, fechas restringidas y evidencia</legend>
        <div className={s.two}>
          <TextField label="Aviso previo mínimo (días)" value={notice} onChange={e => setNotice(e)} inputMode="numeric" />
          <TextField label="Aviso para ausencias largas (días)" value={longNotice} onChange={e => setLongNotice(e)} inputMode="numeric" />
          <TextField label="Se considera ausencia larga a partir de (días)" value={longThreshold} onChange={e => setLongThreshold(e)} inputMode="numeric" />
          <TextField label="Mínimo por solicitud (días)" value={minDays} onChange={e => setMinDays(e)} inputMode="numeric" />
          <TextField label="Máximo por solicitud (días)" value={maxDays} onChange={e => setMaxDays(e)} inputMode="numeric" />
        </div>
        <Checkbox isSelected={attachment} onChange={e => setAttachment(e)}>Requerir documento comprobatorio</Checkbox>
        <TextArea label="Períodos restringidos (una línea por rango: inicio,fin,motivo)" placeholder={"2026-12-15,2027-01-05,Cierre anual"} value={blackouts} onChange={e => setBlackouts(e)} rows={3} />
      </fieldset>
      </details>
      <details className={s.policyDetails}>
        <summary><strong>Aprobaciones y equipo</strong><span>Responsables, cobertura y control de fichajes</span></summary>
      <fieldset className={s.panel}>
        <legend>Flujo de aprobación y cobertura del equipo</legend>
        <div className={s.two}>
          <TextField label="Máximo de equipo ausente (%)" value={maxTeamPct} onChange={e => setMaxTeamPct(e)} inputMode="numeric" />
          <TextField label="Máximo de ausentes del mismo puesto" value={maxSameRole} onChange={e => setMaxSameRole(e)} inputMode="numeric" />
          <TextField label="Escalar aprobación tras (horas)" value={escalate} onChange={e => setEscalate(e)} inputMode="numeric" />
          <Select label="Cadena de aprobación" value={approval} onChange={e => setApproval(e)} options={[{ id: "DIRECT_MANAGER", label: "Responsable directo" }, { id: "HR_ADMIN", label: "Recursos Humanos" }, { id: "DIRECT_MANAGER,HR_ADMIN", label: "Responsable → RH" }, { id: "DIRECT_MANAGER,HR_ADMIN_IF_LONG_LEAVE", label: "Responsable → RH si es larga" }]} />
        </div>
        <div className={s.checkGrid}>
          <Checkbox isSelected={delegate} onChange={e => setDelegate(e)}>Delegado obligatorio para responsables</Checkbox>
          <Checkbox isSelected={blockClockIn} onChange={e => setBlockClockIn(e)}>Bloquear fichaje durante una ausencia aprobada</Checkbox>
        </div>
      </fieldset>
      </details>
      {guidedView&&<div className={g.reviewSummary}><strong>3. Revisa antes de guardar</strong><dl><div><dt>Nombre</dt><dd>{name||"Sin nombre"}</dd></div><div><dt>Saldo</dt><dd>{unit==="DAYS"?"Días":"Horas"}</dd></div><div><dt>Acumulación</dt><dd>{FREQUENCIES.find(x=>x.value===frequency)?.label??frequency}</dd></div><div><dt>Aprobación</dt><dd>{approval.split(",").map(x=>x==="DIRECT_MANAGER"?"Responsable directo":x==="HR_ADMIN"?"RR. HH.":x==="HR_ADMIN_IF_LONG_LEAVE"?"RR. HH. si es larga":x).join(" → ")}</dd></div></dl></div>}
      <div className={s.formFooter}>
        <p className={s.muted}>Guardar registra las reglas por empresa, pero no concede saldos ni activa nómina. La aplicación efectiva de ajustes depende de las operaciones del libro mayor. Los cambios posteriores usan una nueva política que debe asignarse con vigencia futura.</p>
        <Button type="submit" disabled={saving || loading}>{saving ? "Guardando…" : "Guardar y agregar a políticas"}</Button>
      </div>
    </form>
    </div>
    {feedback && !guidedView && <p className={s.notice} role="status">{feedback}</p>}
  </section></LocalizedClient>;
}
