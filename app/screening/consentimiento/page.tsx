import { notFound } from "next/navigation";
import { createServerSupabase } from "../../../lib/supabase-server";
import { ConsentDecision } from "./consent-decision";
import s from "../screening.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Consentimiento privado · Screening", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Preview = { organization: string | null; role: string; purpose: string; consentState: string; status: string; expiresAt: string; linkExpired: boolean; warning: string };

export default async function ScreeningConsentPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) notFound();
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("screening_consent_preview", { p_token: token });
  const p = data as Preview | null;
  if (!p) return <main className={s.page}><section className={s.panel}><h1>Enlace no disponible</h1>
    <p>El enlace venció o no es válido. Si quieres retirar un consentimiento que ya diste, usa el mismo enlace que recibiste o contacta a la empresa.</p></section></main>;
  return <main className={s.page}>
    <section className={s.panel}>
      <h1>Autorización de verificación</h1>
      <p><strong>{p.organization ?? "La empresa"}</strong> te pide autorización para verificar la información que tú aportes para el puesto <strong>{p.role}</strong>.</p>
      <p>Finalidad: {p.purpose}.</p>
      <ul>
        <li>Solo se revisa lo que tú entregues o autorices: identificación, CURP y NSS que proporciones, constancias, historial laboral, referencias, estudios y certificaciones.</li>
        <li>Una persona del equipo revisa cada punto. No hay calificación automática ni consultas a portales oficiales en tu nombre.</li>
        <li>Puedes retirar tu consentimiento en cualquier momento desde este enlace; al hacerlo se borran los resúmenes de evidencia del caso.</li>
      </ul>
      <p className={s.muted}>{p.warning}</p>
      <ConsentDecision token={token} consentState={p.consentState} linkExpired={p.linkExpired} />
    </section>
  </main>;
}
