import LocalizedServer from "../../components/localization/server";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { KioskPad } from "./kiosk-pad";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quiosco de asistencia", robots: { index: false, follow: false } };

export default async function QuioscoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx?.isManager) notFound();
  return <LocalizedServer><main className={s.page}>
    <section className={s.hero}>
      <p className={s.eyebrow} translate="no">{ctx.organizationName}</p>
      <h1>Quiosco de asistencia</h1>
      <p className={s.lead}>Cada persona escribe su número de empleado y su PIN personal y elige la acción. Este dispositivo usa la sesión de un responsable; no lo dejes desatendido.</p>
    </section>
    <KioskPad organizationId={ctx.organizationId} timeZone={ctx.timeZone} />
  </main></LocalizedServer>;
}
