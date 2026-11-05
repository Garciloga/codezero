/**
 * Garciloga Time Tracking — tipos de dominio compartidos por el motor, la API y las pruebas.
 * Módulo puro: sin dependencias de servidor, ejecutable con `node --experimental-strip-types`.
 */

export const PUNCH_TYPES = ["CLOCK_IN", "BREAK_START", "BREAK_END", "JOB_SWITCH", "CLOCK_OUT"] as const;
export type PunchType = (typeof PUNCH_TYPES)[number];

export const SESSION_STATES = ["OUT_OF_SHIFT", "WORKING", "ON_BREAK", "ON_MEAL", "COMPLETED", "AUTO_CLOSED_ANOMALY"] as const;
export type SessionState = (typeof SESSION_STATES)[number];

export type BreakKind = "PAID_REST" | "UNPAID_MEAL";

export const PAY_BUCKETS = [
  "REGULAR", "OVERTIME_150", "OVERTIME_200", "OVERTIME_300", "NIGHT_DIFFERENTIAL", "SUNDAY_PREMIUM",
  "HOLIDAY_WORKED", "PAID_BREAK", "UNPAID_MEAL_DEDUCTION", "TARDINESS_DEDUCTION", "COMP_TIME_ACCRUED",
] as const;
export type PayBucket = (typeof PAY_BUCKETS)[number];

export const EXCEPTION_TYPES = [
  "LATE_ARRIVAL", "EARLY_DEPARTURE", "EARLY_CLOCK_IN", "LATE_CLOCK_OUT", "OUTSIDE_GEOFENCE", "MISSING_CLOCK_OUT",
  "UNAPPROVED_OVERTIME", "SHORT_MEAL_BREAK", "LONG_BREAK", "MISSING_MEAL_BREAK", "BREAK_OUTSIDE_WINDOW",
  "REST_PERIOD_VIOLATION_BETWEEN_SHIFTS", "BIOMETRIC_MISMATCH", "ATTESTATION_ALERT", "MOCK_LOCATION",
  "CLOCK_TAMPERING", "MAX_DAILY_HOURS_EXCEEDED", "WEEKLY_CAP_EXCEEDED", "AUTO_CLOSED_SHIFT", "INVALID_SEQUENCE",
  "TARDINESS_ACCUMULATION_ABSENCE", "LEAVE_WORK_OVERLAP", "LEAVE_SPLIT_SHIFT_REVIEW",
] as const;
export type ExceptionType = (typeof EXCEPTION_TYPES)[number];
export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export const RESOLUTION_STATES = ["PENDING", "APPROVED_PAID", "APPROVED_UNPAID", "REJECTED", "EXCUSED"] as const;
export type ResolutionState = (typeof RESOLUTION_STATES)[number];

export type VerificationMode = "REQUIRED_STRICT_BLOCK" | "SOFT_WARN_AND_FLAG" | "DISABLED";
export type RoundingInterval = "NONE" | "5_MIN" | "6_MIN_TENTH_HOUR" | "10_MIN" | "15_MIN" | "30_MIN";
export type RoundingDirection = "NEAREST_SYMMETRIC" | "ALWAYS_FAVOR_EMPLOYEE" | "ALWAYS_FAVOR_EMPLOYER";
export type RoundingRule = { interval: RoundingInterval; direction: RoundingDirection };

