import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { screeningEnabled, TOKEN_RE } from "../../../lib/screening/feature";
import { CHECK_LABEL } from "../../../lib/screening/labels";
import { DECLARATION_FIELDS, DECLARATION_LABEL, PRIVACY_KINDS, PRIVACY_LABEL, REVIEW_LABEL, RESULT_CLASS, RESULT_LABEL, WORKFLOW_LABEL } from "../../../lib/screening/model";
import { createServerSupabase } from "../../../lib/supabase-server";
import { ConsentActions } from "./consent-actions";
import { CandidateUpload } from "./candidate-upload";
import { ActionButton, ActionForm } from "../../screening/ui";
import { candidateClarificationAction, candidateDeclarationAction, candidatePrivacyAction, candidateWithdrawDeclarationAction } from "./portal-actions";
import s from "../../desempeno/desempeno.module.css";
import shell from "../../retro/public-shell.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

type Preview = { organization: string; role: string; purpose: string; consentState: string; status: string; expiresAt: string; warning: string } | null;
type Portal = {
  brand: { name: string; color: string | null }; role: string; workflowStatus: string; canEdit: boolean;
  checks: { type: string; state: string }[];
  declarations: { id: string; kind: string; data: Record<string, string>; status: string; source: string }[];
  clarifications: { id: string; question: string; response: string | null; status: string; kind: string; createdAt: string }[];
  files: { name: string; checkType: string; review: string; note: string | null }[];
  privacyRequests: { kind: string; status: string; resolution: string | null; createdAt: string }[];
} | null;

