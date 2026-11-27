"use client";

import {useState,type ChangeEvent} from "react";
import Link from "next/link";
import { Button } from "../ui";

/** Formal screenshot upload to the EXISTING private support ticket pipeline.
 * It is not a competency or academic-evidence submission.
 */
export default function MobileSupportEvidence({requestId}:{requestId:string}){
  const [fileName,setFileName]=useState("");
  const [problem,setProblem]=useState("");
  const [invalid,setInvalid]=useState("");
  function checkFile(event:ChangeEvent<HTMLInputElement>){
    const f=event.currentTarget.files?.[0];
    setInvalid("");
    if(!f){setFileName("");return;}
    if(!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>2*1024*1024||f.size===0){
      event.currentTarget.value="";
      setFileName("");
      setInvalid("Solo JPG, PNG o WebP de hasta 2 MB. No se enviará este archivo.");
      return;
    }
    setFileName(f.name.slice(0,140));
  }
  return <section className="mobile-lab-card" aria-labelledby="mobile-support-evidence-title">
    <div className="mobile-lab-head"><h2 id="mobile-support-evidence-title">Reportar fallo con captura</h2><span>Soporte seguro</span></div>
    <p>Adjunta una captura desde la cámara o galería. Se enviará a un ticket privado del Centro de soporte usando el proceso de almacenamiento ya existente.</p>
    <form action="/api/support/tickets" method="post" encType="multipart/form-data" className="mobile-lab-attachment-form">
      <input type="hidden" name="request_id" value={requestId}/>
      <input type="hidden" name="affected_module" value="android"/>
      <input type="hidden" name="category" value="tecnico"/>
      <label className="mobile-lab-field">Asunto del problema
        <input name="subject" minLength={3} maxLength={180} required defaultValue="Problema en Garciloga Mobile"/>
      </label>
      <label className="mobile-lab-field">Qué ocurrió (mínimo 10 caracteres)
        <textarea name="description" value={problem} onChange={e=>setProblem(e.target.value)} minLength={10} maxLength={8000} required rows={3}
          placeholder="Pantalla, acción, resultado esperado y qué ocurrió. No compartas contraseñas ni datos de terceros."/>
      </label>
      <label className="mobile-lab-field">Captura opcional (JPG, PNG o WebP, máximo 2 MB)
        <input type="file" name="evidence" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={checkFile}/>
      </label>
      {fileName && <small role="status">Captura seleccionada: {fileName}</small>}
      {invalid && <small role="alert">{invalid}</small>}
      <Button variant="secondary" type="submit" disabled={problem.trim().length<10||Boolean(invalid)}>Crear ticket privado</Button>
    </form>
    <small>Esta captura es evidencia de <strong>soporte</strong>, no entrega académica ni calificación. El servidor valida el archivo y el acceso a tu cuenta.</small>
    <Link href="/help/tickets">Ver mis tickets →</Link>
  </section>;
}
