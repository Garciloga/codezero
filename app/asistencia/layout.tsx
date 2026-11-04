import { notFound } from "next/navigation";
import { asistenciaContext } from "../../lib/time-tracking/page-context";

/** /asistencia solo existe para empresas con el módulo time_tracking contratado. */
export default async function AsistenciaLayout({ children }: { children: React.ReactNode }) {
  const ctx = await asistenciaContext();
  if (!ctx) notFound();
  return children;
}
