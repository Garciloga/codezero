import { notFound } from "next/navigation";
import { performanceReviewsEnabled } from "../../lib/perf/feature";
import { createServerSupabase } from "../../lib/supabase-server";
import { ExternalFeedbackForm } from "./form";
import s from "../desempeno/desempeno.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Retroalimentación privada", robots: { index: false, follow: false }, referrer: "no-referrer" };

type Preview = { campaign: string; subject: string; type: string; expiresAt: string; privacy: string };

export default async function ExternalFeedbackPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!performanceReviewsEnabled()) notFound();
  const { token } = await searchParams;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) notFound();
  const supabase = await createServerSupabase();
  const { data } = await supabase.rpc("perf_external_invitation_preview", { p_token: token });
  const p = data as Preview | null;
  return <main className={s.page}>
    <section className={s.panel}>
      {!p ? <>
        <h1>Invitación no disponible</h1>
        <p>El enlace venció, ya se respondió o fue revocado. Si crees que es un error, contacta a la empresa que te invitó.</p>
      </> : <>
        <h1>Retroalimentación sobre {p.subject}</h1>
        <p className={s.muted}>{p.campaign} · vence el {new Date(p.expiresAt).toLocaleDateString("es-MX")}</p>
        <p>Tu opinión ayuda a esta persona a desarrollarse. {p.privacy}. No necesitas crear una cuenta y no verás información interna de la empresa.</p>
        <ExternalFeedbackForm token={token} />
      </>}
    </section>
  </main>;
}
