import LocalizedServer from "../../../components/localization/server";
import {serverTranslator} from "../../../../lib/localization/server";
import type {ReactNode} from 'react';
import {ERROR_LABELS,KIND_LABELS,launchTasksToText,type LaunchTask,type ModuleKey,type RubricCriterion} from '../../../../lib/eco/ecosystem';
import type {EcoItem} from '../../../../lib/eco/server';
import RichBody from './rich-body';
import RichEditor from './rich-editor';
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../../../ui";

const DONE:Record<string,string>={save:'Guardado.',publish:'Publicado.',submit:'Enviado a revisión.',approve:'Aprobado y publicado.',reject:'Devuelto a borrador.',retire:'Retirado.',
 assign:'Asignación registrada.',progress:'Avance guardado.',grade:'Calificación guardada.',review:'Repaso registrado.',prefs:'Preferencias guardadas.',register:'Inscripción registrada.',
 cancel:'Inscripción cancelada.',attendance:'Asistencia registrada.',portal:'Portal actualizado.',launch:'Plan de incorporación creado.',task:'Tarea actualizada.',guild_join:'Te uniste a la comunidad.',
 guild_leave:'Saliste de la comunidad.',guild_add:'Persona agregada.',post:'Publicado en la comunidad.',report:'Gracias, el reporte llegó a moderación.',moderate:'Moderación aplicada.',
 offline:'Disponible sin conexión por 14 días.',starter:'Contenido inicial instalado como borrador.',enabled:'Módulo activado.',auto:'Autoasignación actualizada.',asset:'Archivo agregado.',credential:'Credencial otorgada.',invite:'Invitación creada.',asset_removed:'Archivo eliminado.',disabled:'Módulo desactivado.'};

export function Flash({q}:{q:{done?:string;error?:string;result?:string}}){
 return <LocalizedServer><>{q.done&&<p role="status" className="eco-flash">{DONE[q.done]??'Listo.'}{q.done==='register'&&q.result==='waitlisted'?' Quedaste en lista de espera.':''}{q.done==='assign'&&q.result?` Personas avisadas: ${q.result}.`:''}{q.result==='SERVER_VALIDATION_REQUIRED'?' Este contenido requiere validación en el servidor.':''}</p>}
  {q.error&&<p role="alert" className="eco-flash eco-error">{ERROR_LABELS[q.error]??ERROR_LABELS.SAVE_FAILED}</p>}</></LocalizedServer>;
}

/** Botón de acción con formulario POST al API común. */
export function Act({org,action,module,item,label,extra,secondary,children}:{org:string;action:string;module?:string;item?:string;label:string;extra?:Record<string,string>;secondary?:boolean;children?:ReactNode}){
 return <LocalizedServer><form method="post" action="/api/teams/eco" className="eco-act">
  <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value={action}/>
  {module&&<input type="hidden" name="module" value={module}/>}{item&&<input type="hidden" name="item_id" value={item}/>}
  {Object.entries(extra??{}).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}
  {children}<Button variant={secondary?'secondary':'primary'} type="submit">{label}</Button></form></LocalizedServer>;
}

