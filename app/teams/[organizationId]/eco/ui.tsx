import type {ReactNode} from 'react';
import {ERROR_LABELS,KIND_LABELS,launchTasksToText,type LaunchTask,type ModuleKey,type RubricCriterion} from '../../../../lib/eco/ecosystem';
import type {EcoItem} from '../../../../lib/eco/server';
import RichBody from './rich-body';
import RichEditor from './rich-editor';

const DONE:Record<string,string>={save:'Guardado.',publish:'Publicado.',submit:'Enviado a revisión.',approve:'Aprobado y publicado.',reject:'Devuelto a borrador.',retire:'Retirado.',
 assign:'Asignación registrada.',progress:'Avance guardado.',grade:'Calificación guardada.',review:'Repaso registrado.',prefs:'Preferencias guardadas.',register:'Inscripción registrada.',
 cancel:'Inscripción cancelada.',attendance:'Asistencia registrada.',portal:'Portal actualizado.',launch:'Plan de incorporación creado.',task:'Tarea actualizada.',guild_join:'Te uniste a la comunidad.',
 guild_leave:'Saliste de la comunidad.',guild_add:'Persona agregada.',post:'Publicado en la comunidad.',report:'Gracias, el reporte llegó a moderación.',moderate:'Moderación aplicada.',
 offline:'Disponible sin conexión por 14 días.',starter:'Contenido inicial instalado como borrador.',enabled:'Módulo activado.',auto:'Autoasignación actualizada.',asset:'Archivo agregado.',credential:'Credencial otorgada.',invite:'Invitación creada.',asset_removed:'Archivo eliminado.',disabled:'Módulo desactivado.'};

export function Flash({q}:{q:{done?:string;error?:string;result?:string}}){
 return <>{q.done&&<p role="status" className="eco-flash">{DONE[q.done]??'Listo.'}{q.done==='register'&&q.result==='waitlisted'?' Quedaste en lista de espera.':''}{q.done==='assign'&&q.result?` Personas avisadas: ${q.result}.`:''}{q.result==='SERVER_VALIDATION_REQUIRED'?' Este contenido requiere validación en el servidor.':''}</p>}
  {q.error&&<p role="alert" className="eco-flash eco-error">{ERROR_LABELS[q.error]??ERROR_LABELS.SAVE_FAILED}</p>}</>;
}

/** Botón de acción con formulario POST al API común. */
export function Act({org,action,module,item,label,extra,secondary,children}:{org:string;action:string;module?:string;item?:string;label:string;extra?:Record<string,string>;secondary?:boolean;children?:ReactNode}){
 return <form method="post" action="/api/teams/eco" className="eco-act">
  <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value={action}/>
  {module&&<input type="hidden" name="module" value={module}/>}{item&&<input type="hidden" name="item_id" value={item}/>}
  {Object.entries(extra??{}).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}
  {children}<button className={secondary?'btn secondary':'btn'} type="submit">{label}</button></form>;
}

