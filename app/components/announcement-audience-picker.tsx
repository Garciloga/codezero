'use client';
import {useEffect,useRef,useState} from 'react';
import {ANNOUNCEMENT_ROLES} from '../../lib/announcements-policy.mjs';
import { Button } from "../ui";
type Org={id:string;name:string};type Team={id:string;name:string;members:number};type Person={id:string;name:string;email:string};
type Initial={organization_id:string|null;audience_roles:string[];audience_team_ids:string[];audience_user_ids:string[]};
/** Selector de audiencia: empresa → grupos → personas, con vista previa del alcance. Emite los mismos campos del formulario. */
export default function AnnouncementAudiencePicker({orgs,initial}:{orgs:Org[];initial:Initial|null}){
 const [scope,setScope]=useState(initial?.organization_id?'organization':'global');
 const [org,setOrg]=useState(initial?.organization_id??'');
 const [roles,setRoles]=useState<string[]>(initial?.audience_roles??[]);
 const [teams,setTeams]=useState<Team[]>([]);const [teamIds,setTeamIds]=useState<string[]>(initial?.audience_team_ids??[]);
 const [people,setPeople]=useState<Person[]>([]);const [q,setQ]=useState('');const [hits,setHits]=useState<Person[]>([]);
 const [reach,setReach]=useState<{state:'idle'|'loading'|'ok'|'error';count?:number}>({state:'idle'});
 const orgId=scope==='organization'?org:'';const first=useRef(true);
 // Etiquetas de personas ya guardadas al editar.
 useEffect(()=>{const ids=initial?.audience_user_ids??[];if(!ids.length)return;
  fetch('/api/admin/announcements/options?kind=people&ids='+ids.join(',')).then(r=>r.ok?r.json():{people:[]}).then(d=>setPeople(ids.map(id=>d.people.find((p:Person)=>p.id===id)??{id,name:id.slice(0,8),email:''})));},[initial]);
 // Grupos de la empresa elegida; al cambiar de empresa se limpian grupos y personas ajenas.
 useEffect(()=>{if(!orgId){setTeams([]);setTeamIds([]);return;}
  fetch('/api/admin/announcements/options?kind=teams&org='+orgId).then(r=>r.ok?r.json():{teams:[]}).then(d=>{setTeams(d.teams);setTeamIds(ids=>ids.filter(id=>d.teams.some((t:Team)=>t.id===id)));});
  if(!first.current)setPeople([]);first.current=false;},[orgId]);
 useEffect(()=>{if(q.trim().length<2){setHits([]);return;}const t=setTimeout(()=>{
  fetch('/api/admin/announcements/options?'+new URLSearchParams({kind:'people',q,...(orgId?{org:orgId}:{})})).then(r=>r.ok?r.json():{people:[]}).then(d=>setHits(d.people));},250);return()=>clearTimeout(t);},[q,orgId]);
 useEffect(()=>{if(scope==='organization'&&!org){setReach({state:'idle'});return;}setReach({state:'loading'});const t=setTimeout(()=>{
  fetch('/api/admin/announcements/preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({organization_id:orgId||null,roles,teams:teamIds,users:people.map(p=>p.id)})})
   .then(r=>r.ok?r.json():Promise.reject()).then(d=>setReach({state:'ok',count:d.count}),()=>setReach({state:'error'}));},300);return()=>clearTimeout(t);},[scope,org,orgId,roles,teamIds,people]);
 const toggle=(list:string[],v:string)=>list.includes(v)?list.filter(x=>x!==v):[...list,v];
 return <fieldset><legend>Audiencia</legend>
  <input type="hidden" name="scope" value={scope}/><input type="hidden" name="organization_id" value={orgId}/>
  <input type="hidden" name="audience_team_ids" value={teamIds.join(',')}/><input type="hidden" name="audience_user_ids" value={people.map(p=>p.id).join(',')}/>
  {roles.map(r=><input key={r} type="hidden" name="audience_roles" value={r}/>)}
  <label><input type="radio" checked={scope==='global'} onChange={()=>setScope('global')}/> Todos los usuarios de Garciloga</label>
  <label><input type="radio" checked={scope==='organization'} onChange={()=>setScope('organization')}/> Una empresa</label>
  {scope==='organization'&&<label>Empresa<select value={org} onChange={e=>setOrg(e.target.value)} required><option value="">— Selecciona —</option>{orgs.map(o=><option key={o.id} value={o.id} translate="no">{o.name}</option>)}</select></label>}
  <p className="muted">Filtros opcionales; si eliges varios, la persona debe cumplir todos.</p>
  <div role="group" aria-label="Roles">{Object.entries(ANNOUNCEMENT_ROLES).map(([k,v])=><label key={k} style={{marginRight:12}}><input type="checkbox" checked={roles.includes(k)} onChange={()=>setRoles(r=>toggle(r,k))}/> {v}</label>)}</div>
  {orgId&&<div role="group" aria-label="Grupos"><strong>Grupos</strong>{!teams.length&&<p className="muted">Esta empresa no tiene grupos.</p>}
   {teams.map(t=><label key={t.id} style={{display:'block'}}><input type="checkbox" checked={teamIds.includes(t.id)} onChange={()=>setTeamIds(ids=>toggle(ids,t.id))}/> <span translate="no">{t.name}</span> <span className="muted">· {t.members} personas</span></label>)}</div>}
  <label>Personas{orgId?' (solo integrantes de la empresa)':''}<input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Nombre o correo" autoComplete="off" aria-controls="announcement-people-hits"/></label>
  {hits.length>0&&<ul id="announcement-people-hits" className="card" role="listbox" aria-label="Sugerencias">{hits.filter(h=>!people.some(p=>p.id===h.id)).map(h=><li key={h.id}><Button variant="secondary" onClick={()=>{setPeople(p=>[...p,h]);setQ('');setHits([]);}}>{h.name} <span className="muted">{h.email}</span></Button></li>)}</ul>}
  {people.length>0&&<p aria-label="Personas elegidas">{people.map(p=><span key={p.id} className="pill" style={{marginRight:6}}>{p.name} <Button variant="secondary" aria-label={'Quitar '+p.name} onClick={()=>setPeople(x=>x.filter(y=>y.id!==p.id))} style={{border:0,background:'none',cursor:'pointer'}}>×</Button></span>)}</p>}
  <p className="card" role="status" aria-live="polite"><strong>Alcance: </strong>{reach.state==='ok'?(reach.count===0?'Nadie recibiría este comunicado. Revisa los filtros.':`Llegará a ${reach.count} persona${reach.count===1?'':'s'} activa${reach.count===1?'':'s'}.`):reach.state==='loading'?'Calculando…':reach.state==='error'?'No se pudo calcular el alcance.':'Selecciona una empresa.'}</p>
 </fieldset>;
}