// ---------------- Política ----------------
export type WorkScheduleRules = {
  type: "FIXED" | "ROTATING" | "FLEXIBLE_DAILY" | "FLEXIBLE_WEEKLY" | "OPEN";
  targetDailyMinutes: number;
  targetWeeklyMinutes: number;
  /** 0 = domingo … 6 = sábado (hora local del empleado). */
  workDays: number[];
  /** Jornada máxima legal por tipo (LFT art. 61: 8h diurna, 7h nocturna, 7.5h mixta). */
  maxDailyMinutes: { DAY: number; NIGHT: number; MIXED: number };
};
export type PunchWindowRules = {
  earlyClockInLimitMins: number;
  earlyClockInAction: "BLOCK" | "ALLOW_UNPAID_UNTIL_SHIFT_START" | "ALLOW_AND_PAY";
  lateClockOutLimitMins: number;
};
export type GracePeriodRules = {
  gracePeriodMins: number;
  minorTardinessMins: number;
  majorTardinessMins: number;
  /** Llegar con este retraso o más = falta automática (0 = desactivado). */
  absenceAfterMins: number;
  /** Descontar los minutos de retraso que excedan la tolerancia. */
  deductLateMinutes: boolean;
  accumulation: { tardiesPerPeriod: number; action: "NONE" | "UNJUSTIFIED_ABSENCE" | "DEDUCT_MINUTES"; deductMinutes: number };
  earlyDepartureGraceMins: number;
};
export type RoundingRules = { clockIn: RoundingRule; clockOut: RoundingRule; breaks: RoundingRule };
export type BreakTypeRule = {
  code: string;
  kind: BreakKind;
  minMinutes: number;
  maxMinutes: number;
  /** Ventana permitida para iniciarlo, en minutos desde el inicio del turno. */
  windowStartAfterMins: number;
  windowEndAfterMins: number;
  required: boolean;
  /** Solo exigible cuando la jornada trabajada supera este umbral. */
  requiredAfterWorkedMins: number;
  lockoutEarlyReturn: boolean;
  autoDeductIfMissing: boolean;
};
export type BreakMealRules = { types: BreakTypeRule[] };
export type OvertimeRules = {
  regime: "MX_LFT" | "US_FLSA" | "EU_WTD" | "CUSTOM";
  /** Minutos diarios después de los cuales inicia el tiempo extra (null = usar maxDailyMinutes por tipo de jornada). */
  dailyThresholdMinutes: number | null;
  weeklyThresholdMinutes: number | null;
  /** MX LFT art. 66/68: 3h diarias, 3 veces por semana, 9h semanales al doble; el excedente al triple. */
  mxDoubleWeeklyCapMinutes: number;
  mxDoubleDailyCapMinutes: number;
  mxDoubleMaxDaysPerWeek: number;
  /** CUSTOM / estados con regla diaria (p. ej. California): tramos diarios. */
  dailyTiers: { afterMinutes: number; bucket: "OVERTIME_150" | "OVERTIME_200" | "OVERTIME_300" }[];
  weeklyBucket: "OVERTIME_150" | "OVERTIME_200";
  /** EU WTD: tope semanal (promedio), solo genera excepción. */
  weeklyHardCapMinutes: number | null;
  requirePreApproval: boolean;
  unapprovedBehavior: "FLAG_EXCEPTION" | "CAP_AT_SCHEDULED" | "PAY_AND_WARN";
};
export type ShiftDifferentialRules = {
  night: { enabled: boolean; startLocal: string; endLocal: string; mode: "PERCENT" | "FIXED_PER_HOUR"; percent: number; fixedCentsPerHour: number };
  sundayPremiumPct: number;
  /** Pago adicional sobre el salario ordinario por hora trabajada en festivo (MX: 200 → total 300%). */
  holidayWorkedExtraPct: number;
  holidayCalendarId: string | null;
};
export type CompTimeBankRules = { enabled: boolean; conversionFactor: number; maxBalanceMinutes: number; expiryDays: number; onExpiry: "PAYOUT" | "FORFEIT" };
export type ExceptionRules = { autoClockOutAfterHours: number; maxMonthlyCorrectionRequests: number };
export type VerificationRules = {
  gps: VerificationMode; ip: VerificationMode; wifi: VerificationMode; biometric: VerificationMode;
  livenessScoreThreshold: number; blockMockLocations: boolean; blockJailbroken: boolean;
  maxGpsAccuracyMeters: number;
  /** Tolerancia entre reloj de pared y uptime monotónico antes de marcar manipulación. */
  clockSkewToleranceSeconds: number;
  maxOfflineAgeHours: number;
};
export type RestPeriodRules = { minHoursBetweenShifts: number; action: "BLOCK" | "WARN" | "DISABLED" };

export type AttendancePolicy = {
  workSchedule: WorkScheduleRules;
  punchWindow: PunchWindowRules;
  gracePeriod: GracePeriodRules;
  rounding: RoundingRules;
  breakMeal: BreakMealRules;
  overtime: OvertimeRules;
  shiftDifferential: ShiftDifferentialRules;
  compTimeBank: CompTimeBankRules;
  exceptions: ExceptionRules;
  verification: VerificationRules;
  restPeriod: RestPeriodRules;
};
export type PolicyRuleGroup = keyof AttendancePolicy;
export type PolicyPatch = { [K in PolicyRuleGroup]?: Partial<AttendancePolicy[K]> };

