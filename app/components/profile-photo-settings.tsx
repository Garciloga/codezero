"use client";
import LocalizedContent from "./localization/client";
import {useRef,useState} from "react";
import ProfileAvatar,{PHOTO_EVENT} from "./profile-avatar";
export default function ProfilePhotoSettings({name,initialVersion,userId}:{name:string;initialVersion?:string|null;userId:string}) {
  const [version,setVersion]=useState(initialVersion);
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const [selectedName,setSelectedName]=useState("");
  const fileInput=useRef<HTMLInputElement>(null);
  async function save(remove=false) {
    const file=fileInput.current?.files?.[0];
    if(!remove && (!file || file.size>2097152 || !["image/jpeg","image/png","image/webp"].includes(file.type))) {setMessage("Elige una imagen JPG, PNG o WebP de hasta 2 MB.");return;}
    setSaving(true);setMessage("");
    try {
      const form=new FormData();if(file)form.set("photo",file);
      const response=await fetch("/api/profile/photo",{method:remove?"DELETE":"POST",...(remove?{}:{body:form})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error);
      setVersion(result.version);window.dispatchEvent(new CustomEvent(PHOTO_EVENT,{detail:{userId,version:result.version}}));
      if(fileInput.current)fileInput.current.value="";
      setSelectedName("");
      setMessage(remove?"Foto eliminada.":"Foto de perfil guardada.");
    } catch {setMessage("No pudimos guardar el cambio. Revisa que la imagen sea válida e intenta nuevamente.");}
    finally {setSaving(false);}
  }
  return <LocalizedContent><section className="profile-photo-settings" aria-labelledby="photo-heading" aria-busy={saving}>
    <h3 id="photo-heading">Foto de perfil</h3><ProfileAvatar name={name} version={version} userId={userId}/>
    <p className="muted">JPG, PNG o WebP, hasta 2 MB. Puedes reemplazar o eliminar tu foto cuando quieras.</p>
    <div className="profile-photo-picker">
      <input ref={fileInput} id="profile-photo" className="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp" disabled={saving}
        aria-label="Seleccionar foto de perfil" onChange={event=>setSelectedName(event.currentTarget.files?.[0]?.name??"")}/>
      <button type="button" className="btn secondary profile-photo-choose" onClick={()=>fileInput.current?.click()} disabled={saving}>Elegir foto</button>
      <span className="profile-photo-selection" aria-live="polite" translate="no">{selectedName||"Ningún archivo seleccionado"}</span>
    </div>
    <div className="profile-photo-actions"><button type="button" className="btn secondary" disabled={saving} onClick={()=>save()}>Subir foto</button>
    <button type="button" className="btn secondary" disabled={saving || !version} onClick={()=>save(true)}>Eliminar foto</button></div>
    <p role="status" aria-live="polite">{message}</p>
  </section></LocalizedContent>;
}
