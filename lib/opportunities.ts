/** Mis oportunidades · premium job-search module. Pure helpers shared by the API route, page and tests.
 * No personal data lives in code: every value comes from the user's profile and records. */

export type RecordKind = "vacancy" | "followup" | "offer";
export type FieldType = "text" | "longtext" | "url" | "date" | "number" | "bool" | "enum" | "list";
export type FieldSpec = { type: FieldType; max?: number; values?: readonly string[]; min?: number; maxValue?: number };

export const VACANCY_STATUSES = ["pending", "applied", "discarded"] as const;
export const DEFAULT_STAGES = ["Postulé", "Me respondieron", "Entrevista", "Oferta", "Cerrado"] as const;
export const SOURCES = ["Indeed", "LinkedIn", "Glassdoor", "OCC", "Computrabajo", "Sitio de la empresa", "Referido", "Himalayas", "Otro"] as const;
export const MODALITIES = ["remoto", "hibrido", "presencial"] as const;
export const PAY_SCHEMES = ["nomina", "honorarios", "resico"] as const;
export const DATA_SOURCES = ["vacante", "entrevista", "contrato", "estimado"] as const;
export const NEW_VACANCY_DAYS = 15;
export const MAX_RECORDS = 1500;

export const PROFILE_FIELDS: Record<string, FieldSpec> = {
  targets: { type: "list", max: 10 },
  categories: { type: "list", max: 12 },
  stages: { type: "list", max: 8 },
  city: { type: "text", max: 120 },
  modality: { type: "enum", values: MODALITIES },
  floor: { type: "number", min: 0, maxValue: 10_000_000 },
  goal: { type: "number", min: 0, maxValue: 10_000_000 },
  language: { type: "enum", values: ["es", "en"] },
  dailyGoal: { type: "number", min: 0, maxValue: 100 },
  weeklyGoal: { type: "number", min: 0, maxValue: 500 },
  remindDays: { type: "number", min: 1, maxValue: 60 },
};

