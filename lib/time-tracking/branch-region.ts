/** Normalize optional branch region codes without guessing a country or subdivision. */
export function normalizeBranchRegion(input: string): string | null | undefined {
  const value = input.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s*-\s*/g, "-").replace(/\s+/g, " ");
  if (!value) return null;
  if (["CDMX", "MX-CDMX", "CIUDAD DE MEXICO", "MEXICO CITY", "DISTRITO FEDERAL", "MX-DF", "DF", "D.F."].includes(value)) return "MX-CMX";
  if (value === "MEXICO") return "MX";
  const code = value.replace(/^([A-Z]{2})[ _]([A-Z0-9]{1,3})$/, "$1-$2");
  return /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/.test(code) ? code : undefined;
}