const local=(iso:string|null)=>iso?new Date(iso).toISOString().slice(0,16):'';
/** Formulario único de creación/edición; los campos visibles dependen del módulo. */
export function ItemForm({org,module,kind,kinds,item,parents,teams,assets=[],credentials=[]}:{org:string;module:ModuleKey;kind:string;kinds:readonly string[];item?:EcoItem|null;parents:EcoItem[];teams:{id:string;name:string}[];assets?:{id:string;name:string;mime:string}[];credentials?:{id:string;name:string}[]}){
 const c=(item?.content??{}) as {body?:string;question?:string;options?:string[];answer?:number;tasks?:LaunchTask[];rubric?:RubricCriterion[];visibility?:string;high_integrity?:boolean;offline_allowed?:boolean;language?:string};
 return <form method="post" action="/api/teams/eco" className="card eco-form">
  <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="save"/><input type="hidden" name="module" value={module}/>
  {item&&<input type="hidden" name="item_id" value={item.id}/>}
  <label>Tipo<select name="kind" defaultValue={item?.kind??kind} required>{kinds.map(k=><option key={k} value={k}>{KIND_LABELS[k]??k}</option>)}</select></label>
  <label>Título<input name="title" required minLength={3} maxLength={200} defaultValue={item?.title}/></label>
  <label>Resumen<textarea name="summary" maxLength={2000} rows={2} defaultValue={item?.summary}/></label>
  {module!=='pulse'&&<RichEditor name="body" label="Contenido" defaultValue={c.body} org={org} assets={assets}/>}
  {module==='studio'&&['course','program'].includes(item?.kind??kind)&&credentials.length>0&&<label>Credencial interna al completar (la otorga una persona gestora)<select name="credential_id" defaultValue={(c as {credential_id?:string}).credential_id??''}><option value="">— Ninguna —</option>{credentials.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>}
  {(module==='studio'||module==='partner')&&['academy','program','portal'].includes(item?.kind??kind)&&<label>Color de marca (hex, opcional)<input name="accent" pattern="#[0-9a-fA-F]{6}" placeholder="#1f4f8f" defaultValue={(c as {accent?:string}).accent??''}/></label>}
  {parents.length>0&&<label>Pertenece a<select name="parent_id" defaultValue={item?.parent_id??''}><option value="">— Ninguno —</option>{parents.filter(p=>p.id!==item?.id).map(p=><option key={p.id} value={p.id}>{KIND_LABELS[p.kind]}: {p.title}</option>)}</select></label>}
  {module==='pulse'&&<><label>Microlección (máx. 90 segundos de lectura)<textarea name="body" rows={4} maxLength={1500} defaultValue={c.body}/></label>
   <label>Pregunta de repaso<input name="question" maxLength={500} defaultValue={c.question}/></label>
   <label>Opciones (una por línea)<textarea name="options" rows={4} defaultValue={(c.options??[]).join('\n')}/></label>
   <label>Número de la opción correcta (empieza en 0)<input name="answer" type="number" min={0} max={5} defaultValue={c.answer??0}/></label></>}
  {module==='launchpad'&&<label>Tareas (una por línea: «30 | día 3 | persona o manager | Título [depende: 1]»)<textarea name="tasks" rows={8} required defaultValue={c.tasks?launchTasksToText(c.tasks):'30 | día 1 | manager | Accesos y equipo listos\n30 | día 3 | persona | Recorrido por herramientas [depende: 1]\n60 | día 45 | persona | Primer proyecto propio\n90 | día 85 | manager | Revisión de preparación 90 días'}/></label>}
  {(module==='ai_readiness'||module==='language'||module==='studio')&&<label>Rúbrica (una línea por criterio: «Nombre | puntos | descriptor»)<textarea name="rubric" rows={4} defaultValue={(c.rubric??[]).map(r=>`${r.name} | ${r.max} | ${r.descriptor}`).join('\n')}/></label>}
  {module==='language'&&<label>Idioma<select name="language" defaultValue={c.language??'en'}><option value="es">Español</option><option value="en">English</option><option value="pt">Português</option><option value="fr">Français</option></select></label>}
  {module==='live'&&<fieldset><legend>Sesión</legend>
   <label>Inicio (hora local)<input type="datetime-local" name="starts_at" required defaultValue={local(item?.starts_at??null)}/></label>
   <label>Duración (minutos)<input type="number" name="duration_minutes" min={5} max={600} required defaultValue={item?.duration_minutes??60}/></label>
   <label>Cupo<input type="number" name="capacity" min={1} max={5000} defaultValue={item?.capacity??''}/></label>
   <label>Enlace de reunión externa (https, solo visible para inscritos)<input type="url" name="meeting_url" pattern="https://.*" defaultValue={item?.meeting_url??''}/></label></fieldset>}
  {module==='guilds'&&<label>Visibilidad<select name="visibility" defaultValue={c.visibility??'corporate'}><option value="corporate">Corporativa: toda la empresa</option><option value="private">Privada: solo miembros agregados</option><option value="public">Pública en la red Garciloga (solo owner o admin)</option></select></label>}
  {module==='knowledge'&&<><label>Categoría (niveles separados por «/», p. ej. Finanzas / Reembolsos)<input name="category" maxLength={250} defaultValue={(c as {category?:string}).category??''}/></label>
   <label>Procesos relacionados (identificadores de playbooks, separados por coma)<input name="playbook_ids" defaultValue={((c as {playbook_ids?:string[]}).playbook_ids??[]).join(', ')}/></label></>}
  {module==='studio'&&<label>Actividades del catálogo de práctica (claves, separadas por coma)<input name="activity_keys" defaultValue={((c as {activity_keys?:string[]}).activity_keys??[]).join(', ')}/></label>}
  {module==='knowledge'&&<label>Fecha de revisión<input type="date" name="review_due" defaultValue={item?.review_due??''}/></label>}
  <details><summary>Audiencia, competencias y prerrequisitos</summary>
   <label>Audiencia<select name="audience" defaultValue={item?.audience??(module==='partner'?'partners':'employees')}><option value="employees">Personas de la empresa</option><option value="partners">Partners externos</option><option value="all">Ambos</option></select></label>
   {teams.length>0&&<label>Solo para el equipo<select name="team_id" defaultValue={item?.team_id??''}><option value="">Todos los equipos</option>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
   <label>Etiquetas (separadas por coma)<input name="tags" defaultValue={item?.tags.join(', ')}/></label>
   <label>Competencias (claves, separadas por coma)<input name="competency_keys" defaultValue={item?.competency_keys.join(', ')}/></label>
   <label>Puestos (claves, separadas por coma)<input name="position_keys" defaultValue={item?.position_keys.join(', ')}/></label>
   <label>Prerrequisitos (identificadores, separados por coma)<input name="prerequisites" defaultValue={item?.prerequisites.join(', ')}/></label>
   <label className="eco-check"><input type="checkbox" name="high_integrity" defaultChecked={Boolean(c.high_integrity)}/> Alta integridad: no se acredita sin conexión</label>
   <label className="eco-check"><input type="checkbox" name="offline_allowed" value="off" defaultChecked={c.offline_allowed===false}/> No permitir descarga sin conexión</label>
  </details>
  <p className="muted">{item?.state==='published'?'Al guardar, vuelve a borrador hasta que lo publiques de nuevo. La versión anterior queda en el historial.':'Se guarda como borrador.'}</p>
  <button className="btn" type="submit">Guardar</button>
 </form>;
}

export function Body({text,org}:{text:string;org?:string}){return <RichBody text={text} org={org}/>;}