const local=(iso:string|null)=>iso?new Date(iso).toISOString().slice(0,16):'';
/** Formulario único de creación/edición; los campos visibles dependen del módulo. */
export async function ItemForm({org,module,kind,kinds,item,parents,teams,assets=[],credentials=[]}:{org:string;module:ModuleKey;kind:string;kinds:readonly string[];item?:EcoItem|null;parents:EcoItem[];teams:{id:string;name:string}[];assets?:{id:string;name:string;mime:string}[];credentials?:{id:string;name:string}[]}){
  const t=await serverTranslator();
 const c=(item?.content??{}) as {body?:string;question?:string;options?:string[];answer?:number;tasks?:LaunchTask[];rubric?:RubricCriterion[];visibility?:string;high_integrity?:boolean;offline_allowed?:boolean;language?:string};
 return <LocalizedServer><form method="post" action="/api/teams/eco" className="card eco-form">
  <input type="hidden" name="organization_id" value={org}/><input type="hidden" name="action" value="save"/><input type="hidden" name="module" value={module}/>
  {item&&<input type="hidden" name="item_id" value={item.id}/>}
  <Select label="Tipo" name="kind" defaultValue={item?.kind??kind} mark="required" options={[...kinds.map((k) => ({ id: String(k), label: String(KIND_LABELS[k]??k) }))]} />
  <TextField label="Título" name="title" maxLength={200} minLength={3} defaultValue={item?.title} isRequired />
  <TextArea label="Resumen" name="summary" maxLength={2000} defaultValue={item?.summary} rows={2} />
  {module!=='pulse'&&<RichEditor name="body" label="Contenido" defaultValue={c.body} org={org} assets={assets}/>}
  {module==='studio'&&['course','program'].includes(item?.kind??kind)&&credentials.length>0&&<Select label="Credencial interna al completar (la otorga una persona gestora)" name="credential_id" defaultValue={(c as {credential_id?:string}).credential_id??''} options={[{ id: "", label: t("— Ninguna —") }, ...credentials.map((x) => ({ id: String(x.id), label: String(x.name) }))]} />}
  {(module==='studio'||module==='partner')&&['academy','program','portal'].includes(item?.kind??kind)&&<TextField label="Color de marca (hex, opcional)" name="accent" placeholder="#1f4f8f" defaultValue={(c as {accent?:string}).accent??''} />}
  {parents.length>0&&<Select label="Pertenece a" name="parent_id" defaultValue={item?.parent_id??''} options={[{ id: "", label: t("— Ninguno —") }, ...parents.filter(p=>p.id!==item?.id).map((p) => ({ id: String(p.id), label: `${t(KIND_LABELS[p.kind])}: ${p.title}` }))]} />}
  {module==='pulse'&&<><TextArea label="Microlección (máx. 90 segundos de lectura)" name="body" maxLength={1500} defaultValue={c.body} rows={4} />
   <TextField label="Pregunta de repaso" name="question" maxLength={500} defaultValue={c.question} />
   <TextArea label="Opciones (una por línea)" name="options" defaultValue={(c.options??[]).join('\n')} rows={4} />
   <TextField label="Número de la opción correcta (empieza en 0)" name="answer" defaultValue={String(c.answer??0)} inputMode="numeric" /></>}
  {module==='launchpad'&&<TextArea label="Tareas (una por línea: «30 | día 3 | persona o manager | Título [depende: 1]»)" name="tasks" defaultValue={c.tasks?launchTasksToText(c.tasks):'30 | día 1 | manager | Accesos y equipo listos\n30 | día 3 | persona | Recorrido por herramientas [depende: 1]\n60 | día 45 | persona | Primer proyecto propio\n90 | día 85 | manager | Revisión de preparación 90 días'} isRequired rows={8} />}
  {(module==='ai_readiness'||module==='language'||module==='studio')&&<TextArea label="Rúbrica (una línea por criterio: «Nombre | puntos | descriptor»)" name="rubric" defaultValue={(c.rubric??[]).map(r=>`${r.name} | ${r.max} | ${r.descriptor}`).join('\n')} rows={4} />}
  {module==='language'&&<Select label="Idioma" name="language" defaultValue={c.language??'en'} options={[{ id: "es", label: t("Español") }, { id: "en", label: t("English") }, { id: "pt", label: t("Português") }, { id: "fr", label: t("Français") }]} />}
  {module==='live'&&<fieldset><legend>Sesión</legend>
   <DatePicker label="Inicio (hora local)" name="starts_at" defaultValue={local(item?.starts_at??null)} mark="required" withTime />
   <TextField label="Duración (minutos)" name="duration_minutes" defaultValue={String(item?.duration_minutes??60)} isRequired inputMode="numeric" />
   <TextField label="Cupo" name="capacity" defaultValue={String(item?.capacity??'')} inputMode="numeric" />
   <TextField label="Enlace de reunión externa (https, solo visible para inscritos)" name="meeting_url" defaultValue={item?.meeting_url??''} /></fieldset>}
  {module==='guilds'&&<Select label="Visibilidad" name="visibility" defaultValue={c.visibility??'corporate'} options={[{ id: "corporate", label: t("Corporativa: toda la empresa") }, { id: "private", label: t("Privada: solo miembros agregados") }, { id: "public", label: t("Pública en la red Garciloga (solo owner o admin)") }]} />}
  {module==='knowledge'&&<><TextField label="Categoría (niveles separados por «/», p. ej. Finanzas / Reembolsos)" name="category" maxLength={250} defaultValue={(c as {category?:string}).category??''} />
   <TextField label="Procesos relacionados (identificadores de playbooks, separados por coma)" name="playbook_ids" defaultValue={((c as {playbook_ids?:string[]}).playbook_ids??[]).join(', ')} /></>}
  {module==='studio'&&<TextField label="Actividades del catálogo de práctica (claves, separadas por coma)" name="activity_keys" defaultValue={((c as {activity_keys?:string[]}).activity_keys??[]).join(', ')} />}
  {module==='knowledge'&&<DatePicker label="Fecha de revisión" name="review_due" defaultValue={item?.review_due??''} />}
  <details><summary>Audiencia, competencias y prerrequisitos</summary>
   <Select label="Audiencia" name="audience" defaultValue={item?.audience??(module==='partner'?'partners':'employees')} options={[{ id: "employees", label: t("Personas de la empresa") }, { id: "partners", label: t("Partners externos") }, { id: "all", label: t("Ambos") }]} />
   {teams.length>0&&<Select label="Solo para el equipo" name="team_id" defaultValue={item?.team_id??''} options={[{ id: "", label: t("Todos los equipos") }, ...teams.map((t) => ({ id: String(t.id), label: String(t.name) }))]} />}
   <TextField label="Etiquetas (separadas por coma)" name="tags" defaultValue={item?.tags.join(', ')} />
   <TextField label="Competencias (claves, separadas por coma)" name="competency_keys" defaultValue={item?.competency_keys.join(', ')} />
   <TextField label="Puestos (claves, separadas por coma)" name="position_keys" defaultValue={item?.position_keys.join(', ')} />
   <TextField label="Prerrequisitos (identificadores, separados por coma)" name="prerequisites" defaultValue={item?.prerequisites.join(', ')} />
   <Checkbox className="eco-check" defaultSelected={Boolean(c.high_integrity)} name="high_integrity">Alta integridad: no se acredita sin conexión</Checkbox>
   <Checkbox className="eco-check" defaultSelected={c.offline_allowed===false} name="offline_allowed" value="off">No permitir descarga sin conexión</Checkbox>
  </details>
  <p className="muted">{item?.state==='published'?'Al guardar, vuelve a borrador hasta que lo publiques de nuevo. La versión anterior queda en el historial.':'Se guarda como borrador.'}</p>
  <Button type="submit">Guardar</Button>
 </form></LocalizedServer>;
}

export function Body({text,org}:{text:string;org?:string}){return <LocalizedServer><RichBody text={text} org={org}/></LocalizedServer>;}
