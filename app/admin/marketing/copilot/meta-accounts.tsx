'use client';
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import styles from './meta-accounts.module.css';

type Page={id:string;name:string;instagramId:string|null;facebookReady:boolean;
  instagramReady:boolean;needsFacebookScopes:string[];needsInstagramScopes:string[];hasPublishingTask:boolean};
type Catalog={pages:Page[];truncated:boolean;canPublish:false;connectionType:string};
type Status='pending_page_selection'|'pending_publish_review'|string|null;
export default function MetaAssetsPanel({configured,status}:{configured:boolean;status:Status}){
 const router=useRouter();
 const connected=configured&&(status==='pending_page_selection'||status==='pending_publish_review');
 const [catalog,setCatalog]=useState<Catalog|null>(null);
 const [selectedPage,setSelectedPage]=useState('');
 const [facebook,setFacebook]=useState(false);
 const [instagram,setInstagram]=useState(false);
 const [loading,setLoading]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 useEffect(()=>{
  if(!connected)return;
  let alive=true;
  setLoading(true);
  fetch('/api/admin/marketing/copilot/meta/pages',{cache:'no-store',credentials:'same-origin'})
   .then(async response=>{
     if(!response.ok)throw Error('La consulta de Meta no está disponible. Comprueba el token y los permisos.');
     return response.json() as Promise<Catalog>;
   })
   .then(data=>{if(alive){setCatalog(data);setSelectedPage(data.pages[0]?.id??'');}})
   .catch(()=>{if(alive)setError('No se pudo verificar la lista de páginas de Meta.');})
   .finally(()=>{if(alive)setLoading(false);});
  return()=>{alive=false;};
 },[connected]);
 const page=catalog?.pages.find(item=>item.id===selectedPage);
 async function saveSelection(){
  if(!selectedPage||busy||(!facebook&&!instagram))return;
  setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/admin/marketing/copilot/meta/select',{
     method:'POST',credentials:'same-origin',cache:'no-store',
     headers:{'Content-Type':'application/json'},
     body:JSON.stringify({pageId:selectedPage,networks:[...(facebook?['facebook']:[]),...(instagram?['instagram']:[])]}),
   });
   if(!response.ok)throw Error();
   const data=await response.json() as {saved?:boolean;canPublish?:boolean};
   if(!data.saved||data.canPublish!==false)throw Error();
   setMessage('Selección guardada. Publicar sigue desactivado hasta completar el control operativo.');
   router.refresh();
  }catch{setError('Meta no confirmó esta selección o no se pudo guardar. Comprueba los permisos.');}
  finally{setBusy(false);}
 }
 async function disconnect(){
  if(busy)return;
  setBusy(true);setError('');setMessage('');
  try{
   const response=await fetch('/api/admin/marketing/copilot/meta/revoke',{
     method:'POST',credentials:'same-origin',cache:'no-store',
   });
   if(!response.ok)throw Error();
   const data=await response.json() as {disconnected?:boolean};
   if(!data.disconnected)throw Error();
   setMessage('Acceso local eliminado. Para retirar también el permiso en Meta, revoca la aplicación desde Meta.');
   setCatalog(null);router.refresh();
  }catch{setError('No se pudo confirmar la desconexión; el estado anterior permanece sin verificar.');}
  finally{setBusy(false);}
 }
 if(!connected)return null;
 return <section className={styles.wrapper} aria-labelledby="meta-accounts-title">
  <div className={styles.header}>
    <div>
     <p className={styles.eyebrow}>Meta · Revisión de activos</p>
     <h3 id="meta-accounts-title">Seleccionar cuentas autorizadas</h3>
    </div>
    <span className={styles.pill}>PUBLICACIÓN DESACTIVADA</span>
  </div>
  <p>Las páginas se consultan directamente a Meta. El acceso a una página o a Instagram solo se considera verificable cuando Meta confirma las tareas y los permisos requeridos.</p>
  {loading&&<p role="status">Comprobando cuentas vinculadas…</p>}
  {catalog&&<div className={styles.body}>
    {catalog.pages.length===0
     ?<p>No hay páginas elegibles visibles con este permiso. Revisa la aplicación y los accesos concedidos.</p>
     :<>
      <label className={styles.field}>Página empresarial
       <select value={selectedPage} onChange={e=>{setSelectedPage(e.target.value);setFacebook(false);setInstagram(false);}}>
        {catalog.pages.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
       </select>
      </label>
      {page&&<div className={styles.options}>
       <label><input type="checkbox" checked={facebook} disabled={!page.facebookReady||busy} onChange={e=>setFacebook(e.target.checked)}/>
        Facebook · {page.facebookReady?'Autorización verificable':'Faltan tareas o permisos'}</label>
       <label><input type="checkbox" checked={instagram} disabled={!page.instagramReady||busy} onChange={e=>setInstagram(e.target.checked)}/>
        Instagram · {page.instagramReady?'Cuenta profesional vinculada':'No verificable / no vinculada'}</label>
       {!page.hasPublishingTask&&<p className={styles.hint}>La página no reporta una tarea autorizada para crear contenido.</p>}
       {(page.needsFacebookScopes.length>0||page.needsInstagramScopes.length>0)&&
        <p className={styles.hint}>Permisos por revisar: {Array.from(new Set([...page.needsFacebookScopes,...page.needsInstagramScopes])).join(', ')}</p>}
      </div>}
      {catalog.truncated&&<p className={styles.hint}>Meta devolvió una lista parcial. Solo se pueden elegir las páginas verificadas que aparecen aquí.</p>}
      <button className="btn" type="button" onClick={saveSelection}
        disabled={busy||!selectedPage||(!facebook&&!instagram)}>Guardar selección para revisión</button>
     </>}
   </div>}
  <div className={styles.footer}>
   <button className="btn secondary" type="button" onClick={disconnect} disabled={busy}>Desconectar Meta y borrar credenciales locales</button>
   <p className={styles.hint}>La desconexión local no revoca automáticamente el permiso en Facebook. Puedes revocarlo desde la configuración de integraciones de Meta.</p>
  </div>
  {message&&<p role="status" className={styles.ok}>{message}</p>}
  {error&&<p role="alert" className={styles.error}>{error}</p>}
 </section>;
}
