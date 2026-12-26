"use client";
import LocalizedClient from "../components/localization/client";
import {useLanguage} from "../components/localization/provider";
import {useMemo, useRef, useState} from "react";
import {useRouter} from "next/navigation";
import {ChevronRight, Download, Eye, EyeOff, FileText, FolderOpen, FolderPlus, Lock, LockOpen, Trash2, Upload} from "lucide-react";
import type {ArchiveView} from "../../lib/employee-documents/server";
import s from "./documentos.module.css";
import { Button, Checkbox, TextField } from "../ui";

type Props = {org: string; archive: ArchiveView};
const ERRORS: Record<string, string> = {
  FILE_TOO_LARGE: "El archivo supera el tamaño permitido para tu rol.", UNSUPPORTED_FILE: "Solo se aceptan PDF, Word, Excel, JPG, PNG o HEIC.",
  EMPTY_FILE: "El archivo está vacío.", FORBIDDEN: "No tienes permiso para esta acción.", NOT_FOUND: "No encontramos ese elemento.",
  FOLDER_EXISTS: "Ya existe una carpeta con ese nombre aquí.", FOLDER_TOO_DEEP: "Las carpetas llegan hasta 3 niveles.", FOLDER_NOT_EMPTY: "Vacía la carpeta antes de archivarla.",
  INVALID_NAME: "Escribe un nombre de 1 a 80 caracteres, sin diagonales.", DOCUMENT_LOCKED: "Este documento está bloqueado: solo tu equipo puede eliminarlo.",
  RATE_LIMITED: "Demasiadas acciones seguidas. Espera un momento.", UPLOAD_EXPIRED: "La subida expiró. Inténtalo de nuevo.", INVALID_ORIGIN: "Recarga la página e inténtalo de nuevo.",
};
const say = (code: unknown) => ERRORS[typeof code === "string" ? code : ""] ?? "No pudimos completar la acción. Inténtalo de nuevo.";
const fmtSize = (n: number) => n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("es-MX", {day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City"});
const ACCEPT = ".pdf,.docx,.xlsx,.jpg,.jpeg,.png,.heic,.heif";

export function ArchiveClient({org, archive}: Props) {
  const {t: translated} = useLanguage();
  const router = useRouter();
  const {owner, scope, folders, files, contracts, can} = archive;
  const CONTRACTS = "__contracts";
  const management = scope === "ADMIN" || scope === "MANAGER";
  const [current, setCurrent] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{kind: "ok" | "error"; text: string} | null>(null);
  const [folderName, setFolderName] = useState("");
  const [publishOnUpload, setPublishOnUpload] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(folders.map(f => [f.id, f])), [folders]);
  const trail = useMemo(() => { const out: typeof folders = []; let c = current; while (c) { const f = byId.get(c); if (!f) break; out.unshift(f); c = f.parent_id; } return out; }, [current, byId]);
  const inContracts = current === CONTRACTS;
  const subfolders = inContracts ? [] : folders.filter(f => f.parent_id === current);
  const here = inContracts ? [] : files.filter(f => f.folder_id === current);
  const countIn = (id: string) => files.filter(f => f.folder_id === id).length + folders.filter(f => f.parent_id === id).length;

  async function call(url: string, method: string, body: Record<string, unknown>) {
    const res = await fetch(url, {method, headers: {"Content-Type": "application/json"}, body: JSON.stringify({organizationId: org, userId: owner.userId, ...body})});
    const data = await res.json().catch(() => ({}));
    return {ok: res.ok, data};
  }
  async function run(action: () => Promise<void>) {
    setBusy(true); setStatus(null);
    try { await action(); } catch { setStatus({kind: "error", text: "No pudimos completar la acción. Inténtalo de nuevo."}); } finally { setBusy(false); }
  }

  const upload = (list: FileList | null) => run(async () => {
    if (!list?.length) return;
    let done = 0;
    for (const file of Array.from(list)) {
      if (file.size > can.maxUploadBytes) { setStatus({kind: "error", text: file.name + ": " + say("FILE_TOO_LARGE") + " Máximo " + fmtSize(can.maxUploadBytes) + "."}); continue; }
      const prep = await call("/api/v1/documents/upload", "POST", {action: "prepare", filename: file.name, size: file.size, folderId: current,
        visibility: management && publishOnUpload ? "EMPLOYEE_VISIBLE" : "MANAGEMENT_ONLY"});
      if (!prep.ok) { setStatus({kind: "error", text: file.name + ": " + say(prep.data.error)}); continue; }
      const put = await fetch(prep.data.signedUrl, {method: "PUT", headers: {"Content-Type": prep.data.contentType, "x-upsert": "false"}, body: file});
      if (!put.ok) { setStatus({kind: "error", text: file.name + ": no pudimos subir el archivo."}); continue; }
      const fin = await call("/api/v1/documents/upload", "POST", {action: "complete", pendingId: prep.data.pendingId});
      if (!fin.ok) { setStatus({kind: "error", text: file.name + ": " + say(fin.data.error)}); continue; }
      done++;
    }
    if (input.current) input.current.value = "";
    if (done) { setStatus({kind: "ok", text: done === 1 ? "Documento subido." : done + " documentos subidos."}); router.refresh(); }
  });

  const createFolder = () => run(async () => {
    const r = await call("/api/v1/documents/folders", "POST", {name: folderName, parentId: current});
    if (!r.ok) { setStatus({kind: "error", text: say(r.data.error)}); return; }
    setFolderName(""); setStatus({kind: "ok", text: "Carpeta creada."}); router.refresh();
  });
  const renameFolder = (id: string, old: string) => {
    const name = window.prompt(translated("Nuevo nombre de la carpeta"), old);
    if (!name || name === old) return;
    return run(async () => { const r = await call("/api/v1/documents/folders/" + id, "PATCH", {name}); if (!r.ok) setStatus({kind: "error", text: say(r.data.error)}); else router.refresh(); });
  };
  const archiveFolder = (id: string) => {
    if (!window.confirm(translated("¿Archivar esta carpeta vacía?"))) return;
    return run(async () => { const r = await call("/api/v1/documents/folders/" + id, "DELETE", {}); if (!r.ok) setStatus({kind: "error", text: say(r.data.error)}); else { if (current === id) setCurrent(null); router.refresh(); } });
  };
  const patch = (id: string, body: Record<string, unknown>) => run(async () => {
    const r = await call("/api/v1/documents/" + id, "PATCH", body);
    if (!r.ok) setStatus({kind: "error", text: say(r.data.error)}); else router.refresh();
  });
  const remove = (id: string, name: string) => {
    if (!window.confirm(translated("¿Eliminar «" + name + "»?"))) return;
    return run(async () => { const r = await call("/api/v1/documents/" + id, "DELETE", {}); if (!r.ok) setStatus({kind: "error", text: say(r.data.error)}); else router.refresh(); });
  };
  const batch = (visibility: "EMPLOYEE_VISIBLE" | "MANAGEMENT_ONLY") => run(async () => {
    const r = await call("/api/v1/documents/batch", "POST", {fileIds: [...selected], visibility});
    if (!r.ok) { setStatus({kind: "error", text: say(r.data.error)}); return; }
    setSelected(new Set()); setStatus({kind: "ok", text: visibility === "EMPLOYEE_VISIBLE" ? "Publicado para la persona." : "Ahora solo lo ve gestión."}); router.refresh();
  });
  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const pill = (v: string) => v === "EMPLOYEE_VISIBLE"
    ? <span className={s.pillVisible}><Eye size={13}/> {scope === "SELF" ? "Visible para ti" : "Visible para la persona"}</span>
    : <span className={s.pillHidden}><EyeOff size={13}/> Solo gestión</span>;

  return <LocalizedClient><>
    <section className={s.panel} aria-label="Carpetas y documentos">
      <nav className={s.crumbs} aria-label="Ruta de carpetas">
        <button type="button" onClick={() => setCurrent(null)} className={current === null ? s.crumbNow : s.crumb}>Archivero</button>
        {inContracts && <span><ChevronRight size={14} aria-hidden="true"/><span className={s.crumbNow}>Contratos (RR. HH.)</span></span>}
        {trail.map(f => <span key={f.id}><ChevronRight size={14} aria-hidden="true"/><button type="button" onClick={() => setCurrent(f.id)} className={f.id === current ? s.crumbNow : s.crumb}>{f.name}</button></span>)}
      </nav>

      {status && <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? s.bad : s.ok}>{status.text}</p>}

      {current === null && contracts.length > 0 && <ul className={s.drawers}>
        <li className={s.drawer}>
          <button type="button" className={s.drawerOpen} onClick={() => setCurrent(CONTRACTS)}>
            <span className={s.drawerIcon} aria-hidden="true"><Lock size={20}/></span>
            <span><b>Contratos (RR. HH.)</b><small>{contracts.length} documento{contracts.length === 1 ? "" : "s"} · solo lectura</small></span>
          </button>
        </li>
      </ul>}

      {inContracts && <>
        <p className={s.muted}>Estos contratos los administra Recursos Humanos. Aquí solo se consultan y se descargan; no se pueden mover, editar ni eliminar.</p>
        <ul className={s.files}>
          {contracts.map(c => <li key={c.id} className={s.file}>
            <span className={s.fileIcon} aria-hidden="true"><FileText size={20}/></span>
            <span className={s.fileMain}>
              <a className={s.fileName} href={"/api/hr/employee-contracts/document?organizationId=" + encodeURIComponent(org) + "&documentId=" + encodeURIComponent(c.id)}>{c.filename}</a>
              <small>{fmtSize(c.byte_size)} · {fmtDate(c.created_at)}</small>
            </span>
            <span className={s.fileMeta}><span className={s.pillLock}><Lock size={13}/> Solo lectura · RR. HH.</span></span>
            <span className={s.fileTools}>
              <a className={s.iconBtn} aria-label={"Descargar " + c.filename} href={"/api/hr/employee-contracts/document?organizationId=" + encodeURIComponent(org) + "&documentId=" + encodeURIComponent(c.id)}><Download size={16}/></a>
            </span>
          </li>)}
        </ul>
      </>}

      {subfolders.length > 0 && <ul className={s.drawers}>
        {subfolders.map(f => <li key={f.id} className={s.drawer}>
          <button type="button" className={s.drawerOpen} onClick={() => setCurrent(f.id)}>
            <span className={s.drawerIcon} aria-hidden="true"><FolderOpen size={20}/></span>
            <span><b>{f.name}</b><small>{countIn(f.id)} elemento{countIn(f.id) === 1 ? "" : "s"}</small></span>
          </button>
          {can.manageFolders && <span className={s.drawerTools}>
            <Button variant="secondary" className={s.linkBtn} onClick={() => renameFolder(f.id, f.name)} disabled={busy}>Renombrar</Button>
            <Button variant="secondary" className={s.linkBtn} onClick={() => archiveFolder(f.id)} disabled={busy}>Archivar</Button>
          </span>}
        </li>)}
      </ul>}

      {can.manageFolders && !inContracts && <form className={s.inlineForm} onSubmit={e => { e.preventDefault(); if (folderName.trim()) createFolder(); }}>
        <TextField id="folder-name" label="Nombre de la nueva carpeta" labelHidden value={folderName} maxLength={80} onChange={setFolderName} placeholder={current ? "Nueva subcarpeta" : "Nueva carpeta"} compact/>
        <Button variant="secondary" type="submit" disabled={busy || !folderName.trim()}><FolderPlus size={16}/> Crear carpeta</Button>
      </form>}

      {management && selected.size > 0 && <div className={s.bulk} role="group" aria-label="Acciones en lote">
        <b>{selected.size} seleccionado{selected.size === 1 ? "" : "s"}</b>
        <Button onClick={() => batch("EMPLOYEE_VISIBLE")} disabled={busy}><Eye size={16}/> Publicar para la persona</Button>
        <Button variant="secondary" onClick={() => batch("MANAGEMENT_ONLY")} disabled={busy}><EyeOff size={16}/> Dejar solo gestión</Button>
        <Button variant="secondary" className={s.linkBtn} onClick={() => setSelected(new Set())}>Limpiar</Button>
      </div>}

      {inContracts ? null : !here.length
        ? <div className={s.empty}><FileText size={22} aria-hidden="true"/><p>{current ? "Esta carpeta aún no tiene documentos." : "Aún no hay documentos aquí."}</p>{can.upload && <p className={s.muted}>Sube el primero con el botón de abajo.</p>}</div>
        : <ul className={s.files}>
            {here.map(f => <li key={f.id} className={s.file}>
              {management && <Checkbox className={s.check} isSelected={selected.has(f.id)} onChange={() => toggle(f.id)}><span className={s.srOnly}>{"Seleccionar " + f.filename}</span></Checkbox>}
              <span className={s.fileIcon} aria-hidden="true"><FileText size={20}/></span>
              <span className={s.fileMain}>
                <a className={s.fileName} href={"/api/v1/documents/" + f.id + "?organizationId=" + encodeURIComponent(org) + "&userId=" + encodeURIComponent(owner.userId)}>{f.filename}</a>
                <small>{fmtSize(f.byte_size)} · {fmtDate(f.created_at)} · {f.uploadedByName}{f.note ? " · " + f.note : ""}</small>
              </span>
              <span className={s.fileMeta}>
                {pill(f.visibility)}
                {f.locked && <span className={s.pillLock}><Lock size={13}/> Bloqueado</span>}
              </span>
              <span className={s.fileTools}>
                <a className={s.iconBtn} aria-label={"Descargar " + f.filename} href={"/api/v1/documents/" + f.id + "?organizationId=" + encodeURIComponent(org) + "&userId=" + encodeURIComponent(owner.userId)}><Download size={16}/></a>
                {can.setVisibility && <Button onClick={() => patch(f.id, {visibility: f.visibility === "EMPLOYEE_VISIBLE" ? "MANAGEMENT_ONLY" : "EMPLOYEE_VISIBLE"})} disabled={busy} aria-label={f.visibility === "EMPLOYEE_VISIBLE" ? "Dejar solo gestión " + f.filename : "Publicar para la persona " + f.filename}>{f.visibility === "EMPLOYEE_VISIBLE" ? <EyeOff size={16}/> : <Eye size={16}/>}</Button>}
                {can.lock && <Button onClick={() => patch(f.id, {locked: !f.locked})} disabled={busy} aria-label={(f.locked ? "Desbloquear " : "Bloquear ") + f.filename}>{f.locked ? <LockOpen size={16}/> : <Lock size={16}/>}</Button>}
                {f.canDelete && <Button onClick={() => remove(f.id, f.filename)} disabled={busy} aria-label={"Eliminar " + f.filename}><Trash2 size={16}/></Button>}
              </span>
            </li>)}
          </ul>}
    </section>

    {can.upload && !inContracts && <div className={s.uploadBar}>
      <div className={s.uploadInner}>
        <input ref={input} id="doc-upload" type="file" multiple accept={ACCEPT} className={s.srOnly} onChange={e => upload(e.target.files)} disabled={busy}/>
        <label htmlFor="doc-upload" className={s.uploadBtn} aria-disabled={busy}><Upload size={18}/> {busy ? "Subiendo…" : "Subir documentos"}</label>
        <span className={s.muted}>PDF, Word, Excel, JPG, PNG o HEIC · hasta {fmtSize(can.maxUploadBytes)}</span>
        {management && <Checkbox className={s.switch} isSelected={publishOnUpload} onChange={e => setPublishOnUpload(e)}>Publicar para la persona al subir</Checkbox>}
      </div>
    </div>}
  </></LocalizedClient>;
}