export const RECORD_FIELDS: Record<RecordKind, Record<string, FieldSpec>> = {
  vacancy: {
    company: { type: "text", max: 120 }, title: { type: "text", max: 160 }, category: { type: "text", max: 80 },
    location: { type: "text", max: 120 }, source: { type: "enum", values: SOURCES }, url: { type: "url", max: 500 },
    publishedOn: { type: "date" }, salary: { type: "text", max: 120 }, note: { type: "longtext", max: 2000 },
    starred: { type: "bool" }, status: { type: "enum", values: VACANCY_STATUSES }, appliedOn: { type: "date" },
    cvVersion: { type: "text", max: 60 }, respondedOn: { type: "date" }, stage: { type: "text", max: 60 },
  },
  followup: {
    vacancyId: { type: "text", max: 40 }, company: { type: "text", max: 120 }, title: { type: "text", max: 160 },
    contact: { type: "text", max: 160 }, nextStep: { type: "text", max: 300 }, turn: { type: "enum", values: ["ellos", "yo"] },
    nextDate: { type: "date" }, lastContact: { type: "date" }, stage: { type: "text", max: 60 },
    interest: { type: "number", min: 1, maxValue: 5 }, closed: { type: "bool" }, note: { type: "longtext", max: 2000 },
  },
  offer: {
    company: { type: "text", max: 120 }, title: { type: "text", max: 160 }, amount: { type: "number", min: 0, maxValue: 10_000_000 },
    amountKind: { type: "enum", values: ["bruto", "neto"] }, payScheme: { type: "enum", values: PAY_SCHEMES },
    modality: { type: "enum", values: MODALITIES }, officeDays: { type: "number", min: 0, maxValue: 7 },
    commuteCost: { type: "number", min: 0, maxValue: 100_000 }, commuteMinutes: { type: "number", min: 0, maxValue: 600 },
    vouchers: { type: "number", min: 0, maxValue: 1_000_000 }, savingsFund: { type: "number", min: 0, maxValue: 1_000_000 },
    aguinaldoDays: { type: "number", min: 0, maxValue: 365 }, vacationDays: { type: "number", min: 0, maxValue: 60 },
    vacationPremium: { type: "number", min: 0, maxValue: 100 }, sgmm: { type: "bool" },
    variable: { type: "number", min: 0, maxValue: 10_000_000 }, other: { type: "longtext", max: 1000 },
    source: { type: "enum", values: DATA_SOURCES }, note: { type: "longtext", max: 2000 },
  },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function cleanValue(spec: FieldSpec, value: unknown): unknown {
  if (value === null || value === undefined || value === "") return undefined;
  switch (spec.type) {
    case "text": case "longtext": {
      if (typeof value !== "string") throw Error("INVALID_FIELD");
      const v = value.trim(); if (v.length > (spec.max ?? 200)) throw Error("FIELD_TOO_LONG"); return v || undefined;
    }
    case "url": {
      if (typeof value !== "string" || value.length > (spec.max ?? 500)) throw Error("INVALID_URL");
      let u: URL; try { u = new URL(value); } catch { throw Error("INVALID_URL"); } if (u.protocol !== "https:" && u.protocol !== "http:") throw Error("INVALID_URL"); return u.toString();
    }
    case "date": {
      if (typeof value !== "string" || !DATE.test(value) || Number.isNaN(Date.parse(value))) throw Error("INVALID_DATE"); return value;
    }
    case "number": {
      const n = typeof value === "string" ? Number(value) : value;
      if (typeof n !== "number" || !Number.isFinite(n) || n < (spec.min ?? -Infinity) || n > (spec.maxValue ?? Infinity)) throw Error("INVALID_NUMBER");
      return Math.round(n * 100) / 100;
    }
    case "bool": if (typeof value !== "boolean") throw Error("INVALID_BOOL"); return value;
    case "enum": if (typeof value !== "string" || !spec.values!.includes(value)) throw Error("INVALID_OPTION"); return value;
    case "list": {
      if (!Array.isArray(value) || value.length > (spec.max ?? 10)) throw Error("INVALID_LIST");
      const items = value.map(x => { if (typeof x !== "string") throw Error("INVALID_LIST"); return x.trim().slice(0, 80); }).filter(Boolean);
      return [...new Set(items)];
    }
  }
}

/** Keeps only known fields with valid values; unknown keys are rejected so payloads stay predictable. */
export function cleanFields(specs: Record<string, FieldSpec>, input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("INVALID_PAYLOAD");
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const spec = specs[key]; if (!spec) throw Error("UNKNOWN_FIELD");
    const v = cleanValue(spec, value); if (v !== undefined) out[key] = v;
  }
  return out;
}

export function cleanRecord(kind: unknown, data: unknown) {
  if (kind !== "vacancy" && kind !== "followup" && kind !== "offer") throw Error("INVALID_KIND");
  const clean = cleanFields(RECORD_FIELDS[kind], data);
  if (kind !== "offer" ? !clean.company && !clean.title : !clean.company) throw Error("COMPANY_REQUIRED");
  if (kind === "vacancy" && !clean.status) clean.status = "pending";
  return { kind, data: clean } as { kind: RecordKind; data: Record<string, unknown> };
}

export function stagesOf(profile: { stages?: unknown } | null | undefined): string[] {
  const s = Array.isArray(profile?.stages) ? (profile!.stages as unknown[]).filter((x): x is string => typeof x === "string" && x.length > 0) : [];
  return s.length >= 2 ? s : [...DEFAULT_STAGES];
}

export function daysBetween(fromIso: string, to: Date = new Date()) {
  const from = Date.parse(fromIso); if (Number.isNaN(from)) return null;
  return Math.floor((Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate()) - from) / 86_400_000);
}
export function isNewVacancy(publishedOn: unknown, today: Date = new Date()) {
  if (typeof publishedOn !== "string") return false; const d = daysBetween(publishedOn, today); return d !== null && d >= 0 && d <= NEW_VACANCY_DAYS;
}

