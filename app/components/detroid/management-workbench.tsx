'use client';
import LocalizedContent from '../localization/client';
import {useLanguage} from '../localization/provider';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import type {ManagementCommand} from '../../../lib/detroid/enterprise/management';
import styles from './management-workbench.module.css';
type Row=Record<string,unknown>;
const object=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v);
const row=(v:unknown):Row=>object(v)?v:{};
const rows=(v:unknown):Row[]=>Array.isArray(v)?v.filter(object):[];
const text=(v:unknown)=>typeof v==='string'?v:'';
const lines=(v:FormDataEntryValue|null)=>String(v??'').split('\n').map(s=>s.trim()).filter(Boolean);
const actions={company:{save:'Guardar borrador',submit_review:'Solicitar revisión',review:'Registrar revisión',publish:'Publicar en el laboratorio',archive:'Archivar',fork:'Crear nueva versión'},scenario:{save:'Guardar diseño',validate:'Validar diseño',submit_review:'Solicitar revisión',review:'Registrar revisión',publish:'Publicar en el laboratorio',archive:'Archivar',fork:'Crear nueva versión'},team:{create:'Asignar simulación',activate:'Iniciar simulación',decide:'Registrar decisión propia',close:'Cerrar simulación'},evaluation:{submit:'Entregar reflexión propia',review:'Revisar entregable'}};
const pairLines=(v:FormDataEntryValue|null,keys:string[])=>lines(v).map((line,i)=>Object.fromEntries(keys.map((k,j)=>[k,line.split('|')[j]?.trim()??(k==='id'?'criterion-'+(i+1):'')])));
export default function ManagementWorkbench({organizations,initial,teamMapEnabled=false}:{organizations:{id:string;name:string}[];initial:{organizationId?:string;teamId?:string;resourceId?:string;kind?:ManagementCommand['kind']};teamMapEnabled?:boolean}){
 const {t}=useLanguage();
 const [org,setOrg]=useState(initial.organizationId??organizations[0]?.id??''),[team,setTeam]=useState(initial.teamId??''),[kind,setKind]=useState<ManagementCommand['kind']>(initial.kind??'company');
 const [action,setAction]=useState(initial.kind==='team'?'decide':initial.kind==='evaluation'?'submit':'save'),[id,setId]=useState(initial.resourceId??''),[version,setVersion]=useState(1),[revision,setRevision]=useState(0),[participant,setParticipant]=useState('');
 const [context,setContext]=useState<Row>({}),[view,setView]=useState<Row|null>(null),[graph,setGraph]=useState(''),[message,setMessage]=useState(''),[receipt,setReceipt]=useState<Row|null>(null);
 const [busy,setBusy]=useState(false),[pending,setPending]=useState<string|null>(null),[selectedChoice,setChoice]=useState('');
 const flight=useRef(false),active=useRef<AbortController|null>(null),reading=useRef<AbortController|null>(null);
 useEffect(()=>()=>{active.current?.abort();reading.current?.abort();},[]);
 useEffect(()=>{reading.current?.abort();setView(null);setRevision(0);setChoice('');setGraph('');},[org,team,kind,id,version,participant]);
 useEffect(()=>{
  setContext({});setView(null);setRevision(0);setReceipt(null);if(!org)return;
  const controller=new AbortController(),q=new URLSearchParams({kind:'context',organizationId:org,...(team?{teamId:team}:{})});
  fetch('/api/detroid/management?'+q,{cache:'no-store',credentials:'same-origin',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error('No hay acceso al catálogo de este equipo. Puedes abrir una asignación propia mediante su enlace.');const data:unknown=await response.json();if(!object(data))throw Error('No pudimos cargar el catálogo.');setContext(data);})
   .catch(error=>{if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:'No pudimos cargar el catálogo.');});
  return()=>controller.abort();
 },[org,team]);
 const blocked=busy||pending!==null;
 function changeKind(value:ManagementCommand['kind']){setKind(value);setAction(value==='team'?'decide':value==='evaluation'?'submit':'save');setView(null);setReceipt(null);setRevision(0);setChoice('');}
 async function load(template=false){
  if(blocked||!org||!id&&!template)return;setMessage('');setView(null);setReceipt(null);
  const q=new URLSearchParams({kind:template?'template':kind,organizationId:org,resourceId:template?'account-in-risk':id,version:String(template?1:version),...(team&&kind!=='company'?{teamId:team}:{}),...(participant&&kind==='evaluation'?{participantId:participant}:{})});
  reading.current?.abort();const controller=new AbortController();reading.current=controller;
  try{
   const response=await fetch('/api/detroid/management?'+q,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
   if(!response.ok)throw Error('No pudimos abrir este recurso. Comprueba acceso, equipo, versión y estado.');
   const data:unknown=await response.json();if(data!==null&&!object(data))throw Error('No pudimos confirmar el estado.');
   if(controller.signal.aborted)return;
   if(template){setGraph(JSON.stringify(row(data).scenario,null,2));return;}
   setView(row(data));setRevision(Number(row(data).revision??0));setChoice('');
   const content=row(row(row(data).version).content);if(content.scenario)setGraph(JSON.stringify(content.scenario,null,2));
  }catch(error){if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:'No pudimos abrir el recurso.');}
 }
 async function run(body:string){
  if(flight.current)return;flight.current=true;setBusy(true);setMessage('');
  const controller=new AbortController();active.current=controller;const timer=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetch('/api/detroid/management',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'same-origin',body,signal:controller.signal});
   if(!response.ok){
    if(response.status>=500||response.status===429)throw Error('No pudimos confirmar la operación. Reintentar conserva exactamente la misma solicitud.');
    setPending(null);setView(null);setContext({});
    setMessage(response.status===409?'El estado cambió o la acción requiere revisión humana. Consulta el recurso antes de volver a editar.':response.status===400?'Revisa los campos, el diseño y las referencias del entregable.':'El acceso ya no está disponible. Si había una operación pendiente, consulta el historial con un responsable.');return;
   }
   const data:unknown=await response.json(),saved=row(row(data).receipt),request=JSON.parse(body) as ManagementCommand;
   const savedRevision=saved.revision??saved.aggregateRevision;
   if(!Number.isSafeInteger(savedRevision)||![saved.companyId,saved.scenarioId,saved.assignmentId].includes(request.resourceId))throw Error('No pudimos confirmar el recibo. Reintentar conserva la misma solicitud.');
   setReceipt(saved);setRevision(Number(savedRevision));setPending(null);setView(null);setMessage('Operación registrada. Consulta el recurso para ver su estado y continuar.');
  }catch(error){if(active.current===controller){setPending(body);setMessage(error instanceof Error&&error.name!=='AbortError'?error.message:'No pudimos confirmar la operación. Reintentar conserva la misma solicitud.');}}
  finally{clearTimeout(timer);if(active.current===controller){flight.current=false;setBusy(false);active.current=null;}}
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(blocked||!org||!id)return;
  const f=new FormData(event.currentTarget),requestId=crypto.randomUUID();
  const command:ManagementCommand={kind,action,organizationId:org,resourceId:id,version,expectedRevision:revision,requestId,...(team&&kind!=='company'?{teamId:team}:{}),...(kind==='evaluation'&&action==='review'&&participant?{participantId:participant}:{})};
  try{
   if(kind==='company'&&action==='save')command.payload={name:f.get('name'),sector:f.get('sector'),context:f.get('context'),challenges:lines(f.get('challenges')),resources:lines(f.get('resources')),objectives:lines(f.get('objectives'))};
   if((kind==='company'||kind==='scenario')&&action==='review')command.payload={decision:f.get('decision'),privacyReviewed:f.get('privacy')==='on',...(kind==='scenario'?{rationale:f.get('rationale')}:{})};
   if(kind==='scenario'&&action==='save'){
    const raw:unknown=JSON.parse(graph);if(!object(raw)||!Array.isArray(raw.nodes))throw Error('Carga un diseño de decisiones válido.');
    const actors=pairLines(f.get('actors'),['id','fictionalRole','goal']);
    const rubrics=lines(f.get('rubrics')).map((line,i)=>({id:'criterion-'+(i+1),criterion:line.split('|')[0]?.trim(),evidenceToReview:line.split('|')[1]?.trim(),requiresHumanReview:true}));
    const defaultActors=Object.fromEntries(rows(raw.nodes).map((n,i)=>[text(n.id),[actors[i%actors.length]?.id]]));
    const bindingsText=String(f.get('bindings')??'').trim();
    command.payload={templateId:'account-in-risk',templateVersion:1,scenario:{...raw,id,version},actors,constraints:pairLines(f.get('constraints'),['id','description']),rubrics,bindings:bindingsText?JSON.parse(bindingsText):{nodeActors:defaultActors,choiceConstraints:{}},sourceDeclaration:'synthetic'};
   }
   if(kind==='team'&&action==='create')command.payload={scenarioId:f.get('scenarioId'),scenarioVersion:Number(f.get('scenarioVersion')),seats:[1,2].map(i=>({userId:f.get('seat-'+i),fictionalActorId:f.get('actor-'+i)}))};
   if(kind==='team'&&action==='decide')command.payload={requestId,node:view?.node,choice:selectedChoice,reason:f.get('reason'),confidence:Number(f.get('confidence')),assistance:f.get('assistance')};
   if(kind==='evaluation'&&action==='submit')command.payload={deliverables:[{id:'reflection-'+requestId,kind:'reflection',body:f.get('deliverable'),decisionSequences:f.getAll('sequence').map(Number)}]};
   if(kind==='evaluation'&&action==='review')command.payload={outcome:f.get('outcome'),notes:f.get('reviewNotes'),rubricFindings:rows(view?.rubrics).map(r=>({rubricId:r.id,finding:f.get('finding-'+r.id),observation:f.get('observation-'+r.id)})),learningNotes:lines(f.get('learningNotes')),developmentActions:pairLines(f.get('developmentActions'),['activityKey','rationale'])};
   const body=JSON.stringify(command);setPending(body);void run(body);
  }catch(error){setMessage(error instanceof Error?error.message:'Revisa el diseño.');}
 }
 const members=rows(context.members),rubrics=rows(view?.rubrics),submitted=row(view?.submission),review=row(submitted.review),currentCompany=row(rows(view?.versions).find(v=>v.version===version)?.company),currentDraft=row(row(view?.version).content);
 const formatted=(value:unknown,keys:string[])=>rows(value).map(r=>keys.map(k=>text(r[k])).join('|')).join('\n');
 return <LocalizedContent><div className={styles.root}>
  <header><p>GARCILOGA · PRISMA</p><h1>Laboratorio corporativo</h1><p>Casos ficticios, revisión humana y acceso por organización. Publicar aquí no concede competencias ni certificaciones.</p></header>
  <nav className={styles.areas} aria-label="Áreas del laboratorio">
   {([['company','Empresas ficticias','Contexto y retos del caso'],['scenario','Escenarios','Diseño y revisión humana'],['team','Simulaciones de equipo','Asignaciones y decisiones propias'],['evaluation','Entregables y revisión','Evidencias y devolución humana']] as const).map(([value,title,description])=><button type="button" key={value} disabled={blocked} aria-pressed={kind===value} onClick={()=>changeKind(value)}><strong>{title}</strong><small>{description}</small></button>)}
  </nav>
  <p role="status" aria-live="polite" className={styles.status}>{message}</p>
  {pending&&!busy&&<div className={styles.card}><p>Hay una solicitud sin confirmación.</p><button type="button" onClick={()=>void run(pending)}>Reintentar la misma operación</button></div>}
  <form onSubmit={submit}><fieldset disabled={blocked} className={styles.card}>
   <legend>Recurso y acción</legend><div className={styles.grid}>
    <label>Organización<select required value={org} onChange={e=>{setOrg(e.target.value);setTeam('');}}><option value="">Elige una organización</option>{organizations.map(o=><option translate="no" key={o.id} value={o.id}>{o.name}</option>)}</select></label>
    <label>Área del laboratorio<select value={kind} onChange={e=>changeKind(e.target.value as ManagementCommand['kind'])}><option value="company">Empresas ficticias</option><option value="scenario">Diseño de escenarios</option><option value="team">Simulaciones de equipo</option><option value="evaluation">Entregables y revisión</option></select></label>
    {kind!=='company'&&<label>Equipo<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">Sin equipo / ámbito organizacional</option>{rows(context.teams).map(t=><option translate="no" key={text(t.id)} value={text(t.id)}>{text(t.name)}</option>)}{team&&!rows(context.teams).some(t=>t.id===team)&&<option value={team}>Equipo de la asignación</option>}</select></label>}
    <label>Identificador del recurso<input required value={id} maxLength={100} onChange={e=>{setId(e.target.value);setRevision(0);setView(null);}}/></label>
    <label>Versión<input type="number" min={1} max={100} value={version} onChange={e=>{setVersion(Number(e.target.value));setView(null);}}/></label>
    <label>Acción<select value={action} onChange={e=>setAction(e.target.value)}>{Object.entries(actions[kind]).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   </div>
   <div className={styles.buttons}><button type="button" onClick={()=>{setId(crypto.randomUUID());setVersion(1);setRevision(0);setView(null);setReceipt(null);}}>Nuevo recurso</button><button type="button" onClick={()=>void load()}>Consultar estado</button><output>Revisión actual: {revision}</output></div>
   <div key={[org,team,kind,id,version,revision].join('/')} >
   {kind==='company'&&action==='save'&&<div className={styles.grid}>{['name','sector','context','challenges','resources','objectives'].map((key,i)=><label key={key}>{['Nombre ficticio','Sector','Contexto','Retos (uno por línea)','Recursos (uno por línea)','Objetivos (uno por línea)'][i]}<textarea name={key} required rows={3} maxLength={4000} defaultValue={Array.isArray(currentCompany[key])?(currentCompany[key] as string[]).join('\n'):text(currentCompany[key])}/></label>)}</div>}
   {(kind==='company'||kind==='scenario')&&action==='review'&&<><label>Dictamen<select name="decision" required defaultValue=""><option value="" disabled>Selecciona un dictamen</option><option value="approve">Aprobar</option><option value="request_changes">Solicitar cambios</option></select></label><label><input type="checkbox" name="privacy"/>Revisé que el contenido sea ficticio y no incluya información personal o confidencial.</label>{kind==='scenario'&&<label>Fundamento de revisión<textarea name="rationale" required minLength={15} maxLength={1500}/></label>}</>}
   {kind==='scenario'&&action==='save'&&<>
    <button type="button" onClick={()=>void load(true)}>Cargar plantilla aprobada</button>
    <label>Personajes ficticios (identificador | función | objetivo)<textarea name="actors" required defaultValue={formatted(currentDraft.actors,['id','fictionalRole','goal'])||t('actor-1|Coordinación|Comprobar alcance y capacidad\nactor-2|Operaciones|Verificar resultados y riesgos')}/></label>
    <label>Restricciones (identificador | descripción)<textarea name="constraints" required defaultValue={formatted(currentDraft.constraints,['id','description'])||t('scope|No asumir compromisos sin comprobar capacidad')}/></label>
    <label>Criterios de revisión (criterio | evidencia a revisar)<textarea name="rubrics" required defaultValue={formatted(currentDraft.rubrics,['criterion','evidenceToReview'])||t('Justificación de decisiones|Hechos, alternativas, riesgos y siguiente comprobación')}/></label>
    <details><summary>Diseño avanzado de decisiones</summary><p>Importa o adapta el diseño de la plantilla. El servidor conserva sus anclas y comprueba rutas, métricas y consecuencias antes de guardar.</p><label>Diseño del escenario (JSON)<textarea value={graph} onChange={e=>setGraph(e.target.value)} rows={16}/></label><label>Asignación de personajes por nodo (JSON opcional)<textarea name="bindings" rows={4} defaultValue={currentDraft.bindings?JSON.stringify(currentDraft.bindings,null,2):''}/></label></details>
   </>}
   {kind==='team'&&action==='create'&&<><label>Escenario publicado<input name="scenarioId" required maxLength={100}/></label><label>Versión publicada<input name="scenarioVersion" type="number" min={1} max={100} defaultValue={1} required/></label>{[1,2].map(i=><div key={i} className={styles.grid}><label>Participante {i}<select name={'seat-'+i} required defaultValue=""><option value="" disabled>Elige un integrante</option>{members.map(m=><option translate="no" key={text(m.id)} value={text(m.id)}>{text(m.name)}</option>)}</select></label><label>Personaje ficticio<input name={'actor-'+i} required defaultValue={'actor-'+i}/></label></div>)}</>}
   {kind==='team'&&action==='decide'&&<><h2>{text(view?.title)||'Consulta la asignación para cargar tu turno.'}</h2>{rows(view?.choices).map(c=><label key={text(c.id)}><input type="radio" value={text(c.id)} checked={selectedChoice===c.id} onChange={e=>setChoice(e.target.value)} required/>{text(c.label)}</label>)}<label>Justificación<textarea name="reason" minLength={10} maxLength={4000} required/></label><label>Confianza declarada<input name="confidence" type="number" min={0} max={100} defaultValue={50} required/></label><label>Ayuda utilizada<select name="assistance"><option value="independent">Sin ayuda</option><option value="guided">Con ayuda</option></select></label></>}
   {kind==='evaluation'&&<>
    {action==='review'&&<label>Participante a revisar<select value={participant} onChange={e=>{setParticipant(e.target.value);setView(null);}} required><option value="">Elige un integrante</option>{members.map(m=><option translate="no" key={text(m.id)} value={text(m.id)}>{text(m.name)}</option>)}</select></label>}
    <p>Consulta la asignación cerrada y el participante antes de entregar o revisar.</p>{teamMapEnabled&&action==='review'&&participant&&org&&team&&id&&
     <p><a href={'/analytics/prisma/equipo/decisiones?'+new URLSearchParams({
      empresa:org,equipo:team,actividad:id,integrante:participant,
     })}>Abrir mapa de decisiones aportadas por este integrante</a></p>}
    {rows(view?.participantDecisions).map(d=><label key={String(d.sequence)}><input type="checkbox" name="sequence" value={String(d.sequence)}/>Decisión {String(d.sequence)} · <span translate="no">{text(d.reason)}</span></label>)}
    {action==='submit'?<label>Reflexión y evidencia<textarea name="deliverable" rows={8} required minLength={40} maxLength={12000}/></label>:<>
     {rows(submitted.deliverables).map(d=><article key={text(d.id)}><h3>Entregable</h3><p translate="no" className={styles.written}>{text(d.body)}</p></article>)}
     {rubrics.map(r=><section key={text(r.id)}><h3>{text(r.criterion)}</h3><p>{text(r.evidenceToReview)}</p><label>Hallazgo<select name={'finding-'+r.id} required defaultValue=""><option value="" disabled>Selecciona</option><option value="supported">Sustentado</option><option value="partial">Parcial</option><option value="not_supported">No sustentado</option></select></label><label>Observación<textarea name={'observation-'+r.id} required minLength={20} maxLength={1500}/></label></section>)}
     <label>Resultado de revisión<select name="outcome" required><option value="needs_changes">Requiere cambios</option><option value="reviewed">Revisión completada</option></select></label><label>Devolución al participante<textarea name="reviewNotes" required minLength={40} maxLength={1200}/></label><label>Notas formativas (una por línea)<textarea name="learningNotes"/></label><label>Prácticas sugeridas (clave de actividad publicada | fundamento; opcional)<textarea name="developmentActions"/></label>
    </>}
   </>}
   </div>
   <button type="submit" className="btn" disabled={kind==='team'&&action==='decide'&&!selectedChoice||kind==='evaluation'&&!view}>Registrar acción</button>
  </fieldset></form>
  {view&&kind==='evaluation'&&object(submitted.review)&&<section className={styles.card}><h2>Devolución humana</h2><p>{text(review.outcome)} · {text(review.reviewedAt)}</p><p translate="no" className={styles.written}>{text(review.notes)}</p>{rows(review.rubricFindings).map(f=><p key={text(f.rubricId)}>{text(f.finding)} · <span translate="no">{text(f.observation)}</span></p>)}{Array.isArray(review.learningNotes)&&review.learningNotes.map((note,i)=><p translate="no" key={i}>{text(note)}</p>)}{rows(review.developmentActions).map(a=><p translate="no" key={text(a.activityKey)}>{text(a.activityKey)} · {text(a.rationale)}</p>)}</section>}
  {receipt&&<section className={styles.card}><h2>Confirmación</h2><p>Estado: {String(receipt.state??receipt.status??'registrado')} · revisión {String(receipt.revision??receipt.aggregateRevision)}</p></section>}
  {view&&kind==='company'&&<section className={styles.card}><h2>Versiones y seguimiento</h2>{rows(view.versions).map(v=><article key={String(v.version)}><h3 translate="no">{text(row(v.company).name)} · versión {String(v.version)}</h3><p translate="no">{text(v.state)} · {text(row(v.company).context)}</p></article>)}{rows(view.audit).map(a=><p key={String(a.sequence)}>{text(a.action)} · {text(a.at)} · {text(a.actorId)}</p>)}</section>}
  {view&&kind==='scenario'&&<section className={styles.card}><h2>Diseño y seguimiento</h2><p>Estado: {text(row(view.version).state)||'Sin versión guardada'}</p>{rows(row(row(view.version).content).rubrics).map(r=><p translate="no" key={text(r.id)}>{text(r.criterion)} · {text(r.evidenceToReview)}</p>)}{rows(view.audit).map(a=><p key={String(a.sequence)}>{text(a.action)} · {text(a.at)} · {text(a.actorId)}</p>)}</section>}
  {view&&kind==='team'&&<section className={styles.card}><h2>Mi recorrido</h2><p>Estado: {text(view.status)} · decisiones registradas: {String(view.decisions??0)}</p>{rows(view.ownDecisions).map(d=><p key={String(d.sequence)}>Decisión {String(d.sequence)} · <span translate="no">{text(d.reason)}</span></p>)}<a href={'/detroid/gestion?'+new URLSearchParams({kind:'team',organizationId:org,teamId:team,resourceId:id})}>Enlace de la asignación (requiere acceso)</a></section>}
 </div></LocalizedContent>;
}
