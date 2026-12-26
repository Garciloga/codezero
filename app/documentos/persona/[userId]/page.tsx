import LocalizedServer from "../../../components/localization/server";
import {localeContext} from "../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../lib/localization/shared";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor, loadActivity, loadArchive, resolveAccess} from "../../../../lib/employee-documents/server";
import {listSignatures} from "../../../../lib/employee-documents/signatures-server";
import {documentsPageContext} from "../../../../lib/employee-documents/page-context";
import {ArchiveClient} from "../../archive-client";
import {SignaturesPanel} from "../../signatures-panel";
import s from "../../documentos.module.css";

export const dynamic = "force-dynamic";
const ACTION: Record<string, string> = {
  UPLOADED: "Subió un documento", DOWNLOADED: "Descargó un documento", VISIBILITY_CHANGED: "Cambió la visibilidad", LOCKED: "Bloqueó un documento",
  UNLOCKED: "Desbloqueó un documento", MOVED: "Movió un documento", RENAMED: "Renombró un documento", DELETED: "Eliminó un documento",
  FOLDER_CREATED: "Creó una carpeta", FOLDER_RENAMED: "Renombró una carpeta", FOLDER_ARCHIVED: "Archivó una carpeta",
  SIGNATURE_REQUESTED: "Pidió un acuse o una firma", SIGNATURE_CANCELLED: "Canceló una solicitud de firma", SIGNATURE_DECLINED: "Rechazó un acuse o una firma", SIGNED: "Firmó un documento", ACKNOWLEDGED: "Confirmó recibo de un documento",
};

/** Archivero de una persona. Sin acceso (otro equipo, otra empresa o no existe) responde igual: 404. */
export default async function ArchiveroPersonaPage({params, searchParams}: {params: Promise<{userId: string}>; searchParams: Promise<{empresa?: string}>}) {
  const {locale}=await localeContext();
  const [{userId}, {empresa}] = await Promise.all([params, searchParams]);
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const access = await resolveAccess(actor, userId);
  if (!access) notFound();
  const [archive, signatures] = await Promise.all([loadArchive(access), listSignatures(access)]);
  const activity = ctx.isAdmin ? await loadActivity(access, 30) : null;
  const own = userId === ctx.userId;
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · ARCHIVERO</p>
      <h1>{own ? "Mi archivero" : "Archivero de " + access.target.displayName}</h1>
      <p className={s.lead}>{own ? "Tus documentos de trabajo." : "Ves todo el archivero de esta persona. Tú eliges qué documentos ve ella."}</p>
      <div className={s.heroActions}>
        {!own && <Link className={s.ghostOnDark} href={"/documentos/equipo?empresa=" + encodeURIComponent(ctx.organizationId)}>Volver a archiveros del equipo</Link>}
      </div>
    </section>
    {"error" in archive
      ? <section className={s.panel} role="alert"><h2>No pudimos cargar este archivero</h2><p className={s.muted}>Inténtalo de nuevo en unos minutos. No se muestra nada incompleto.</p></section>
      : <>
          {Array.isArray(signatures) && <SignaturesPanel org={ctx.organizationId} ownerUserId={userId} ownerName={access.target.displayName} rows={signatures}
            files={own ? [] : archive.files.map(f => ({id: f.id, filename: f.filename}))}
            scope={own ? "SELF" : access.scope === "MANAGER" ? "MANAGER" : "ADMIN"} empresa={ctx.organizationId}/>}
          <ArchiveClient org={ctx.organizationId} archive={archive}/>
        </>}
    {activity && (Array.isArray(activity)
      ? <section className={s.panel} aria-label="Bitácora">
          <h2>Bitácora</h2>
          {!activity.length ? <p className={s.muted}>Aún no hay movimientos.</p>
            : <ul className={s.log}>{activity.map(a => <li key={a.id}>
                <span>{ACTION[a.action] ?? a.action}</span>
                <small><span translate="no">{a.actorName}</span> · {new Date(a.created_at).toLocaleString(LANGUAGE_TAGS[locale], {dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City"})}</small>
              </li>)}</ul>}
        </section>
      : <section className={s.panel} role="alert"><p className={s.muted}>No pudimos cargar la bitácora.</p></section>)}
  </main></LocalizedServer>;
}
