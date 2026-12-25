import LocalizedServer from "../../components/localization/server";
import Link from "next/link";
import {notFound} from "next/navigation";
import {FolderOpen} from "lucide-react";
import {documentsActor, listTeamArchives} from "../../../lib/employee-documents/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import s from "../documentos.module.css";
import { Button, TextField } from "../../ui";

export const dynamic = "force-dynamic";
const ROLE: Record<string, string> = {owner: "Propietario", admin: "Admin", manager: "Manager", supervisor: "Supervisor", learner: "Persona"};

/** Archiveros del equipo: admin ve toda la empresa; team leader solo su equipo directo. */
export default async function ArchiverosEquipoPage({searchParams}: {searchParams: Promise<{empresa?: string; q?: string}>}) {
  const {empresa, q} = await searchParams;
  const ctx = await documentsPageContext(empresa);
  if (!ctx || (!ctx.isAdmin && !ctx.isLeader)) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const people = await listTeamArchives(actor);
  const needle = (q ?? "").trim().toLowerCase().slice(0, 80);
  const shown = Array.isArray(people) ? people.filter(p => !needle || p.displayName.toLowerCase().includes(needle)) : [];
  const org = encodeURIComponent(ctx.organizationId);
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · ARCHIVERO</p>
      <h1>Archiveros del equipo</h1>
      <p className={s.lead}>{ctx.isAdmin ? "Toda la empresa." : "Tu equipo directo."} Abre el archivero de una persona para subir documentos, crear carpetas y elegir qué ve ella.</p>
      <div className={s.heroActions}><Link className={s.ghostOnDark} href={"/documentos?empresa=" + org}>Mi archivero</Link></div>
    </section>
    <section className={s.panel} aria-label="Personas">
      <form method="get" className={s.search} role="search">
        <input type="hidden" name="empresa" value={ctx.organizationId}/>
        <TextField id="q" name="q" label="Buscar persona" labelHidden placeholder="Buscar persona" defaultValue={q ?? ""} maxLength={80} compact/>
        <Button type="submit">Buscar</Button>
      </form>
      {!Array.isArray(people)
        ? <p role="alert" className={s.muted}>No pudimos cargar la lista. No se muestra nada incompleto.</p>
        : !shown.length
          ? <div className={s.empty}>{needle ? "Nadie coincide con esa búsqueda." : ctx.isAdmin ? "Aún no hay otras personas activas en la empresa." : "Todavía no tienes personas a tu cargo directo."}</div>
          : <ul className={s.people}>
              {shown.map(p => <li key={p.userId}>
                <Link href={"/documentos/persona/" + encodeURIComponent(p.userId) + "?empresa=" + org} className={s.personCard}>
                  <span className={s.drawerIcon} aria-hidden="true"><FolderOpen size={20}/></span>
                  <span className={s.personName}><span translate="no">{p.displayName}</span><small>{ROLE[p.role] ?? p.role}</small></span>
                  <span className={s.counts}>
                    <b>{p.total}</b> {p.total === 1 ? "documento" : "documentos"}
                    {p.managementOnly > 0 && <span className={s.pillHidden}>{p.managementOnly} solo gestión</span>}
                    {p.expiring > 0 && <span className={s.pillWarn}>{p.expiring} por vencer</span>}
                  </span>
                </Link>
              </li>)}
            </ul>}
    </section>
  </main></LocalizedServer>;
}
