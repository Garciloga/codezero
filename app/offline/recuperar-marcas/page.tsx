import LocalizedServer from "../../components/localization/server";
import { redirect } from "next/navigation";
import { getServerUser } from "../../../lib/supabase-server";
import { OfflineRecoveryDevice } from "./recovery-device";
import s from "../../asistencia/asistencia.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Recuperar marcas sin conexión", robots: { index: false, follow: false } };

/**
 * Accesible sin acceso vigente a la empresa: quien dejó de pertenecer a ella ya no puede abrir
 * /asistencia, pero su navegador puede conservar marcas sin enviar. Solo pide iniciar sesión.
 */
export default async function RecuperarMarcasPage() {
  const { data: { user } } = await getServerUser();
  if (!user) redirect("/login?next=%2Foffline%2Frecuperar-marcas");
  return (
    <LocalizedServer><main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · Marcas sin conexión</p>
        <h1>Recuperar marcas sin conexión</h1>
        <p className={s.lead}>Si tu acceso a una empresa cambió y este dispositivo conserva marcas que no se enviaron, entrégalas a Recursos Humanos para su revisión. No se registran como entradas ni salidas ni cambian tus horas por sí solas.</p>
      </section>
      <OfflineRecoveryDevice />
    </main></LocalizedServer>
  );
}
