/** Mis oportunidades · gross-to-net estimator (Mexico). ESTIMATE ONLY, not tax advice.
 * Every yearly parameter lives in TAX_YEAR so it is updated once a year in a single place. */

export const TAX_YEAR = {
  year: 2026,
  /** Verify on each update; values marked "confirmar" were carried from the last published table. */
  notes: [
    "Tarifa mensual de ISR (Anexo 8 RMF): misma tabla vigente desde 2023; confirmar si el SAT la actualiza para 2026.",
    "Subsidio para el empleo: monto mensual y tope de ingreso tomados del decreto vigente; confirmar el porcentaje de UMA de 2026.",
    "Cuotas obreras del IMSS: aproximación de ramos de cuota fija sobre el salario; no incluye excedente de 3 UMA ni topes.",
    "Honorarios y RESICO: retenciones cuando el cliente es persona moral; el pago real depende de tus deducciones y declaraciones.",
  ],
  isrMonthly: [
    [0.01, 0, 1.92], [746.05, 14.32, 6.4], [6332.06, 371.83, 10.88], [11128.02, 893.63, 16], [12935.83, 1182.88, 17.92],
    [15487.72, 1640.18, 21.36], [31236.5, 5004.12, 23.52], [49233.01, 9236.89, 30], [93993.91, 22665.17, 32],
    [125325.21, 32691.18, 34], [375975.62, 117912.32, 35],
  ] as const,
  employmentSubsidy: { monthly: 474.65, incomeCap: 10171 },
  imssEmployeeRate: 0.02375,
  resicoMonthly: [[25000, 1], [50000, 1.1], [83333.33, 1.5], [208333.33, 2], [291666.67, 2.5]] as const,
  iva: 0.16,
  ivaWithholdingShare: 2 / 3,
  isrHonorariosWithholding: 0.1,
  isrResicoWithholding: 0.0125,
  weeksPerMonth: 4.33,
} as const;

export type PayScheme = "nomina" | "honorarios" | "resico";
const r2 = (n: number) => Math.round(n * 100) / 100;

export function isrMonthly(taxable: number) {
  if (!(taxable > 0)) return 0;
  const row = [...TAX_YEAR.isrMonthly].reverse().find(([lower]) => taxable >= lower)!;
  return r2(row[1] + (taxable - row[0]) * (row[2] / 100));
}

export function resicoRate(monthlyIncome: number) {
  const row = TAX_YEAR.resicoMonthly.find(([upper]) => monthlyIncome <= upper);
  return row ? row[1] / 100 : null; // null: above RESICO limit
}

export type NetBreakdown = { scheme: PayScheme; gross: number; isr: number; imss: number; subsidy: number; ivaCharged: number; ivaWithheld: number; isrWithheld: number; net: number; warning?: string };

/** Monthly net from gross. `deductions` only applies to honorarios (régimen general). */
export function grossToNet(gross: number, scheme: PayScheme, opts: { deductions?: number; clientIsCompany?: boolean } = {}): NetBreakdown {
  const g = Math.max(0, gross);
  if (scheme === "nomina") {
    const isr = isrMonthly(g);
    const subsidy = g <= TAX_YEAR.employmentSubsidy.incomeCap ? Math.min(TAX_YEAR.employmentSubsidy.monthly, isr) : 0;
    const imss = r2(g * TAX_YEAR.imssEmployeeRate);
    return { scheme, gross: g, isr, imss, subsidy, ivaCharged: 0, ivaWithheld: 0, isrWithheld: 0, net: r2(g - isr + subsidy - imss) };
  }
  const company = opts.clientIsCompany !== false;
  const ivaCharged = r2(g * TAX_YEAR.iva);
  const ivaWithheld = company ? r2(ivaCharged * TAX_YEAR.ivaWithholdingShare) : 0;
  if (scheme === "honorarios") {
    const isr = isrMonthly(Math.max(0, g - (opts.deductions ?? 0)));
    const isrWithheld = company ? r2(g * TAX_YEAR.isrHonorariosWithholding) : 0;
    // Net to keep: gross minus total ISR; IVA collected is passed to SAT (minus what the client already withheld).
    return { scheme, gross: g, isr, imss: 0, subsidy: 0, ivaCharged, ivaWithheld, isrWithheld, net: r2(g - isr) };
  }
  const rate = resicoRate(g);
  if (rate === null) return { ...grossToNet(g, "honorarios", opts), scheme, warning: "Tu ingreso supera el límite de RESICO; se estimó como honorarios." };
  const isr = r2(g * rate);
  const isrWithheld = company ? r2(g * TAX_YEAR.isrResicoWithholding) : 0;
  return { scheme, gross: g, isr, imss: 0, subsidy: 0, ivaCharged, ivaWithheld, isrWithheld, net: r2(g - isr) };
}

/** Inverse by bisection: gross needed for a target net. */
export function netToGross(net: number, scheme: PayScheme, opts: { deductions?: number } = {}) {
  let lo = 0, hi = Math.max(1, net) * 2.5;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (grossToNet(mid, scheme, opts).net < net) lo = mid; else hi = mid; }
  return r2(hi);
}

export type OfferLike = {
  amount?: number; amountKind?: "bruto" | "neto"; payScheme?: PayScheme; modality?: string; officeDays?: number;
  commuteCost?: number; vouchers?: number; savingsFund?: number; aguinaldoDays?: number; vacationDays?: number;
  vacationPremium?: number; variable?: number;
};

/** "¿Cuánto te queda al mes?": net pay + monthly value of benefits − commute. Returns the assumptions it made. */
export function monthlyTakeHome(o: OfferLike) {
  const assumptions: string[] = [];
  const scheme: PayScheme = o.payScheme ?? "nomina";
  if (!o.payScheme) assumptions.push("Se asumió pago por nómina; si es por honorarios o RESICO, el neto cambia.");
  const amount = o.amount ?? 0;
  const net = o.amountKind === "neto" ? amount : grossToNet(amount, scheme).net;
  if (!o.amountKind) assumptions.push("Se asumió que el monto es bruto.");
  const daily = (o.amountKind === "neto" ? netToGross(amount, scheme) : amount) / 30;
  const aguinaldo = scheme === "nomina" ? (daily * (o.aguinaldoDays ?? 15)) / 12 : 0;
  if (scheme === "nomina" && o.aguinaldoDays === undefined) assumptions.push("Aguinaldo de ley: 15 días.");
  const premium = scheme === "nomina" ? (daily * (o.vacationDays ?? 12) * ((o.vacationPremium ?? 25) / 100)) / 12 : 0;
  const officeDays = o.modality === "remoto" ? 0 : o.officeDays ?? (o.modality === "presencial" ? 5 : 0);
  const commute = (o.commuteCost ?? 0) * officeDays * TAX_YEAR.weeksPerMonth;
  const total = net + (o.vouchers ?? 0) + (o.savingsFund ?? 0) + (o.variable ?? 0) + aguinaldo + premium - commute;
  return { net: r2(net), aguinaldo: r2(aguinaldo), premium: r2(premium), commute: r2(commute), total: r2(total), assumptions };
}
