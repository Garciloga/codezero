"use client";

import {useState} from "react";
import Link from "next/link";
import { Button, FileDrop, TextArea, TextField } from "../ui";
import {useLanguage} from "../components/localization/provider";

/** Formal screenshot upload to the EXISTING private support ticket pipeline.
 * It is not a competency or academic-evidence submission.
 */
export default function MobileSupportEvidence({requestId}:{requestId:string}){
  const {t}=useLanguage();
  const [fileName,setFileName]=useState("");
  const [problem,setProblem]=useState("");
  const [invalid,setInvalid]=useState("");
  // FileDrop already rejects other types and files over 2 MB; this keeps the empty-file guard and the status line.
  function checkFile(f:File|undefined){
    setInvalid("");
    if(!f){setFileName("");return;}
    if(!["image/jpeg","image/png","image/webp"].includes(f.type)||f.size>2*1024*1024||f.size===0){
      setFileName("");
      setInvalid(t("Solo JPG, PNG o WebP de hasta 2 MB. No se enviará este archivo."));
      return;
    }
    setFileName(f.name.slice(0,140));
  }
  return <section className="mobile-lab-card" aria-labelledby="mobile-support-evidence-title">
    <div className="mobile-lab-head"><h2 id="mobile-support-evidence-title">{t("Reportar fallo con captura")}</h2><span>{t("Soporte seguro")}</span></div>
    <p>{t("Adjunta una captura desde la cámara o galería. Se enviará a un ticket privado del Centro de soporte usando el proceso de almacenamiento ya existente.")}</p>
    <form action="/api/support/tickets" method="post" encType="multipart/form-data" className="mobile-lab-attachment-form">
      <input type="hidden" name="request_id" value={requestId}/>
      <input type="hidden" name="affected_module" value="android"/>
      <input type="hidden" name="category" value="tecnico"/>
      <TextField className="mobile-lab-field" label={t("Asunto del problema")} name="subject" minLength={3} maxLength={180} isRequired defaultValue={t("Problema en Garciloga Mobile")} />
      <TextArea className="mobile-lab-field" label={t("Qué ocurrió (mínimo 10 caracteres)")} value={problem} onChange={e=>setProblem(e)} name="description" minLength={10} maxLength={8000} isRequired rows={3} placeholder={t("Pantalla, acción, resultado esperado y qué ocurrió. No compartas contraseñas ni datos de terceros.")} />
      <FileDrop label={t("Captura opcional")} name="evidence" accept={['image/jpeg','image/png','image/webp']} capture="environment" maxBytes={2*1024*1024}
        onFiles={files=>checkFile(files[0])} />
      {fileName && <small role="status">{t("Captura seleccionada:")}{" "}{fileName}</small>}
      {invalid && <small role="alert">{invalid}</small>}
      <Button variant="secondary" type="submit" disabled={problem.trim().length<10||Boolean(invalid)}>{t("Crear ticket privado")}</Button>
    </form>
    <small>{t("Esta captura es evidencia de")}{" "}<strong>{t("soporte")}</strong>{t(", no entrega académica ni calificación. El servidor valida el archivo y el acceso a tu cuenta.")}</small>
    <Link href="/help/tickets">{t("Ver mis tickets →")}</Link>
  </section>;
}
