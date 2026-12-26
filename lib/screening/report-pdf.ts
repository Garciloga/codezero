import "server-only";
/**
 * Background Screening report and metrics PDFs (pdfkit, Noto Sans so accents render correctly).
 * The report clearly separates confirmed / declared / pending / discrepant / inconclusive results
 * and never contains a hiring recommendation.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CHECK_LABEL, SOURCE_LABEL, STATE_LABEL } from "./labels";
import { RESULT_LABEL, WORKFLOW_LABEL } from "./model";
import { st } from "./i18n";

type Snap = {
  brand?: { name?: string; color?: string | null; footer?: string | null; whiteLabel?: boolean; demo?: boolean };
  caseRef?: string; version?: number; issuedAt?: string; country?: string; candidate?: string; role?: string; client?: string | null;
  externalRef?: string | null; outcome?: string; consentGrantedAt?: string | null; requestedAt?: string; scope?: string | null; limitations?: string | null;
  investigator?: string | null; qaReviewer?: string | null; qaReviewedAt?: string | null; issuer?: string | null; notice?: string; redacted?: boolean;
  checks?: { type: string; state: string; result: string; source?: string | null; sourceName?: string | null; consultedAt?: string | null; summary?: string | null; discrepancy?: string | null; validUntil?: string | null; checkedAt?: string | null }[];
  references?: { company: string; status: string; positionConfirmed?: string | null; datesConfirmed?: string | null; responsibilitiesConfirmed?: string | null; discrepancy?: string | null }[];
  evidence?: { checkType: string; docType?: string | null; review: string; sha256?: string | null }[];
};

const RESULT_COLOR: Record<string, string> = { confirmed: "#1E7B4A", declared: "#5B5F97", pending: "#8A6D00", discrepant: "#B3261E", inconclusive: "#6B6B6B", not_applicable: "#6B6B6B" };

async function doc() {
  // pdfkit is a server external package (next.config.ts); keep the literal specifier for the bundler.
  // @ts-expect-error pdfkit ships no type declarations
  const PDFDocument = (await import("pdfkit")).default;
  const d = new PDFDocument({ size: "A4", margin: 48, info: { Title: "Background Screening", Producer: "Garciloga" } });
  const font = readFileSync(join(process.cwd(), "assets", "attendance-fonts", "NotoSans-Regular.ttf"));
  d.registerFont("body", font);
  d.font("body");
  const chunks: Buffer[] = [];
  d.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>(res => d.on("end", () => res(Buffer.concat(chunks))));
  return { d, done };
}

export async function renderScreeningReport(snap: Snap, meta: { code: string; sha256: string; template: string; revoked: boolean; verifyUrl: string; locale: string }): Promise<Buffer> {
  const t = (v: string) => st(meta.locale, v);
  const { d, done } = await doc();
  const color = /^#[0-9a-f]{6}$/i.test(snap.brand?.color ?? "") ? snap.brand!.color! : "#1F3A5F";
  const date = (v?: string | null) => (v ? new Date(v).toLocaleDateString(meta.locale === "en" ? "en-US" : meta.locale === "pt" ? "pt-BR" : meta.locale === "fr" ? "fr-FR" : "es-MX") : "—");
  // Cover
  d.rect(0, 0, d.page.width, 140).fill(color);
  d.fillColor("#FFFFFF").fontSize(22).text(snap.brand?.name ?? "Background Screening", 48, 44);
  d.fontSize(12).text(t("Informe de verificación de antecedentes"), 48, 78);
  d.fontSize(9).text(`${t("Expediente")} ${snap.caseRef ?? ""} · v${snap.version ?? 1} · ${t("Código de autenticidad")}: ${meta.code}`, 48, 100);
  d.fillColor("#111111").moveDown(4);
  if (meta.revoked) d.fillColor("#B3261E").fontSize(14).text(t("INFORME REVOCADO: no debe utilizarse."), 48, 160).fillColor("#111111");
  if (snap.brand?.demo) d.fillColor("#B3261E").fontSize(12).text(t("DEMOSTRACIÓN: datos ficticios."), 48, 180).fillColor("#111111");
  if (snap.redacted) { d.fontSize(12).text(t("Los datos personales de este expediente fueron suprimidos conforme a la política de retención."), 48, 200); d.end(); return done; }
  d.y = 210;
  const row = (k: string, v: string | null | undefined) => { d.fontSize(10).fillColor("#555555").text(t(k), { continued: true }).fillColor("#111111").text(": " + (v || "—")); };
  row("Persona candidata", snap.candidate); row("Puesto", snap.role); row("Cliente", snap.client ?? ""); row("Referencia externa", snap.externalRef ?? "");
  row("País", snap.country); row("Fecha de solicitud", date(snap.requestedAt)); row("Consentimiento otorgado", date(snap.consentGrantedAt));
  row("Fecha de elaboración", date(snap.issuedAt)); row("Resultado del proceso", t(WORKFLOW_LABEL[snap.outcome ?? ""] ?? snap.outcome ?? ""));
  row("Responsable de investigación", snap.investigator ?? ""); row("Responsable de revisión", snap.qaReviewer ?? "");
  row("Aprobación", `${snap.issuer ?? ""} · ${date(snap.qaReviewedAt ?? snap.issuedAt)}`);
  d.moveDown();
  d.fontSize(13).fillColor(color).text(t("Alcance"));
  d.fontSize(10).fillColor("#111111").text(snap.scope || t("Verificaciones listadas a continuación, realizadas con el consentimiento de la persona candidata."));
  d.moveDown(0.5);
  d.fontSize(13).fillColor(color).text(t("Leyenda de resultados"));
  for (const k of ["confirmed", "declared", "pending", "discrepant", "inconclusive"]) d.fontSize(9).fillColor(RESULT_COLOR[k]).text("■ " + t(RESULT_LABEL[k]));
  d.addPage();
  d.fontSize(15).fillColor(color).text(t("Verificaciones realizadas"));
  for (const c of snap.checks ?? []) {
    if (d.y > 720) d.addPage();
    d.moveDown(0.6).fontSize(11).fillColor("#111111").text(t(CHECK_LABEL[c.type] ?? c.type), { continued: true })
      .fillColor(RESULT_COLOR[c.result] ?? "#111111").text("  [" + t(RESULT_LABEL[c.result] ?? c.result) + "]");
    d.fontSize(9).fillColor("#444444").text(`${t("Estado")}: ${t(STATE_LABEL[c.state] ?? c.state)} · ${t("Fuente")}: ${c.source ? t(SOURCE_LABEL[c.source] ?? c.source) : "—"}${c.sourceName ? " (" + c.sourceName + ")" : ""} · ${t("Fecha de consulta")}: ${date(c.consultedAt ?? c.checkedAt)}${c.validUntil ? " · " + t("Vigencia") + ": " + c.validUntil : ""}`);
    if (c.summary) d.fillColor("#111111").text(c.summary);
    if (c.discrepancy) d.fillColor("#B3261E").text(t("Discrepancia") + ": " + c.discrepancy);
  }
  if (snap.references?.length) {
    d.moveDown().fontSize(15).fillColor(color).text(t("Referencias laborales"));
    for (const r of snap.references) {
      d.fontSize(10).fillColor("#111111").text(`${r.company} · ${t("Puesto confirmado")}: ${r.positionConfirmed ?? "—"} · ${t("Fechas confirmadas")}: ${r.datesConfirmed ?? "—"} · ${t("Responsabilidades confirmadas")}: ${r.responsibilitiesConfirmed ?? "—"}`);
      if (r.discrepancy) d.fillColor("#B3261E").text(t("Discrepancia") + ": " + r.discrepancy);
    }
  }
  if (snap.evidence?.length) {
    d.moveDown().fontSize(15).fillColor(color).text(t("Evidencias autorizadas"));
    for (const e of snap.evidence) d.fontSize(9).fillColor("#444444").text(`${t(CHECK_LABEL[e.checkType] ?? e.checkType)} · ${e.docType ?? "—"} · SHA-256 ${e.sha256?.slice(0, 16) ?? "—"}…`);
  }
  d.moveDown().fontSize(15).fillColor(color).text(t("Limitaciones"));
  d.fontSize(10).fillColor("#111111").text(snap.limitations || t("La verificación se limita a la información y fuentes indicadas. La validación estructural de documentos no equivale a una autenticación oficial."));
  d.moveDown().fontSize(9).fillColor("#555555").text(t(snap.notice ?? "Este informe documenta verificaciones realizadas por personas con el consentimiento de la persona candidata. No constituye una recomendación de contratación ni de rechazo."));
  d.moveDown().text(`${t("Verifica la autenticidad en")} ${meta.verifyUrl} · SHA-256 ${meta.sha256}`);
  if (snap.brand?.footer) d.moveDown().text(snap.brand.footer);
  if (!snap.brand?.whiteLabel && meta.template !== "white_label") d.moveDown().fontSize(8).text("Garciloga · Background Screening");
  d.end();
  return done;
}

export async function renderMetricsPdf(title: string, rows: [string, string][]): Promise<Buffer> {
  const { d, done } = await doc();
  d.fontSize(18).fillColor("#1F3A5F").text(title).moveDown();
  for (const [k, v] of rows) { if (d.y > 760) d.addPage(); d.fontSize(10).fillColor("#111111").text(`${k}: ${v}`); }
  d.end();
  return done;
}