/** A process needs the person to act when it is their turn, or the other side has been quiet past the reminder window. */
export function needsMove(f: { turn?: unknown; lastContact?: unknown; closed?: unknown }, remindDays = 5, today: Date = new Date()) {
  if (f.closed === true) return false;
  if (f.turn === "yo") return true;
  if (typeof f.lastContact !== "string") return false;
  const d = daysBetween(f.lastContact, today); return d !== null && d >= remindDays;
}

export function followupMessage(f: { contact?: unknown; title?: unknown; company?: unknown }, language: "es" | "en") {
  const name = typeof f.contact === "string" && f.contact ? f.contact.split(/\s+/)[0] : "";
  const title = typeof f.title === "string" && f.title ? f.title : language === "en" ? "the role" : "la vacante";
  const company = typeof f.company === "string" ? f.company : "";
  return language === "en"
    ? `Hi${name ? ` ${name}` : ""}, I hope you're well. I wanted to follow up on my application for ${title}${company ? ` at ${company}` : ""}. I'm still very interested and happy to share anything else you need. Thank you!`
    : `Hola${name ? ` ${name}` : ""}, espero que estés bien. Te escribo para dar seguimiento a mi postulación para ${title}${company ? ` en ${company}` : ""}. Sigo muy interesado(a) y con gusto comparto cualquier información adicional. ¡Gracias!`;
}

type Rec = { kind: RecordKind; data: Record<string, unknown>; created_at?: string };
/** Funnel from vacancies only (single source of truth for stages). */
export function funnel(records: readonly Rec[], stages: readonly string[]) {
  const applied = records.filter(r => r.kind === "vacancy" && r.data.status === "applied");
  const reached = (stage: string) => applied.filter(r => { const at = stages.indexOf(String(r.data.stage ?? stages[0])); return at >= stages.indexOf(stage); }).length;
  const responseDays = applied.map(r => typeof r.data.appliedOn === "string" && typeof r.data.respondedOn === "string" ? daysBetween(r.data.appliedOn, new Date(r.data.respondedOn + "T00:00:00Z")) : null).filter((d): d is number => d !== null && d >= 0);
  const byCv = new Map<string, { sent: number; answered: number }>();
  for (const r of applied) { const k = String(r.data.cvVersion ?? "Sin versión"); const v = byCv.get(k) ?? { sent: 0, answered: 0 }; v.sent++; if (r.data.respondedOn || stages.indexOf(String(r.data.stage ?? stages[0])) >= 1) v.answered++; byCv.set(k, v); }
  return {
    steps: stages.slice(0, 4).map(stage => ({ stage, count: reached(stage) })),
    avgResponseDays: responseDays.length ? Math.round(responseDays.reduce((a, b) => a + b, 0) / responseDays.length) : null,
    cv: [...byCv.entries()].map(([version, v]) => ({ version, ...v, rate: v.sent ? Math.round((v.answered / v.sent) * 100) : 0 })).sort((a, b) => b.rate - a.rate),
  };
}

export function appliedPace(records: readonly Rec[], today: Date = new Date()) {
  const days = records.filter(r => r.kind === "vacancy" && typeof r.data.appliedOn === "string").map(r => daysBetween(String(r.data.appliedOn), today)).filter((d): d is number => d !== null && d >= 0);
  return { today: days.filter(d => d === 0).length, week: days.filter(d => d < 7).length };
}

const CSV_COLUMNS: Record<RecordKind, string[]> = Object.fromEntries(Object.entries(RECORD_FIELDS).map(([k, v]) => [k, Object.keys(v)])) as Record<RecordKind, string[]>;
function csvCell(v: unknown) { const s = v === undefined || v === null ? "" : String(v); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; }
/** CSV backup: one section per collection. Formula-leading cells are neutralized. */
export function toCsv(records: readonly Rec[]) {
  return (Object.keys(CSV_COLUMNS) as RecordKind[]).map(kind => {
    const cols = CSV_COLUMNS[kind];
    const rows = records.filter(r => r.kind === kind).map(r => [kind, r.created_at ?? "", ...cols.map(c => r.data[c])].map(csvCell).join(","));
    return [["coleccion", "creado", ...cols].join(","), ...rows].join("\n");
  }).join("\n\n");
}
