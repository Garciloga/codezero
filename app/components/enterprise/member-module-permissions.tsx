"use client";

import {useCallback,useEffect,useState} from "react";
import { Button } from "../../ui";

type Module="time_off"|"time_tracking";
type Member={user_id:string;display_name:string;role:string};
type Grant={user_id:string;module:Module;can_view:boolean;can_edit:boolean;updated_at:string};
type History={target_user_id:string;actor_user_id:string;module:Module;
  previous_view:boolean|null;previous_edit:boolean|null;
  new_view:boolean;new_edit:boolean;changed_at:string};
type Data={members:Member[];permissions:Grant[];history:History[]};
type Access={canView:boolean;canEdit:boolean};
const modules:{key:Module;name:string;description:string}[]=[
  {key:"time_off",name:"Time Off",description:"Ver saldos, consultar solicitudes y solicitar ausencias"},
  {key:"time_tracking",name:"Time Tracking",description:"Ver y operar asistencia según su puesto"}
];
const key=(user:string,module:Module)=>user+":"+module;

export default function MemberModulePermissions({organizationId}:{organizationId:string}){
  const [data,setData]=useState<Data|null>(null);
  const [draft,setDraft]=useState<Record<string,Access>>({});
  const [busy,setBusy]=useState<string|null>(null);
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{
    const result=await fetch("/api/company/module-permissions?organizationId="+encodeURIComponent(organizationId),{
      cache:"no-store",credentials:"same-origin"
    });
    if(!result.ok)throw new Error("No se pudo leer la configuración de permisos.");
    setData(await result.json() as Data);
  },[organizationId]);
  useEffect(()=>{
    let active=true;
    fetch("/api/company/module-permissions?organizationId="+encodeURIComponent(organizationId),{
      cache:"no-store",credentials:"same-origin"
    }).then(r=>{if(!r.ok)throw new Error("No se pudieron cargar los permisos.");return r.json() as Promise<Data>;})
      .then(d=>{if(active)setData(d);})
      .catch(e=>{if(active)setMessage((e as Error).message);});
    return()=>{active=false;};
  },[organizationId]);
  function current(user:string,module:Module):Access{
    const pending=draft[key(user,module)];
    if(pending)return pending;
    const saved=data?.permissions.find(p=>p.user_id===user&&p.module===module);
    return {canView:saved?.can_view!==false,canEdit:saved?.can_edit!==false&&saved?.can_view!==false};
  }
  function change(user:string,module:Module,field:"canView"|"canEdit",value:boolean){
    const previous=current(user,module);
    const next={...previous,[field]:value};
    if(field==="canView"&&!value)next.canEdit=false;
    if(field==="canEdit"&&value)next.canView=true;
    setDraft(d=>({...d,[key(user,module)]:next}));
    setMessage("");
  }
  async function save(user:string,module:Module){
    const id=key(user,module),next=current(user,module);
    setBusy(id);setMessage("");
    try{
      const r=await fetch("/api/company/module-permissions",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({organizationId,userId:user,module,canView:next.canView,canEdit:next.canEdit})
      });
      if(!r.ok)throw new Error("No se pudo guardar. Comprueba tus permisos.");
      await load();
      setDraft(d=>{const copy={...d};delete copy[id];return copy;});
      setMessage("Permiso guardado y registrado en auditoría.");
    }catch(e){setMessage((e as Error).message);}
    finally{setBusy(null);}
  }
  return <section className="card" id="permisos-empleados" style={{scrollMarginTop:100}}>
    <h2>Permisos de empleados · ver y editar</h2>
    <p>Controla los accesos por persona y módulo. Desmarcar <strong>Ver</strong> oculta los datos del módulo; desmarcar <strong>Editar</strong> conserva solo consulta.</p>
    <p><strong>Protección permanente:</strong> editar no concede facultades de administración. Solo dueño/admin puede modificar políticas, asignar días, alterar saldos o gestionar estos permisos. El servidor verifica cada solicitud.</p>
    {!data&&<p role="status">{message||"Cargando miembros y permisos…"}</p>}
    {data?.members.length===0&&<p>No hay empleados activos a quienes asignar permisos.</p>}
    {data?.members.map(member=><div key={member.user_id} style={{borderTop:"1px solid var(--border, currentColor)",paddingTop:14,marginTop:14}}>
      <strong>{member.display_name}</strong> <small>({member.role})</small>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(245px,1fr))",gap:12,marginTop:12}}>
      {modules.map(module=>{
        const id=key(member.user_id,module.key),access=current(member.user_id,module.key);
        const saved=data?.permissions.find(x=>x.user_id===member.user_id&&x.module===module.key);
        const changed=access.canView!==(saved?.can_view!==false)||access.canEdit!==(saved?.can_edit!==false&&saved?.can_view!==false);
        return <div key={module.key} style={{padding:12,border:"1px solid var(--border, currentColor)",borderRadius:12}}>
          <strong>{module.name}</strong><p style={{margin:"6px 0"}}><small>{module.description}</small></p>
          <label style={{display:"inline-flex",alignItems:"center",gap:6,marginRight:18}}>
            <input type="checkbox" checked={access.canView} onChange={e=>change(member.user_id,module.key,"canView",e.target.checked)}/> Ver
          </label>
          <label style={{display:"inline-flex",alignItems:"center",gap:6}}>
            <input type="checkbox" checked={access.canEdit} onChange={e=>change(member.user_id,module.key,"canEdit",e.target.checked)}/> Editar / operar
          </label>
          <div style={{marginTop:10}}>
            <Button variant="secondary" disabled={!changed||busy!==null} onClick={()=>void save(member.user_id,module.key)}>
              {busy===id?"Guardando…":"Guardar permisos"}
            </Button>
          </div>
        </div>;
      })}
      </div>
    </div>)}
    {message&&data&&<p role="status">{message}</p>}
    {data&&<details style={{marginTop:16}}>
      <summary>Últimos cambios de permisos (auditoría)</summary>
      {data.history.length===0?<p>Sin cambios registrados.</p>:
        <ul>{data.history.map((h,i)=><li key={h.changed_at+":"+i}>
          {new Date(h.changed_at).toLocaleString("es-MX")} · {data?.members.find(m=>m.user_id===h.target_user_id)?.display_name??"Miembro"}
          {" · "}{h.module==="time_off"?"Time Off":"Time Tracking"}
          {" · Ver: "}{h.new_view?"Sí":"No"}{" · Editar: "}{h.new_edit?"Sí":"No"}
        </li>)}</ul>}
    </details>}
  </section>;
}
