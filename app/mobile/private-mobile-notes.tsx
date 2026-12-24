"use client";

import {useEffect,useState} from "react";
import {decryptMobileNote,encryptMobileNote,type EncryptedMobileNote} from "../../lib/mobile-offline-crypto";
import {deleteEncryptedMobileNote,readEncryptedMobileNote,saveEncryptedMobileNote} from "../../lib/mobile-offline-store";
import { Button, TextArea } from "../ui";
import {useLanguage} from "../components/localization/provider";

/**
 * Small optional offline study-note vault. Never stores academic grades,
 * credentials, media, decrypted content or keys. No automatic sync.
 */
export default function PrivateMobileNotes({accountId}:{accountId:string}){
  const {t}=useLanguage();
  const [record,setRecord]=useState<EncryptedMobileNote|null>(null);
  const [note,setNote]=useState("");
  const [passphrase,setPassphrase]=useState("");
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    let alive=true;
    setRecord(null);setNote("");setPassphrase("");setStatus("");setLoaded(false);
    readEncryptedMobileNote(accountId).then(value=>{
      if(alive){setRecord(value);setLoaded(true);}
    }).catch(()=>{if(alive){setStatus(t("El almacenamiento privado no está disponible en este navegador."));setLoaded(true);}});
    return ()=>{alive=false;};
  },[accountId]);
  async function store(){
    if(busy)return;
    setBusy(true);setStatus("");
    try{
      const next=await encryptMobileNote(accountId,note,passphrase);
      await saveEncryptedMobileNote(next);
      setRecord(next);setNote("");setPassphrase("");
      setStatus(t("Apunte cifrado guardado en este dispositivo por siete días. No se ha enviado al servidor."));
    }catch(e){
      setStatus(e instanceof Error&&e.message==="WEAK_PASSPHRASE"
        ?t("Utiliza una frase de acceso de al menos 12 caracteres.")
        :t("No se pudo cifrar o guardar el apunte. Verifica el espacio disponible."));
    }finally{setBusy(false);}
  }
  async function unlock(){
    if(busy||!record)return;
    setBusy(true);setStatus("");
    try{
      const text=await decryptMobileNote(record,accountId,passphrase);
      setNote(text);setPassphrase("");
      setStatus(t("Apunte descifrado en esta pantalla. Edítalo y vuelve a cifrarlo para conservar los cambios."));
    }catch{
      setStatus(t("Frase de acceso incorrecta, archivo alterado o apunte caducado."));
    }finally{setBusy(false);}
  }
  async function remove(){
    if(busy)return;
    setBusy(true);
    try{
      await deleteEncryptedMobileNote(accountId);
      setRecord(null);setNote("");setPassphrase("");
      setStatus(t("Apunte cifrado eliminado de este equipo."));
    }catch{setStatus(t("No pudimos borrar el apunte. Revisa el almacenamiento."));}
    finally{setBusy(false);}
  }
  return <section className="mobile-lab-card" aria-labelledby="offline-vault-title">
    <div className="mobile-lab-head"><h2 id="offline-vault-title">{t("Mis apuntes cifrados")}</h2><span>{t("Cifrados")}</span></div>
    <p>{t("Guarda una nota de estudio privada en este dispositivo durante siete días, protegida con una frase de acceso.")}</p>
    <small>{t("No se sincroniza ni acredita actividades. Requiere haber abierto este Centro móvil: si cierras la app sin red y no puede cargar la página, no podrás abrir el apunte hasta recuperar la conexión. Si pierdes la frase o borras los datos de la app, no podrás recuperarlo.")}</small>
    {!loaded ? <p role="status">{t("Consultando almacenamiento…")}</p> : <>
      <TextArea className="mobile-lab-field" label={t("Apunte personal")} value={note} onChange={event=>setNote(event)} rows={4} maxLength={5000} placeholder={t("¿Qué aprendiste? Evita incluir contraseñas, tokens o datos de otras personas.")} />
      <label className="mobile-lab-field">{t("Frase de acceso (mínimo 12 caracteres)")}
        <input type="password" minLength={12} maxLength={256} autoComplete="off" value={passphrase}
          onChange={event=>setPassphrase(event.target.value)} placeholder={t("No es tu contraseña de Garciloga")}/>
      </label>
      <Button variant="secondary" disabled={busy||!note.trim()||passphrase.length<12} onClick={store}>
        {record?t("Actualizar apunte cifrado"):t("Guardar apunte cifrado")}
      </Button>
      {record && <>
        <Button variant="secondary" disabled={busy||passphrase.length<12} onClick={unlock}>{t("Desbloquear apunte")}</Button>
        <Button variant="secondary" disabled={busy} onClick={remove}>{t("Borrar apunte local")}</Button>
        <small>{t("El apunte guardado expira el")}{" "}{new Date(record.expiresAt).toLocaleDateString()}.</small>
      </>}
    </>}
    {status&&<p role="status">{status}</p>}
  </section>;
}
