/**
 * Service 360° telephony planning (Twilio Voice). Pure functions: business
 * hours, IVR menu to TwiML, agent selection, recording consent and per-org cost
 * limits. Nothing here places a call; call control endpoints require Twilio
 * sandbox credentials and remain an external dependency.
 */
export type WeeklyHours = { timeZone: string; days: Partial<Record<0 | 1 | 2 | 3 | 4 | 5 | 6, { open: string; close: string }>>; closedDates?: string[] };

function localParts(date: Date, timeZone: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    .formatToParts(date).map((part) => [part.type, part.value]));
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
  return { weekday, isoDate: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}
const toMinutes = (value: string) => { const [h, m] = value.split(":").map(Number); return h * 60 + m; };

export function isWithinBusinessHours(hours: WeeklyHours, at = new Date()) {
  const { weekday, isoDate, minutes } = localParts(at, hours.timeZone);
  if (hours.closedDates?.includes(isoDate)) return false;
  const day = hours.days[weekday];
  return !!day && minutes >= toMinutes(day.open) && minutes < toMinutes(day.close);
}

export type IvrOption = { digit: string; label: string; departmentId: string };
export type IvrConfig = { greeting: string; options: IvrOption[]; language: "es-MX" | "en-US" | "pt-BR" | "fr-FR"; recordingNotice?: string; afterHoursMessage: string };

const xml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function validateIvr(config: IvrConfig) {
  const digits = config.options.map((option) => option.digit);
  return config.options.length > 0 && config.options.length <= 9 && new Set(digits).size === digits.length &&
    digits.every((digit) => /^[1-9]$/.test(digit)) && config.greeting.trim().length > 0 && config.greeting.length <= 500;
}

/** TwiML for the entry menu. The recording notice is played before any recording starts (consent). */
export function renderIvrTwiml(config: IvrConfig, actionUrl: string, open: boolean) {
  if (!validateIvr(config) || !/^https:\/\//.test(actionUrl)) throw new Error("invalid_ivr");
  const say = (text: string) => `<Say language="${config.language}">${xml(text)}</Say>`;
  if (!open) return `<?xml version="1.0" encoding="UTF-8"?><Response>${say(config.afterHoursMessage)}<Hangup/></Response>`;
  const menu = config.options.map((option) => `${option.digit}: ${option.label}.`).join(" ");
  const notice = config.recordingNotice ? say(config.recordingNotice) : "";
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${notice}<Gather input="dtmf" numDigits="1" timeout="6" action="${xml(actionUrl)}" method="POST">${say(config.greeting)}${say(menu)}</Gather>${say(config.afterHoursMessage)}</Response>`;
}

export type VoiceAgent = { id: string; departmentIds: string[]; skills: string[]; languages: string[]; available: boolean; activeCalls: number; maxCalls: number; lastCallEndedAt?: number };
export type CallNeed = { departmentId: string; language?: string; skills?: string[] };

/** Picks an eligible agent: department + availability + capacity, then skills/language match, then longest idle. */
export function selectVoiceAgent(agents: VoiceAgent[], need: CallNeed): VoiceAgent | null {
  const eligible = agents.filter((agent) => agent.available && agent.activeCalls < agent.maxCalls && agent.departmentIds.includes(need.departmentId) &&
    (!need.language || agent.languages.includes(need.language)));
  const score = (agent: VoiceAgent) => (need.skills ?? []).filter((skill) => agent.skills.includes(skill)).length;
  return eligible.sort((a, b) => score(b) - score(a) || (a.lastCallEndedAt ?? 0) - (b.lastCallEndedAt ?? 0) || a.id.localeCompare(b.id))[0] ?? null;
}

/** Recording is allowed only when the notice was played and the caller did not opt out (and the org enabled it). */
export function canRecordCall(input: { orgRecordingEnabled: boolean; noticePlayed: boolean; callerOptedOut: boolean }) {
  return input.orgRecordingEnabled && input.noticePlayed && !input.callerOptedOut;
}

export type VoiceBudget = { monthlyLimitCents: number; spentCents: number; maxConcurrentCalls: number; activeCalls: number };
/** Blocks new outbound calls/callbacks when either the cost or concurrency limit would be exceeded. */
export function voiceBudgetDecision(budget: VoiceBudget, estimatedCostCents: number): "allowed" | "cost_limit" | "concurrency_limit" {
  if (budget.activeCalls >= budget.maxConcurrentCalls) return "concurrency_limit";
  if (budget.spentCents + Math.max(0, estimatedCostCents) > budget.monthlyLimitCents) return "cost_limit";
  return "allowed";
}

/** Missed call = inbound, not answered by an agent; callback deadline follows next opening if after hours. */
export function isMissedCall(call: { direction: "inbound" | "outbound"; outcome: string }) {
  return call.direction === "inbound" && ["no-answer", "busy", "failed", "canceled", "abandoned"].includes(call.outcome);
}
