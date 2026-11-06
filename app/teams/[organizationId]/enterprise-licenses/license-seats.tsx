'use client';
import {useState} from 'react';
type Right={entitlement_key:string;quantity:number;paid_until:string;order_id:string};
type Member={user_id:string;role:string};
type Assignment={entitlement_key:string;user_id:string;order_id:string};
export default function EnterpriseLiveLicenseSeats({organizationId,grants,members,assignments}:{
 organizationId:string;grants:Right[];members:Member[];assignments:Assignment[];
}){
 const [right,setRight]=useState(grants[0]?.entitlement_key??'');
 const [member,setMember]=useState(members[0]?.user_id??'');
 const [items,setItems]=useState(assignments);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const selected=grants.find(x=>x.entitlement_key===right);
 const used=selected?items.filter(x=>x.order_id===selected.order_id&&x.entitlement_key===right):[];
 const already=used.some(x=>x.user_id===member);
 const update=async(assign:boolean)=>{
  if(!selected||!member||busy)return;
  setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/enterprise-modular/live-license-seats',{
    method:'POST',credentials:'same-origin',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({organization_id:organizationId,entitlement_key:right,user_id:member,assign})
   });
   if(!response.ok){setMessage('No fue posible modificar la licencia. Verifica el contrato y tus permisos.');return;}
   if(assign)setItems(old=>old.some(x=>x.order_id===selected.order_id&&x.entitlement_key===right&&x.user_id===member)
     ?old:[...old,{order_id:selected.order_id,entitlement_key:right,user_id:member}]);
   else setItems(old=>old.filter(x=>!(x.order_id===selected.order_id&&x.entitlement_key===right&&x.user_id===member)));
   setMessage(assign?'Licencia asignada.':'Licencia retirada.');
  }catch{setMessage('No fue posible conectarse. Inténtalo de nuevo.');}
  finally{setBusy(false);}
 };
 if(!grants.length)return <p>No hay licencias Enterprise Modular pagadas y vigentes para administrar.</p>;
 return <section style={{display:'grid',gap:16,maxWidth:740}}>
  <p>Asigna exclusivamente los accesos incluidos en un periodo de pago verificado. La organización dispone de un máximo de empleados autorizado para cada módulo.</p>
  <label>Función contratada
   <select value={right} onChange={e=>setRight(e.target.value)} style={{display:'block',width:'100%',padding:12,marginTop:7,borderRadius:12}}>
    {grants.map(x=><option key={x.order_id+':'+x.entitlement_key} value={x.entitlement_key}>{x.entitlement_key}</option>)}
   </select>
  </label>
  <p aria-live="polite"><strong>{used.length} de {selected?.quantity??0}</strong> licencias asignadas. Vigencia: {selected?.paid_until?new Date(selected.paid_until).toLocaleDateString('es-MX'):''}.</p>
  <label>Empleado de esta empresa
   <select value={member} onChange={e=>setMember(e.target.value)} style={{display:'block',width:'100%',padding:12,marginTop:7,borderRadius:12}}>
    {members.map(x=><option key={x.user_id} value={x.user_id}>{x.role} · {x.user_id.slice(0,8)}</option>)}
   </select>
  </label>
  <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
   <button type="button" disabled={busy||!member||already||used.length>=(selected?.quantity??0)} onClick={()=>update(true)} className="btn">Asignar licencia</button>
   <button type="button" disabled={busy||!member||!already} onClick={()=>update(false)} className="btn">Retirar licencia</button>
  </div>
  {message&&<p role="status">{message}</p>}
 </section>;
}