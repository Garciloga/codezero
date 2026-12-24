"use client";
import LocalizedClient from "./localization/client";
import { useMemo, useState, type FormEvent } from "react";
import type { Target } from "../../lib/nara/publication-authoring";
import { Button, DatePicker, Select } from "../ui";

export type EditablePublication = {
  id: string; provider: string; channel: string; account_id: string;
  revision: number; status: string; due_at: string;
  locale: string | null; preview_text: string | null;
};

function toLocalDateTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
const keyOf = (t: Pick<Target,"provider" | "channel" | "accountId">) =>
  JSON.stringify([t.provider,t.channel,t.accountId]);

export default function NaraPublicationEditor({
  targets, initial, onSaved, onCancel
}:{
  targets: readonly Target[];
  initial?: EditablePublication | null;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const [locale,setLocale]=useState<"es" | "en">(initial?.locale==="en"?"en":"es");
  const [text,setText]=useState(initial?.preview_text??"");
  const [targetKey,setTargetKey]=useState(initial ?
    JSON.stringify([initial.provider,initial.channel,initial.account_id]) :
    targets[0] ? keyOf(targets[0]) : "");
  const [dueLocal,setDueLocal]=useState(initial ? toLocalDateTime(initial.due_at) : "");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const target=useMemo(()=>targets.find(t=>keyOf(t)===targetKey),[targets,targetKey]);
  const date=new Date(dueLocal);
  const scheduledISO=Number.isFinite(date.getTime()) ? date.toISOString() : "";
  const valid=!!target && text.trim().length>0 && text.length<=5000 &&
    !!scheduledISO && Date.parse(scheduledISO)>Date.now()+60_000;
  const send=async(e:FormEvent<HTMLFormElement>)=>{
    e.preventDefault();
    if(busy||!target||!valid)return;
    setBusy(true);setError("");setSuccess("");
    try{
      const response=await fetch("/api/admin/nara-publications",{
        method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          action: initial ? "draft_update" : "draft_create",
          ...(initial ? {jobId:initial.id,expectedRevision:initial.revision,
            expectedStatus:initial.status}:{}),
          provider:target.provider,channel:target.channel,accountId:target.accountId,
          locale,text,dueAt:scheduledISO,media:[]
        })
      });
      const data=await response.json().catch(()=>({})) as {error?:string};
      if(!response.ok)throw Error(data.error??"DRAFT_SAVE_REJECTED");
      setSuccess("Borrador guardado. No está autorizado ni se enviará a redes.");
      await onSaved();
      if(initial)onCancel();
      else { setText("");setDueLocal(""); }
    }catch(err){setError(err instanceof Error?err.message:"No fue posible guardar");}
    finally{setBusy(false);}
  };
  return <LocalizedClient><form className="card" onSubmit={e=>void send(e)} style={{marginBottom:18}}>
    <h2>{initial?"Editar y retirar aprobación anterior":"Crear borrador"}</h2>
    <p className="muted">Solo contenido de texto en esta fase. Cada idioma se guarda como una publicación independiente. Ningún borrador se envía a redes sociales.</p>
    {targets.length===0 && <p role="status" className="muted">
      No hay cuentas de publicación habilitadas para Nara. Primero debe configurarse la lista de destinos verificados en el servidor.
    </p>}
    <div className="grid" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,240px),1fr))",gap:12}}>
      <Select label="Cuenta y red" value={targetKey} onChange={e=>setTargetKey(e)} isDisabled={busy||targets.length===0} mark="required" options={[...targets.map((t) => ({ id: String(keyOf(t)), label: String(`${t.label} · ${t.channel} · ${t.provider}`) }))]} />
      <Select label="Idioma" value={locale} onChange={e=>setLocale(e as "es"|"en")} isDisabled={busy} options={[{ id: "es", label: "Español" }, { id: "en", label: "English" }]} />
      <DatePicker label="Fecha y hora (zona horaria de tu equipo)" valueText={dueLocal} onTextChange={e=>setDueLocal(e)} isDisabled={busy} mark="required" withTime />
    </div>
    <label style={{display:"block",marginTop:12}}>Contenido
      <textarea className="input" style={{width:"100%",minHeight:160}} maxLength={5000}
        value={text} onChange={e=>setText(e.target.value)} disabled={busy}
        placeholder="Escribe la publicación que el propietario revisará antes de autorizar..." required/>
    </label>
    <p className="muted">{text.length}/5000 caracteres · Vista previa:</p>
    <div style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",padding:14,borderRadius:12,
      background:"var(--surface-secondary,rgba(100,100,100,.08))"}}>
      {text||"La vista previa aparecerá aquí."}
    </div>
    {target&&scheduledISO&&<p className="muted">Destino: {target.label} · Publicación prevista:
      {" "}{new Date(scheduledISO).toLocaleString("es-MX",{timeZone:"America/Mexico_City"})} (Ciudad de México)
    </p>}
    {error&&<p role="alert">{error}</p>}
    {success&&<p role="status">{success}</p>}
    <div style={{display:"flex",flexWrap:"wrap",gap:10,marginTop:14}}>
      <Button type="submit" disabled={busy||!valid}>
        {busy?"Guardando…":initial?"Guardar nueva revisión":"Guardar borrador"}
      </Button>
      {initial&&<Button variant="secondary" disabled={busy} onClick={onCancel}>Cancelar edición</Button>}
    </div>
  </form></LocalizedClient>;
}
