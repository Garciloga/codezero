import LocalizedServer from "../components/localization/server";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {Suspense} from "react";
import {documentsPageContext} from "../../lib/employee-documents/page-context";
import HorizonteStage from "../horizonte/stage";
import InicioTimeClock from "../inicio/time-clock-widget";
import InicioTimeOff from "../inicio/time-off-entry";
import LineIcon from "../components/line-icon";
import s from "./mi-trabajo.module.css";
import {createServerSupabase} from "../../lib/supabase-server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Mi trabajo", robots: {index: false, follow: false}};

/** Mi trabajo (rediseño móvil A): reúne jornada, documentos, firmas y ausencias.
 * Solo presentación: cada destino conserva sus propios controles de acceso y el reloj
 * se muestra únicamente si la empresa tiene el módulo de asistencia activo para la persona. */
export default async function MiTrabajoPage({searchParams}: {searchParams: Promise<{empresa?: string}>}) {
  const {empresa} = await searchParams;
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const q = "?empresa=" + encodeURIComponent(ctx.organizationId);
  const supabase = await createServerSupabase();
  const inventoryAssets = (await supabase.rpc("inventory_module_access", {p_org: ctx.organizationId, p_scope: "assets"})).data === true;
  const links = [
    {href: "/documentos" + q, icon: "library", title: "Mis documentos", text: "Tus carpetas y archivos de trabajo"},
    {href: "/documentos/firmas" + q, icon: "approval", title: "Firmas y acuses", text: "Documentos que te piden firmar o confirmar"},
    ...(inventoryAssets ? [{href: "/inventario/mis-activos" + q, icon: "passport", title: "Mis activos", text: "Equipos, accesorios, responsivas e incidencias"}] : []),
    {href: "/gastos" + q, icon: "billing", title: "Mis gastos", text: "Recibos y gastos de trabajo por aprobar"},
    {href: "/viajes" + q, icon: "map", title: "Mis viajes", text: "Solicitudes, itinerario y presupuesto"},
    {href: "/asistencia/historial" + q, icon: "history", title: "Historial de asistencia", text: "Tus entradas, salidas y horas"},
    ...((ctx.isAdmin || ctx.isLeader) ? [{href: "/documentos/equipo" + q, icon: "team", title: "Archiveros del equipo", text: "Documentos de las personas a tu cargo"}] : []),
  ];
  return <LocalizedServer><main className={s.page} data-hz-page>
    <header className={s.head} data-hz-desktop>
      <p className={s.eyebrow} translate="no">{ctx.organizationName}</p>
      <h1>Mi trabajo</h1>
      <p className={s.lead}>Tu jornada, tus documentos y tus solicitudes en un solo lugar.</p>
    </header>
    <section className={s.card} aria-label="Jornada de hoy">
      <HorizonteStage variant="dia" name={ctx.organizationName}>
      <Suspense fallback={<p className={s.muted} role="status">Consultando asistencia…</p>}>
        <InicioTimeClock organizationId={ctx.organizationId} userId={ctx.userId} showUnavailable strictOrganization/>
      </Suspense>
      </HorizonteStage>
    </section>
    <section aria-labelledby="mt-docs">
      <h2 id="mt-docs" className={s.h2}>Documentos y registros</h2>
      <nav className={s.list}>
        {links.map(l => <Link prefetch={false} key={l.href} href={l.href} className={s.row}>
          <span className={s.tile}><LineIcon kind={l.icon}/></span>
          <span className={s.rowText}><strong>{l.title}</strong><small>{l.text}</small></span>
          <span aria-hidden="true" className={s.chev}>›</span>
        </Link>)}
      </nav>
    </section>
    <Suspense fallback={null}><InicioTimeOff organizationId={ctx.organizationId}/></Suspense>
  </main></LocalizedServer>;
}