export default async function ConsentPage({ params }: { params: Promise<{ token: string }> }) {
  if (!screeningEnabled()) notFound();
  const { token } = await params;
  if (!TOKEN_RE.test(token ?? "")) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const supabase = await createServerSupabase();
  const [{ data }, { data: portalData }] = await Promise.all([
    supabase.rpc("screening_consent_preview", { p_token: token }),
    supabase.rpc("screening_candidate_portal", { p_token: token }),
  ]);
  const p = data as Preview;
  const portal = portalData as Portal;
  const hid = { token };

  return (
    <div className={shell.shell}>
    <main className={`${s.page} ${s.narrow}`}>
      <header className={s.hero} style={portal?.brand.color ? { borderTop: `4px solid ${portal.brand.color}` } : undefined}>
        <p className={s.eyebrow}>{portal ? portal.brand.name : t("Consentimiento")}</p>
        <header className="gx-heading"><h1>{p ? `${p.organization} · ${p.role}` : portal ? portal.role : t("Enlace vencido o no disponible")}</h1></header>
        {p ? <p className={s.lead}>{p.purpose}</p> : !portal && <p className={s.lead}>{t("Si ya habías autorizado la verificación y quieres retirar tu consentimiento, puedes hacerlo aquí aunque el enlace haya vencido.")}</p>}
      </header>

      <section className={s.panel}>
        <h2>{t("Aviso de privacidad y consentimiento")}</h2>
        {p && (
          <>
            <h3>{t("Qué autorizas")}</h3>
            <ul>
              <li>{t("Que la empresa revise la información y los documentos que tú mismo le entregues para este proceso de selección.")}</li>
              <li>{t("Que contacte a las referencias que tú indiques.")}</li>
              <li>{t("La empresa no realiza consultas automáticas a autoridades ni usa una calificación automática; cada control lo revisa una persona.")}</li>
              <li>{t("Solo se solicitan datos necesarios para el puesto. No se investiga a tu familia, tus redes sociales personales ni datos sensibles irrelevantes.")}</li>
              <li>{t("Puedes retirar tu consentimiento en cualquier momento desde este mismo enlace.")}</li>
              <li>{t("Puedes pedir acceso, rectificación, cancelación u oposición sobre tus datos desde esta misma página.")}</li>
            </ul>
            <p className={s.callout}>{t("No envíes documentos personales por correo ni por formularios sin protección.")}</p>
          </>
        )}
        <ConsentActions token={token} consentState={p?.consentState ?? (portal ? "granted" : null)} />
      </section>

      {portal && (
        <>
          <section className={s.panel}>
            <h2>{t("Seguimiento de tu proceso")}</h2>
            <p><span className={s.badge}>{t(WORKFLOW_LABEL[portal.workflowStatus] ?? portal.workflowStatus)}</span></p>
            <ul className={s.list}>
              {portal.checks.map(c => <li key={c.type}><span>{t(CHECK_LABEL[c.type] ?? c.type)}</span><span className={s.muted}>{t(RESULT_LABEL[RESULT_CLASS[c.state] ?? "pending"])}</span></li>)}
            </ul>
            {!portal.canEdit && <p className={s.muted}>{t("La etapa de captura terminó. Aún puedes responder aclaraciones, pedir correcciones y ejercer tus derechos.")}</p>}
          </section>

          {portal.clarifications.some(q => q.status === "open" && q.kind === "clarification") && (
            <section className={s.panel}>
              <h2>{t("Aclaraciones pendientes")}</h2>
              {portal.clarifications.filter(q => q.status === "open" && q.kind === "clarification").map(q => (
                <div key={q.id}>
                  <p><strong>{q.question}</strong></p>
                  <ActionForm action={candidateClarificationAction} submit="Responder" hidden={{ ...hid, clarificationId: q.id }} fields={[{ name: "text", label: "Tu respuesta", type: "textarea", required: true, max: 1200 }]} />
                </div>
              ))}
            </section>
          )}

          <section className={s.panel}>
            <h2>{t("Tu información")}</h2>
            {!portal.declarations.length ? <p className={s.empty}>{t("Aún no registras información.")}</p> : (
              <ul className={s.list}>
                {portal.declarations.map(d => (
                  <li key={d.id}>
                    <div><p className={s.name}>{t(DECLARATION_LABEL[d.kind] ?? d.kind)}</p><p className={s.muted}>{Object.values(d.data).join(" · ")}</p></div>
                    {portal.canEdit && d.source === "candidate" && d.status === "declared" && (
                      <ActionButton action={candidateWithdrawDeclarationAction} hidden={{ ...hid, declarationId: d.id }} label="Retirar" confirm="¿Retirar este registro?" />
                    )}
                  </li>
                ))}
              </ul>
            )}
            {portal.canEdit && Object.entries(DECLARATION_FIELDS).map(([kind, fields]) => (
              <ActionForm key={kind} action={candidateDeclarationAction} submit="Guardar" hidden={{ ...hid, kind }} closable={"Agregar: " + DECLARATION_LABEL[kind]}
                fields={fields.map(f => ({ name: f.key, label: f.label, type: f.type ?? "text", max: 600 }))} />
            ))}
          </section>

          <section className={s.panel}>
            <h2>{t("Documentos")}</h2>
            <ul className={s.list}>
              {portal.files.map((f, i) => <li key={i}><span>{f.name} · {t(CHECK_LABEL[f.checkType] ?? f.checkType)}</span><span className={s.muted}>{t(REVIEW_LABEL[f.review] ?? f.review)}{f.note ? " · " + f.note : ""}</span></li>)}
            </ul>
            {portal.canEdit && <CandidateUpload token={token} checkTypes={portal.checks.map(c => c.type)} />}
          </section>

          <section className={s.panel}>
            <h2>{t("Corrección de información")}</h2>
            {portal.clarifications.filter(q => q.kind === "rectification").map(q => (
              <p key={q.id} className={s.muted}>{q.question}{q.response ? " ↳ " + q.response : ""} · {q.status}</p>
            ))}
            <ActionForm action={candidateClarificationAction} submit="Enviar solicitud" hidden={hid} closable="Solicitar una corrección" fields={[
              { name: "text", label: "¿Qué dato es incorrecto y cuál es el correcto?", type: "textarea", required: true, max: 1200 },
            ]} />
          </section>

          <section className={s.panel}>
            <h2>{t("Tus derechos de privacidad")}</h2>
            {portal.privacyRequests.map((r, i) => <p key={i} className={s.muted}>{t(PRIVACY_LABEL[r.kind])} · {r.status}{r.resolution ? " · " + r.resolution : ""}</p>)}
            <ActionForm action={candidatePrivacyAction} submit="Enviar solicitud" hidden={hid} closable="Ejercer un derecho" fields={[
              { name: "kind", label: "Derecho", type: "select", required: true, options: PRIVACY_KINDS.map(k => ({ id: k, label: PRIVACY_LABEL[k] })) },
              { name: "detail", label: "Detalle (opcional)", type: "textarea", max: 1200 },
            ]} />
          </section>
        </>
      )}
    </main>
    </div>
  );
}
