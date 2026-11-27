import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../../lib/workspace-sandbox';
import {academyEditor} from '../../../../../lib/company-academy-server';
import {academyToText,type AcademyItem} from '../../../../../lib/company-academy';
import {ROLE_WORKFLOWS} from '../../../../../lib/career-role-workflows';
import "../../../../design-system/tokens.css";
import "../../../../design-system/app-components.css";
import { Button, TextArea, TextField } from "../../../../ui";
export const dynamic='force-dynamic';
const ERRORS:Record<string,string>={INVALID_TEXT:'El título necesita 3 a 120 caracteres y la bienvenida 20 a 3000.',LOW_CONTRAST:'Ese color no deja leer el texto blanco (contraste menor a 4.5:1). Elige uno más oscuro o déjalo vacío.',
 ITEMS_SECTION:'Un título de sección necesita 2 a 80 caracteres.',ITEMS_NO_SECTION:'Empieza con una sección: «# Nombre de la sección».',ITEMS_FORMAT:'Cada elemento empieza con «- actividad:», «- recurso:» o «- nota:».',
 ITEMS_POSITION:'Hay un puesto que no existe en la lista de puestos.',ITEMS_ACTIVITY:'Hay un número de actividad que no está en el catálogo activo.',ITEMS_TITLE:'Cada recurso o nota necesita un título de 3 a 160 caracteres.',
 ITEMS_URL:'Los recursos necesitan un enlace https.',ITEMS_BODY:'Las notas necesitan al menos 10 caracteres de texto (máximo 4000).',ITEMS_TOO_MANY:'Máximo 200 elementos.',FORBIDDEN:'No tienes permiso para editar la academia.',SAVE_FAILED:'No se pudo guardar. Inténtalo de nuevo.'};

/** B3.3 · Editor de la academia (owner/admin o permiso de marca). */
export default async function EditAcademy({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<Record<string,string|undefined>>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const e=await academyEditor(org);if(!e)redirect(`/teams/${org}/academy`);
 const q=await searchParams;
 const [academy,items,catalog,members]=await Promise.all([
  e.admin.from('organization_academies').select('title,welcome,accent,published').eq('organization_id',org).maybeSingle(),
  e.admin.from('organization_academy_items').select('section,kind,activity_id,title,body,url,positions,audience').eq('organization_id',org).order('position'),
  e.admin.from('learning_activity_catalog').select('id,title').eq('active',true).order('id').limit(500),
  e.admin.from('organization_memberships').select('user_id,display_name,role,member_kind').eq('organization_id',org).eq('active',true).order('display_name').limit(2000),
 ]);
 if(academy.error||items.error||catalog.error||members.error)throw Error('ACADEMY_UNAVAILABLE');
 const canKind=e.role==='owner'||e.role==='admin';
 const text=academyToText(((items.data??[]) as AcademyItem[]).map(i=>({...i,activity_id:i.activity_id??undefined,body:i.body??undefined,url:i.url??undefined,audience:(i.audience??'all') as AcademyItem['audience']})));
 return <LocalizedContent><main className="wrap team-development-page gds-app"><header className="gx-heading"><p className="gx-eyebrow">Academia privada</p><h1>Editar academia</h1></header>
  <p>Solo las personas activas de tu empresa ven la academia publicada. Tu logo y portada salen de la configuración de marca; Garciloga siempre permanece visible.</p>
  {q.error&&<p role="alert">{ERRORS[q.error]??ERRORS.SAVE_FAILED}{q.line?` (línea ${q.line})`:''}</p>}{q.saved&&<p role="status">Academia guardada.</p>}
  <form className="card" method="post" action="/api/teams/academy"><input type="hidden" name="organization_id" value={org}/>
   <TextField label="Título" name="title" maxLength={120} minLength={3} defaultValue={academy.data?.title??''} isRequired />
   <TextArea label="Bienvenida" name="welcome" maxLength={3000} minLength={20} defaultValue={academy.data?.welcome??''} isRequired rows={4} />
   <TextField label="Color de acento (opcional, formato #1a5c45; debe dejar leer texto blanco)" name="accent" defaultValue={academy.data?.accent??''} />
   <TextArea label="Contenido" name="items" placeholder={'# Primeros pasos\n- actividad: 12\n- recurso: Manual interno | https://… | Léelo en tu primera semana\n- nota: Horarios | El equipo se reúne los lunes a las 10:00 [puestos: customer_success]'} defaultValue={text} rows={16} />
   <details><summary>Cómo escribir el contenido</summary><ul>
    <li>«# Nombre» abre una sección.</li><li>«- actividad: número» agrega una actividad del catálogo de Garciloga.</li>
    <li>«- recurso: Título | https://… | descripción» agrega un enlace de tu empresa.</li><li>«- nota: Título | texto» agrega un aviso.</li>
    <li>Agrega «[para: partners]» o «[para: empleados]» al final para mostrarlo solo a partners externos o solo a personas empleadas.</li>
    <li>Agrega «[puestos: clave, clave]» al final para mostrarlo solo a esos puestos. Claves: {Object.keys(ROLE_WORKFLOWS).join(', ')}.</li></ul></details>
   <details><summary>Actividades del catálogo ({(catalog.data??[]).length})</summary><ul style={{maxHeight:280,overflowY:'auto'}}>{(catalog.data??[]).map(a=><li key={a.id}>{a.id} · {a.title}</li>)}</ul></details>
   <label style={{display:'flex',gap:8,alignItems:'center',minHeight:44}}><input type="checkbox" name="published" value="1" defaultChecked={academy.data?.published??false}/>Publicar para las personas de la empresa</label>
   <Button type="submit">Guardar academia</Button></form>
  {canKind&&<section className="card"><h2>Partners externos</h2><p>Las personas marcadas como partners ven el contenido «para partners» y no participan en feedback interno ni sucesión. Owner y admin no pueden ser partners.</p>
   <details><summary>Personas ({(members.data??[]).length})</summary><ul style={{maxHeight:320,overflowY:'auto'}}>{(members.data??[]).filter(m=>!['owner','admin'].includes(m.role)&&m.user_id!==e.session.user.id).map(m=><li key={m.user_id} style={{display:'flex',gap:8,alignItems:'center',minHeight:44}}>
    <span translate="no">{m.display_name}</span> · {m.member_kind==='partner'?'Partner':'Persona empleada'}
    <form method="post" action="/api/teams/academy"><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="member_kind"/><input type="hidden" name="user_id" value={m.user_id}/><input type="hidden" name="kind" value={m.member_kind==='partner'?'employee':'partner'}/>
     <Button variant="secondary" type="submit">{m.member_kind==='partner'?'Marcar como persona empleada':'Marcar como partner'}</Button></form></li>)}</ul></details></section>}
  <p><Link className="btn secondary" href={`/teams/${org}/academy`}>Ver academia</Link> <Link className="btn secondary" href={`/teams/${org}/settings`}>Logo y portada</Link></p>
 </main></LocalizedContent>;
}
