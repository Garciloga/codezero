import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../../../../lib/localization/server";
import { st } from "../../../../lib/screening/i18n";
import { screeningEnabled, TOKEN_RE } from "../../../../lib/screening/feature";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { ActionForm } from "../../../screening/ui";
import { acceptClientInviteAction } from "../../actions";
import s from "../../../desempeno/desempeno.module.css";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({ params }: { params: Promise<{ token: string }> }) {
  if (!screeningEnabled()) notFound();
  const { token } = await params;
  if (!TOKEN_RE.test(token ?? "")) notFound();
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent("/portal-verificaciones/aceptar/" + token)}`);
  return (
    <main className={`${s.page} ${s.narrow}`}>
      <section className={s.panel}>
        <h1>{t("Invitación al portal de verificaciones")}</h1>
        <p>{t("Acepta para consultar las solicitudes de tu empresa. No necesitas comprar licencias.")}</p>
        <ActionForm action={acceptClientInviteAction} submit="Aceptar invitación" hidden={{ token }} fields={[]} />
        <p><Link className={s.link} href="/portal-verificaciones">{t("Ir al portal →")}</Link></p>
      </section>
    </main>
  );
}
