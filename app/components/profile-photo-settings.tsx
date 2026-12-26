"use client";
import LocalizedContent from "./localization/client";
import {useState} from "react";
import ProfileAvatar,{PHOTO_EVENT} from "./profile-avatar";
import { Button, FileDrop } from "../ui";
export default function ProfilePhotoSettings({name,initialVersion,userId}:{name:string;initialVersion?:string|null;userId:string}) {
  const [version,setVersion]=useState(initialVersion);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [picked,setPicked]=useState<File|null>(null);
  async function save(remove=false) {
    const file=picked;
    if(!remove && (!file || file.size>2097152 || !["image/jpeg","image/png","image/webp"].includes(file.type))) {setMessage("Elige una imagen JPG, PNG o WebP de hasta 2 MB.");return;}
    setSaving(true);setMessage("");
    try {
      const form=new FormData();if(file)form.set("photo",file);
      const response=await fetch("/api/profile/photo",{method:remove?"DELETE":"POST",...(remove?{}:{body:form})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error);
      setVersion(result.version);window.dispatchEvent(new CustomEvent(PHOTO_EVENT,{detail:{userId,version:result.version}}));
      setPicked(null);
      setMessage(remove?"Foto eliminada.":"Foto de perfil guardada.");
    } catch {setMessage("No pudimos guardar el cambio. Revisa que la imagen sea válida e intenta nuevamente.");}
    finally {setSaving(false);}
  }
  return <LocalizedContent><section className="profile-photo-settings" aria-labelledby="photo-heading" aria-busy={saving}>
    <h3 id="photo-heading">Foto de perfil</h3><ProfileAvatar name={name} version={version} userId={userId}/>
    <p className="muted">JPG, PNG o WebP, hasta 2 MB. Puedes reemplazar o eliminar tu foto cuando quieras.</p>
    <FileDrop label="Seleccionar foto" accept={['image/jpeg','image/png','image/webp']} maxBytes={2097152} files={picked?[{id:"photo",name:picked.name}]:[]} onRemove={()=>setPicked(null)} onFiles={files=>{setPicked(files[0]??null);setMessage("");}} />
    <div className="appearance-options" style={{marginTop:12}}><Button variant="secondary" disabled={saving} onClick={()=>save()}>Subir foto</Button>
    <Button variant="secondary" disabled={saving || !version} onClick={()=>save(true)}>Eliminar foto</Button></div>
    <p role="status" aria-live="polite">{message}</p>
  </section></LocalizedContent>;
}
