import LocalizedServer from "../../../components/localization/server";
import { notFound } from "next/navigation";
import {
  candidateContext,
  portalData,
} from "../../../../lib/talent/candidate/server";
import CandidatePortal from "./portal";
import styles from "./portal.module.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tu carrera · Garciloga Talent",
  robots: { index: false, follow: false },
};
export default async function CandidatePage({
  params,
}: {
  params: Promise<{ organizationId: string }>;
}) {
  const { organizationId } = await params;
  try {
    const context = await candidateContext(organizationId);
    return (
      <LocalizedServer><CandidatePortal
        organizationId={organizationId}
        initial={await portalData(context)}
      /></LocalizedServer>
    );
  } catch (error) {
    if (error instanceof Error && error.message === "TALENT_FORBIDDEN") {
      const next = encodeURIComponent(`/talent/candidate/${organizationId}`);
      return (
        <LocalizedServer><main className={styles.portal}>
          <section className={styles.card}>
            <p>GARCILOGA TALENT</p>
            <header className="gx-heading"><h1>Tu próximo paso comienza contigo</h1></header>
            <p>
              Gestiona tus oportunidades con una cuenta y un correo confirmado.
            </p>
            <a href={`/login?next=${next}`}>Iniciar sesión</a>
            <a href={`/login?modo=registro&next=${next}`}>Crear cuenta</a>
            <p>
              Después de confirmar tu correo, vuelve a esta invitación para
              activar tu perfil.
            </p>
          </section>
        </main></LocalizedServer>
      );
    }
    notFound();
  }
}
