import Link from 'next/link';
import {notFound} from 'next/navigation';
import {createAdminSupabase} from '../../../../lib/admin';
import {operationsStaff} from '../../../../lib/operations-server';
import {requireTalent} from '../../../../lib/talent/server/authz';
import {profileActive} from '../../../../lib/talent/directory/model';
export const dynamic='force-dynamic';
export const metadata={title:'Solicitudes privadas Talent · Garciloga',robots:{index:false,follow:false}};
export default async function TalentDirectoryReview({searchParams}:{searchParams:Promise<{result?:string}>}){
 const staff=await operationsStaff();if(!staff)notFound();
 const db=createAdminSupabase(),q=await searchParams;
 const r=await db.from('talent_directory_requests')
  .select('id,organization_id,client_id,vacancy_id,profile_id,network_id,program_key,service,created_at,cancelled_at')
  .order('created_at',{ascending:false}).limit(100);
 if(r.error)throw Error('TALENT_UNAVAILABLE');
 const orgs=[...new Set((r.data??[]).map(x=>x.organization_id))];
 const permitted=new Set((await Promise.all(orgs.map(async id=>{
  try{await requireTalent(id,'candidates.write','talent.network');return id;}catch{return null;}
 }))).filter((x):x is string=>!!x));
 const requests=(r.data??[]).filter(x=>permitted.has(x.organization_id));
 const ids=requests.map(x=>x.id),pids=requests.map(x=>x.profile_id);
 const [invitations,profiles,companies]=await Promise.all([
  ids.length?db.from('talent12_network_invitations').select('request_id,decision,expires_at').in('request_id',ids):Promise.resolve({data:[],error:null}),
  pids.length?db.from('talent_directory_profiles').select('id,discoverable,revoked_at,consent_at,consent_expires_at').in('id',pids):Promise.resolve({data:[],error:null}),
  orgs.length?db.from('organizations').select('id,name').in('id',orgs):Promise.resolve({data:[],error:null})
 ]);
 if(invitations.error||profiles.error||companies.error)throw Error('TALENT_UNAVAILABLE');
 return <main className="wrap"><h1>Talent · Solicitudes privadas de empresas</h1><p><Link href="/admin">Administración</Link> · <Link href="/admin/talent/sourcing">Talent Network</Link></p>
 <p>Revisión humana y autorización de contacto. Cada candidato eligió participar voluntariamente; su identidad se muestra a la empresa solo después de aceptar una invitación específica. Las evaluaciones se realizan en Interview OS.</p>
 {q.result&&<p role="status">{q.result==='invited'?'Invitación preparada: disponible en el portal privado del participante.':q.result==='blocked'?'No se pudo invitar: revisa vigencia, permisos, cliente y publicación privada.':'Revisa los permisos de la solicitud.'}</p>}
 <section className="card"><h2>Pendientes y seguimiento ({requests.length})</h2>
 {!requests.length&&<p>No hay solicitudes empresariales autorizadas en tu ámbito.</p>}
 <ul style={{listStyle:'none',padding:0,display:'grid',gap:12}}>{requests.map(x=>{
  const invitation=(invitations.data??[]).find(i=>i.request_id===x.id);
  const active=!!(profiles.data??[]).find(p=>p.id===x.profile_id&&profileActive(p));
  const state=x.cancelled_at?'Cancelada':!active?'Sin consentimiento vigente':invitation?.decision==='accepted'?'Aceptada':invitation?.decision==='declined'?'Rechazada':invitation?'Invitada':'Esperando revisión';
  return <li key={x.id} className="card"><strong>{(companies.data??[]).find(c=>c.id===x.organization_id)?.name??'Empresa'}</strong> · {x.program_key}
    <p>Servicio: {x.service==='both'?'Evaluación y presentación':x.service==='evaluation'?'Evaluación':'Presentación'} · {state}</p>
    <p className="muted">Solicitud {new Date(x.created_at).toLocaleString('es-MX')} · Ref. {x.id}</p>
    {!invitation&&!x.cancelled_at&&active&&<form method="post" action="/api/admin/talent/directorio">
     <input type="hidden" name="request_id" value={x.id}/>
     <button className="btn">Preparar invitación privada con consentimiento</button>
    </form>}
    {invitation?.decision==='accepted'&&<p><Link href={'/talent/'+x.organization_id+'/assessment'}>Abrir evaluaciones</Link> · <Link href={'/talent/'+x.organization_id+'/hiring'}>Abrir presentación de candidatos</Link></p>}
   </li>;
 })}</ul></section></main>;
}
