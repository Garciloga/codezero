"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../ui";

export type AutonomyPolicyView = {
  enabled: boolean;
  max_posts_per_day: number;
  allowed_channels: string[];
  policy_revision: number | null;
  paid_spend_allowed: false;
};
export type NaraTargetView = {
  provider: "buffer" | "metricool";
  channel: "linkedin" | "facebook" | "instagram" | "tiktok";
  accountId: string;
  accountIdentity: string;
  label: string;
};
const supportedChannels = ["linkedin","facebook","instagram","tiktok"] as const;
export default function NaraAutonomySettings({
  policy, targets, available, onSaved
}:{
  policy: AutonomyPolicyView;
  targets: readonly NaraTargetView[];
  available: boolean;
  onSaved: () => Promise<void>;
}) {
  const [enabled,setEnabled] = useState(policy.enabled);
  const [maxDaily,setMaxDaily] = useState(policy.max_posts_per_day);
  const [channels,setChannels] = useState<string[]>(policy.allowed_channels);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  useEffect(()=>{
    setEnabled(policy.enabled);
    setMaxDaily(policy.max_posts_per_day);
    setChannels(policy.allowed_channels);
  },[policy.enabled,policy.max_posts_per_day,policy.allowed_channels.join(","),policy.policy_revision]);

  const save = async (event: FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    if (busy) return;
    if (enabled && !window.confirm(
      "¿Delegar a Nara la programación orgánica sin aprobación de cada publicación? "+
      "No se autorizan gastos ni anuncios. Puedes pausar su autonomía cuando quieras."
    )) return;
    setBusy(true);setError("");setNotice("");
    try{
      const response = await fetch("/api/admin/nara-publications",{
        method:"POST", credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          action:"autonomy_settings",enabled,maxPostsPerDay:maxDaily,
          channels: channels.length ? channels : policy.allowed_channels,
          expectedPolicyRevision:policy.policy_revision
        })
      });
      if(!response.ok) throw Error(response.status===409
        ? "Los permisos o ajustes cambiaron. Actualiza antes de volver a guardar."
        : "No se pudo guardar la autonomía de Nara.");
      setNotice(enabled
        ? "Política de Nara autorizada. Se programarán publicaciones automáticamente cuando el motor esté activado."
        : "Autonomía pausada. Los trabajos autónomos pendientes no podrán reclamarse para envío.");
      await onSaved();
    }catch(err){setError(err instanceof Error?err.message:"Error al guardar");}
    finally{setBusy(false);}
  };
  const configuredChannels: string[] = supportedChannels.filter(c => targets.some(t=>t.channel===c));
  return <form onSubmit={e=>void save(e)} className="card" style={{marginBottom:16}}>
    <h2>Nara · Dirección autónoma de marketing</h2>
    <p className="muted">
      Nara prepara y programa publicaciones orgánicas sin tu aprobación individual.
      Puedes cambiar las reglas o pausar su autonomía. Los gastos publicitarios siempre permanecen desautorizados.
    </p>
    <label style={{display:"flex",gap:10,alignItems:"center",marginBottom:12}}>
      <input type="checkbox" checked={enabled} disabled={busy}
        onChange={e=>setEnabled(e.target.checked)}/>
      Delegar decisiones editoriales y programación a Nara
    </label>
    <label style={{display:"block",marginBottom:12}}>
      Máximo de publicaciones autónomas por día (todas las redes)
      <select className="input" value={maxDaily} onChange={e=>setMaxDaily(Number(e.target.value))} disabled={busy}>
        {[1,2,3,4,5,6].map(n=><option value={n} key={n}>{n}</option>)}
      </select>
    </label>
    <fieldset style={{border:0,padding:0,margin:0}}>
      <legend>Redes autorizadas</legend>
      <div style={{display:"flex",flexWrap:"wrap",gap:12,marginTop:8}}>
        {supportedChannels.map(channel=><label key={channel} style={{display:"flex",gap:6,alignItems:"center"}}>
          <input type="checkbox" disabled={busy || (!configuredChannels.includes(channel) && !channels.includes(channel))}
            checked={channels.includes(channel)} onChange={event=>setChannels(current=>
              event.target.checked ? [...current.filter(c=>c!==channel),channel]
                : current.filter(c=>c!==channel)
            )}/>
          {channel}{!configuredChannels.includes(channel)?" (sin conexión verificada)":""}
        </label>)}
      </div>
    </fieldset>
    {configuredChannels.length===0&&<p className="muted">
      No hay cuentas de redes autorizadas en el servidor de Garciloga.
      La autonomía no podrá activarse todavía.
    </p>}
    {!available&&<p className="muted">
      El motor de programación autónoma sigue desactivado en este entorno.
      Guardar la política no ejecuta publicaciones hasta que se verifique y habilite el motor.
    </p>}
    {error&&<p role="alert">{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    <Button type="submit" disabled={busy ||
      (enabled&&(!available||channels.length===0||channels.some(c=>!configuredChannels.includes(c))))}>
      {busy?"Guardando…":enabled?"Guardar autonomía de Nara":"Guardar pausa de Nara"}
    </Button>
  </form>;
}
