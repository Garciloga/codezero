/** Approved development catalog. MXN minor units, exclusive of configurable IVA. */
export const CATALOG_VERSION = 'talent-2026-11-02';
export const HEADHUNTING = {
  essential: { name: 'Talent Essential', bps: 1200, minimum: 1800000, warrantyDays: 30 },
  professional: { name: 'Talent Professional', bps: 1800, minimum: 3000000, warrantyDays: 60 },
  executive: { name: 'Talent Executive', bps: 2500, minimum: 6000000, warrantyDays: 90 },
} as const;
export const PLANS = {
  desk: { name: 'Talent Desk', enterprise: 99000, standalone: 249000, vacancies: 2, users: 2, profiles: 100, scorecards: 10 },
  growth: { name: 'Talent Growth', enterprise: 299000, standalone: 499000, vacancies: 8, users: 6, profiles: 500, scorecards: 40 },
  scale: { name: 'Talent Scale', enterprise: 799000, standalone: 1299000, vacancies: 30, users: 20, profiles: 2000, scorecards: 150 },
} as const;
export const SERVICES = {
  scorecard: { name: 'Evaluación documental y scorecard', cents: 99000, from: false },
  roleplay: { name: 'Roleplay y reporte revisado', cents: 249000, from: false },
  assessment: { name: 'Assessment profundo', cents: 499000, from: false },
  executive_panel: { name: 'Assessment ejecutivo', cents: 990000, from: true },
  vacancy_design: { name: 'Diseño de vacante', cents: 790000, from: false },
  advisory: { name: 'Consultoría de contratación', cents: 1990000, from: true },
  employer_brand: { name: 'Employer Brand Studio', cents: 590000, from: true },
  salary_benchmark: { name: 'Benchmark salarial', cents: 490000, from: true },
  onboarding: { name: 'Onboarding 30/60/90', cents: 490000, from: false },
  outcomes: { name: 'Talent Outcomes 30/60/90', cents: 590000, from: false },
} as const;
export const RPO = {
  boutique: { monthly: 1990000, months: 3, vacancies: 2, successBps: 900 },
  growth: { monthly: 4490000, months: 3, vacancies: 5, successBps: 700 },
  enterprise: { monthly: null, months: 3, vacancies: null, successBps: null },
} as const;
export const MODULES = ['search', 'assessment', 'intelligence', 'development', 'advisory', 'success'] as const;
export type Plan = keyof typeof PLANS;
export type Channel = 'enterprise' | 'standalone';
export type Tier = keyof typeof HEADHUNTING;
export type Service = keyof typeof SERVICES;

export function integer(n: number, max = 100_000_000_000): number {
  if (!Number.isSafeInteger(n) || n < 0 || n > max) throw Error('INVALID_AMOUNT');
  return n;
}
export function ratio(n: number, numerator: number, denominator = 10000): number {
  integer(n); integer(numerator); integer(denominator);
  if (!denominator) throw Error('INVALID_RATIO');
  return integer(Number((BigInt(n) * BigInt(numerator) + BigInt(Math.floor(denominator / 2))) / BigInt(denominator)));
}
export function subscriptionPrice(plan: Plan, channel: Channel, interval: 'month' | 'year') {
  if (!PLANS[plan] || !['enterprise', 'standalone'].includes(channel) || !['month', 'year'].includes(interval)) throw Error('INVALID_PLAN');
  return interval === 'month' ? PLANS[plan][channel] : ratio(PLANS[plan][channel] * 12, 8500);
}
/** Separate Products for each plan/channel; separate monthly and annual Prices. No live IDs. */
export function stripeCatalog() {
  return (Object.keys(PLANS) as Plan[]).flatMap(plan => (['enterprise', 'standalone'] as Channel[]).map(channel => ({
    key: `talent_${channel}_${plan}`, name: `${PLANS[plan].name} (${channel})`,
    prices: (['month', 'year'] as const).map(interval => ({ key: `talent_${channel}_${plan}_${interval}`, currency: 'mxn' as const, interval, unit_amount: subscriptionPrice(plan, channel, interval) })),
  })));
}
