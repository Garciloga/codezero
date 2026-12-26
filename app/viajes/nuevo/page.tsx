import LocalizedServer from "../../components/localization/server";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../lib/employee-documents/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import {TripForm} from "../trip-form";
import s from "../../documentos/documentos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Nuevo viaje", robots: {index: false, follow: false}};

export default async function NuevoViajePage({searchParams}: {searchParams: Promise<{empresa?: string}>}) {
  const {empresa} = await searchParams, ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · VIAJES</p><h1>Nuevo viaje</h1>
      <p className={s.lead}>Cuenta a dónde vas, para qué y cuánto estimas gastar. Después podrás registrar tu itinerario.</p>
      <div className={s.heroActions}><Link className={s.ghostOnDark} href={"/viajes?empresa=" + encodeURIComponent(ctx.organizationId)}>Volver a Viajes</Link></div>
    </section>
    <TripForm org={ctx.organizationId} initial={{destination: "", purpose: "", startsOn: "", endsOn: "", budget: "", currency: "MXN"}}/>
  </main></LocalizedServer>;
}