// ---------------- Captura ----------------
export type GeoPoint = { lat: number; lng: number; accuracyMeters?: number };
export type Geofence =
  | { id: string; kind: "CIRCLE"; center: { lat: number; lng: number }; radiusMeters: number; wifiBssids?: string[]; ipCidrs?: string[] }
  | { id: string; kind: "POLYGON"; polygon: [number, number][] /* [lng,lat] GeoJSON */; wifiBssids?: string[]; ipCidrs?: string[] };

export type AttestationResponses = { tookAllBreaks?: boolean; injuryOrIncident?: boolean; workedOffClock?: boolean; comment?: string };

export type RawPunch = {
  id: string;
  clientPunchId: string;
  type: PunchType;
  /** Hora del dispositivo (ISO UTC). */
  recordedAtUtc: string;
  /** Hora del servidor (ISO UTC). */
  receivedAtUtc: string;
  timezoneOffsetMinutes: number;
  ianaTimezone: string;
  breakKind?: BreakKind;
  breakCode?: string;
  projectId?: string | null;
  taskId?: string | null;
  costCenterId?: string | null;
  isBillable?: boolean;
  geo?: GeoPoint | null;
  wifiBssid?: string | null;
  ipAddress?: string | null;
  isOfflineSync: boolean;
  monotonicUptimeMs?: number | null;
  deviceBootId?: string | null;
  isMockLocation?: boolean;
  isJailbroken?: boolean;
  livenessScore?: number | null;
  biometricMatch?: boolean | null;
  attestation?: AttestationResponses | null;
  /** Banderas que ya calculó la captura (geocerca, manipulación, etc.). */
  flags?: ExceptionType[];
};

export type ScheduledShift = { id: string; startUtc: string; endUtc: string; expectedBreakMinutes: number; isCritical?: boolean; branchId?: string | null; role?: string | null };

export type WeekToDate = {
  /** Minutos trabajados en la semana laboral ANTES de este día. */
  workedMinutes: number;
  /** Minutos ya pagados como extra (todos los tramos) en la semana. */
  overtimeMinutes: number;
  /** MX: minutos al doble ya usados en la semana y días con extra. */
  doubleMinutesUsed: number;
  daysWithOvertime: number;
};

export type CalcInput = {
  employeeId: string;
  sessionId: string;
  timezone: string;
  punches: RawPunch[];
  shift: ScheduledShift | null;
  /** Approved, minute-precise Time Off coverage (read only; never changes pay hours). */
  approvedLeaveIntervals?: Array<{startUtc:string;endUtc:string}>;
  policy: AttendancePolicy;
  /** Fechas locales YYYY-MM-DD del calendario de festivos aplicable. */
  holidays: string[];
  weekToDate: WeekToDate;
  overtimePreApprovedMinutes: number;
  overtimeDestination: "PAY" | "COMP_BANK";
  compBankBalanceMinutes: number;
  previousClockOutUtc: string | null;
  hourlyRateCents: number | null;
  /** Momento del cálculo (para auto-cierre de turnos abiertos). */
  nowUtc: string;
};

export type BucketLine = { bucket: PayBucket; minutes: number; multiplier: number; amountCents: number | null; projectId?: string | null };
export type ExceptionDraft = { type: ExceptionType; severity: Severity; occurredAtUtc: string; detail: Record<string, unknown>; blocksAutoApproval?: boolean };
export type Allocation = { projectId: string | null; taskId: string | null; costCenterId: string | null; isBillable: boolean; minutes: number };

export type CalcResult = {
  employeeId: string;
  sessionId: string;
  workDateLocal: string;
  dayType: "DAY" | "NIGHT" | "MIXED";
  finalState: SessionState;
  effectiveStartUtc: string | null;
  effectiveEndUtc: string | null;
  workedMinutes: number;
  regularMinutes: number;
  overtimeMinutes: number;
  buckets: BucketLine[];
  exceptions: ExceptionDraft[];
  allocations: Allocation[];
  compTimeAccruedMinutes: number;
  totalAmountCents: number | null;
  trace: string[];
};
