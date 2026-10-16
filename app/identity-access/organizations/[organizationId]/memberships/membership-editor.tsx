'use client';
import {useRouter} from 'next/navigation';
import {FormEvent,useState} from 'react';
import type {VisibleIdentityMember} from '../../../../../lib/identity-access/member-directory.mjs';

type Props = {
  member:VisibleIdentityMember;
  allMembers:ReadonlyArray<VisibleIdentityMember>;
  actorRole:'owner'|'admin';
  organizationId:string;
};
export default function MembershipEditor({member,allMembers,actorRole,organizationId}:Props) {
  const router=useRouter();
  const [role,setRole]=useState(member.role);
  const [reportsTo,setReportsTo]=useState(member.reportsTo??'');
  const [active,setActive]=useState(true);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const options=actorRole==='owner' ? ['owner','admin','manager','supervisor','learner'] : ['admin','manager','supervisor','learner'];
  // An admin may never edit an owner, even if the UI is tampered with.
  if(actorRole==='admin' && member.role==='owner') return <p>Solo un propietario puede modificar esta cuenta.</p>;
  const availableManagers=allMembers.filter(m=>m.id!==member.id &&
    ['owner','admin','manager','supervisor'].includes(m.role));
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(busy)return;
    if(!active && !window.confirm('¿Desactivar el acceso de este miembro?'))return;
    setStatus('');setBusy(true);
    const form=new FormData();
    form.set('organization_id',organizationId);
    form.set('target_user_id',member.id);
    form.set('role',role);form.set('active',active?'1':'0');
    if(role!=='owner' && reportsTo) form.set('reports_to',reportsTo);
    try{
      const result=await fetch('/api/identity-access/memberships/update',{
        method:'POST',credentials:'same-origin',cache:'no-store',body:form
      });
      if(result.status===204){setStatus('Membresía actualizada.');router.refresh();}
      else if(result.status===401)setStatus('Tu sesión venció. Inicia sesión nuevamente.');
      else if(result.status===403 || result.status===404)setStatus('No tienes autorización para este cambio.');
      else if(result.status===429)setStatus('Demasiadas solicitudes. Intenta más tarde.');
      else if(result.status===409)setStatus('El cambio entra en conflicto con las reglas de la organización.');
      else setStatus('No pudimos completar el cambio. Revisa los datos e inténtalo de nuevo.');
    } catch {setStatus('No pudimos conectar. Inténtalo de nuevo.');}
    finally {setBusy(false);}
  }
  return <form method="post" action="/api/identity-access/memberships/update" onSubmit={save}
    className="grid" style={{gap:12}} aria-busy={busy}>
    <label htmlFor={'role-'+member.id}>Nuevo rol</label>
    <select name="role" id={'role-'+member.id} value={role} disabled={busy}
      onChange={e=>{setRole(e.target.value as Props['member']['role']);if(e.target.value==='owner')setReportsTo('');}}>
      {options.map(r=><option key={r} value={r}>{r}</option>)}
    </select>
    {role!=='owner' && <><label htmlFor={'manager-'+member.id}>Responsable</label>
      <select id={'manager-'+member.id} name="reports_to" value={reportsTo} disabled={busy}
        onChange={e=>setReportsTo(e.target.value)}>
        <option value="">Sin responsable</option>
        {availableManagers.map(m=><option value={m.id} key={m.id}>{m.name} ({m.role})</option>)}
      </select></>}
    <label><input type="checkbox" name="active" value="1" checked={active} disabled={busy}
      onChange={e=>setActive(e.target.checked)}/> Acceso activo</label>
    <input type="hidden" name="organization_id" value={organizationId}/>
    <input type="hidden" name="target_user_id" value={member.id}/>
    <button type="submit" className="btn secondary" disabled={busy}>
      {busy?'Guardando…':'Guardar acceso'}
    </button>
    {status && <p role="status" aria-live="polite">{status}</p>}
  </form>;
}
