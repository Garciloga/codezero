import LocalizedServer from "../components/localization/server";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor, loadArchive, resolveAccess} from "../../lib/employee-documents/server";
import {listSignatures} from "../../lib/employee-documents/signatures-server";
import {documentsPageContext} from "../../lib/employee-documents/page-context";
import {ArchiveClient} from "./archive-client";
import {SignaturesPanel} from "./signatures-panel";
import s from "./documentos.module.css";

export const dynamic = "force-dynamic";

/** Mi archivero: la persona ve lo que subió y lo que gestión publicó para ella. */
export default async function MiArchiveroPage({searchParams}: {searchParams: Promise<{empresa?: string}>}) {
  const {empresa} = await searchParams;
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const access = await resolveAccess(actor, ctx.userId);
  if (!access) notFound();
  const [archive, signatures] = await Promise.all([loadArchive(access), listSignatures(access)]);
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · ARCHIVERO</p>
      <h1>Mi archivero</h1>
      <p className={s.lead}>Tus documentos de trabajo en un solo lugar, con acceso privado. Puedes subir los tuyos; los que tu equipo publique para ti aparecen aquí.</p>
      <div className={s.heroActions}>
        {(ctx.isAdmin || ctx.isLeader) && <Link className={s.ghostOnDark} href={"/documentos/equipo?empresa=" + encodeURIComponent(ctx.organizationId)}>Archiveros del equipo</Link>}
        <Link className={s.ghostOnDark} href={"/documentos/firmas?empresa=" + encodeURIComponent(ctx.organizationId)}>Firmas y acuses</Link>
      </div>
    </section>
    {"error" in archive
      ? <section className={s.panel} role="alert"><h2>No pudimos cargar tu archivero</h2><p className={s.muted}>Inténtalo de nuevo en unos minutos. No se muestra nada incompleto.</p></section>
      : <>
          {Array.isArray(signatures) && <SignaturesPanel
            org={ctx.organizationId}
            ownerUserId={ctx.userId}
            ownerName={access.target.displayName}
            rows={signatures}
            files={[]}
            scope="SELF"
            empresa={ctx.organizationId}
          />}
          <ArchiveClient org={ctx.organizationId} archive={archive}/>
        </>}
  </main></LocalizedServer>;
}
