import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { screeningEnabled } from "../../../lib/screening/feature";
import { createServerSupabase } from "../../../lib/supabase-server";
import s from "../../desempeno/desempeno.module.css";
import shell from "../../retro/public-shell.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Public authenticity check: confirms a code exists and shows its integrity hash; never personal data. */
export default async function VerifyReportPage({ params }: { params: Promise<{ code: string }> }) {
  if (!screeningEnabled()) notFound();
  const { code } = await params;
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("screening_report_verify", { p_code: decodeURIComponent(code ?? "").slice(0, 20) });
  const r = data as { issuer: string; caseRef: string; version: number; issuedAt: string; sha256: string; revoked: boolean; redacted: boolean } | null;
  return (
    <div className={shell.shell}>
      <main className={`${s.page} ${s.narrow}`}>
        <header className={s.hero}>
          <p className={s.eyebrow}>{t("Verificación de autenticidad")}</p>
          <header className="gx-heading"><h1>{r ? (r.revoked ? t("Informe revocado") : t("Informe auténtico")) : t("Código no encontrado")}</h1></header>
        </header>
        <section className={s.panel}>
          {r ? (
            <ul>
              <li>{t("Emisor")}: {r.issuer}</li>
              <li>{t("Expediente")}: {r.caseRef} · v{r.version}</li>
              <li>{t("Fecha de emisión")}: {new Date(r.issuedAt).toLocaleDateString()}</li>
              <li>SHA-256: <span className={s.num} style={{ wordBreak: "break-all" }}>{r.sha256}</span></li>
              {r.revoked && <li className={s.danger}>{t("El emisor revocó este informe: no debe utilizarse.")}</li>}
              {r.redacted && <li>{t("Los datos personales de este expediente fueron suprimidos conforme a la política de retención.")}</li>}
            </ul>
          ) : <p>{t("Revisa que el código tenga el formato GS-XXXX-XXXX-XXXX.")}</p>}
          <p className={s.muted}>{t("Esta página confirma la existencia e integridad del informe; no muestra datos de la persona investigada.")}</p>
        </section>
      </main>
    </div>
  );
}
